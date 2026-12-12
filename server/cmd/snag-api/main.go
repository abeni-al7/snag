// snag-api stores shared Snag results. Configuration is by
// environment variable (see docs/DEPLOY.md in the project root).
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/abeni-al7/cool-proj/projects/snag/server/internal/api"
	"github.com/abeni-al7/cool-proj/projects/snag/server/internal/store"
)

const version = "0.1.0"

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("exit", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	port := env("PORT", "8797")
	cfg := api.Config{
		AllowedOrigins:   strings.Fields(strings.ReplaceAll(env("ALLOWED_ORIGINS", "http://localhost:5186"), ",", " ")),
		TrustedProxyHops: envInt("TRUSTED_PROXY_HOPS", 0),
		TTL:              time.Duration(envInt("TTL_DAYS", 30)) * 24 * time.Hour,
		MaxBodyBytes:     int64(envInt("MAX_BODY_KB", 64)) << 10,
		SharesPerHour:    envInt("SHARES_PER_HOUR", 20),
		ReadsPerMinute:   envInt("READS_PER_MINUTE", 120),
		Version:          version,
	}

	var st store.Store
	if url := os.Getenv("DATABASE_URL"); url != "" {
		pg, err := store.NewPostgres(ctx, url)
		if err != nil {
			return fmt.Errorf("connect to Postgres: %w", err)
		}
		defer pg.Close()
		st = pg
		log.Info("store", "kind", "postgres")
	} else {
		st = store.NewMemory()
		log.Info("store", "kind", "memory")
	}

	srv := api.New(cfg, st, log)
	go srv.Sweep(ctx, time.Hour)

	httpServer := &http.Server{
		Addr:              ":" + port,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       120 * time.Second,
		MaxHeaderBytes:    16 << 10,
	}
	errs := make(chan error, 1)
	go func() {
		log.Info("listening", "port", port, "version", version)
		errs <- httpServer.ListenAndServe()
	}()
	select {
	case err := <-errs:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
	}
	shutdown, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return httpServer.Shutdown(shutdown)
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func envInt(key string, fallback int) int {
	v, err := strconv.Atoi(os.Getenv(key))
	if err != nil {
		return fallback
	}
	return v
}
