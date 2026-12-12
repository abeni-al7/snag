// Package api stores and serves shared Snag results. Analysis happens in the
// page; the server keeps the pattern, verdict and evidence a user chose to
// share until the link expires or its creator deletes it.
package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/abeni-al7/cool-proj/projects/snag/server/internal/store"
)

type Config struct {
	AllowedOrigins   []string
	TrustedProxyHops int
	TTL              time.Duration
	MaxBodyBytes     int64
	SharesPerHour    int // per client address
	ReadsPerMinute   int // per client address
	Version          string
}

type Server struct {
	cfg    Config
	store  store.Store
	shares *Limiter
	reads  *Limiter
	log    *slog.Logger
	now    func() time.Time
}

func New(cfg Config, st store.Store, log *slog.Logger) *Server {
	return &Server{
		cfg:    cfg,
		store:  st,
		shares: NewLimiter(cfg.SharesPerHour, time.Hour),
		reads:  NewLimiter(cfg.ReadsPerMinute, time.Minute),
		log:    log,
		now:    time.Now,
	}
}

func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", s.health)
	mux.HandleFunc("POST /api/results", s.create)
	mux.HandleFunc("GET /api/results/{id}", s.get)
	mux.HandleFunc("DELETE /api/results/{id}", s.delete)
	mux.HandleFunc("OPTIONS /api/", s.preflight)
	return s.headers(mux)
}

// Sweep deletes expired results until ctx ends.
func (s *Server) Sweep(ctx context.Context, every time.Duration) {
	t := time.NewTicker(every)
	defer t.Stop()
	for {
		if n, err := s.store.DeleteExpired(ctx, s.now()); err != nil {
			s.log.Error("sweep", "err", err)
		} else if n > 0 {
			s.log.Info("sweep", "deleted", n)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

func (s *Server) allowed(origin string) bool {
	return slices.Contains(s.cfg.AllowedOrigins, origin)
}

func (s *Server) headers(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cache-Control", "no-store")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("Vary", "Origin")
		origin := r.Header.Get("Origin")
		if origin != "" && s.allowed(origin) {
			h.Set("Access-Control-Allow-Origin", origin)
		}
		// Browsers send Origin on every cross-site request that can change
		// state; a page elsewhere has no business here (docs/adr/0004).
		if origin != "" && !s.allowed(origin) && r.Method != http.MethodGet {
			writeProblem(w, http.StatusForbidden, "Requests from this site are not accepted.")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) preflight(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("Access-Control-Allow-Methods", "GET, POST, DELETE")
	h.Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
	h.Set("Access-Control-Max-Age", "600")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "version": s.cfg.Version})
}

type created struct {
	ID        string    `json:"id"`
	DeleteKey string    `json:"deleteKey"`
	ExpiresAt time.Time `json:"expiresAt"`
}

func (s *Server) create(w http.ResponseWriter, r *http.Request) {
	if mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); mt != "application/json" {
		writeProblem(w, http.StatusUnsupportedMediaType, "Send the result as application/json.")
		return
	}
	if ok, wait := s.shares.Allow(clientIP(r, s.cfg.TrustedProxyHops), s.now()); !ok {
		w.Header().Set("Retry-After", retryAfter(wait))
		writeProblem(w, http.StatusTooManyRequests, "Too many shared links from this address; try again later.")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, s.cfg.MaxBodyBytes))
	if err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			writeProblem(w, http.StatusRequestEntityTooLarge, "The result is too large to share.")
			return
		}
		writeProblem(w, http.StatusBadRequest, "The request body could not be read.")
		return
	}
	doc, err := decodeResult(body)
	if err != nil {
		writeProblem(w, http.StatusBadRequest, strings.TrimPrefix(err.Error(), errBadResult.Error()+": "))
		return
	}
	now := s.now().UTC()
	key := random(32)
	sum := sha256.Sum256(key)
	sc := store.Result{
		ID:         newID(),
		Doc:        doc,
		DeleteHash: sum[:],
		CreatedAt:  now,
		ExpiresAt:  now.Add(s.cfg.TTL),
	}
	if err := s.store.Put(r.Context(), sc); err != nil {
		s.fail(w, err)
		return
	}
	s.log.Info("shared", "id", sc.ID, "bytes", len(doc))
	writeJSON(w, http.StatusCreated, created{ID: sc.ID, DeleteKey: base64.RawURLEncoding.EncodeToString(key), ExpiresAt: sc.ExpiresAt})
}

var idPattern = regexp.MustCompile(`^[a-z2-7]{26}$`)

func (s *Server) get(w http.ResponseWriter, r *http.Request) {
	if ok, wait := s.reads.Allow(clientIP(r, s.cfg.TrustedProxyHops), s.now()); !ok {
		w.Header().Set("Retry-After", retryAfter(wait))
		writeProblem(w, http.StatusTooManyRequests, "Too many requests; try again shortly.")
		return
	}
	id := r.PathValue("id")
	if !idPattern.MatchString(id) {
		writeProblem(w, http.StatusNotFound, "No shared result has this link. It may have expired.")
		return
	}
	sc, err := s.store.Get(r.Context(), id, s.now())
	if errors.Is(err, store.ErrNotFound) {
		writeProblem(w, http.StatusNotFound, "No shared result has this link. It may have expired.")
		return
	}
	if err != nil {
		s.fail(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"result": json.RawMessage(sc.Doc), "expiresAt": sc.ExpiresAt})
}

func (s *Server) delete(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !idPattern.MatchString(id) || !ok {
		writeProblem(w, http.StatusNotFound, "No shared result has this link.")
		return
	}
	key, err := base64.RawURLEncoding.DecodeString(token)
	sc, getErr := s.store.Get(r.Context(), id, s.now())
	if errors.Is(getErr, store.ErrNotFound) {
		writeProblem(w, http.StatusNotFound, "No shared result has this link.")
		return
	}
	if getErr != nil {
		s.fail(w, getErr)
		return
	}
	sum := sha256.Sum256(key)
	if err != nil || subtle.ConstantTimeCompare(sum[:], sc.DeleteHash) != 1 {
		writeProblem(w, http.StatusForbidden, "This delete key does not match the link.")
		return
	}
	if err := s.store.Delete(r.Context(), id); err != nil && !errors.Is(err, store.ErrNotFound) {
		s.fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) fail(w http.ResponseWriter, err error) {
	s.log.Error("request", "err", err)
	writeProblem(w, http.StatusInternalServerError, "Something went wrong on the server.")
}

func writeProblem(w http.ResponseWriter, status int, detail string) {
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"status": status, "detail": detail})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func retryAfter(d time.Duration) string { return strconv.Itoa(int(d.Seconds()) + 1) }

var idEncoding = base32.StdEncoding.WithPadding(base32.NoPadding)

// newID is 16 random bytes: unguessable, so a link is the only way in.
func newID() string { return strings.ToLower(idEncoding.EncodeToString(random(16))) }

func random(n int) []byte {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand does not fail on supported platforms
	}
	return b
}
