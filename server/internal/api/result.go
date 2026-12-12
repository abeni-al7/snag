package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"
)

// The result document the page shares, mirrored from core/src/share.ts
// (checkShared). It holds the pattern, its verdict, the attack string and the
// measured curve. The server checks shape and limits and stores the
// re-encoded struct, so a stored document holds only these fields whatever
// the request carried.

const (
	maxSource   = 2000
	maxTitle    = 120
	maxFindings = 6
	maxPart     = 200
	maxOverlap  = 80
	maxSamples  = 40
	maxSpans    = 20
)

var (
	verdicts = map[string]bool{"safe": true, "polynomial": true, "exponential": true}
	kinds    = map[string]bool{"polynomial": true, "exponential": true}
	proofs   = map[string]bool{"proven": true, "tested": true, "unknown": true}
	flagsRe  = regexp.MustCompile(`^[dgimsuvy]{0,8}$`)
)

type Sample struct {
	Length int `json:"length"`
	Steps  int `json:"steps"`
}

type Finding struct {
	Kind    string   `json:"kind"`
	Degree  *int     `json:"degree"`
	Prefix  string   `json:"prefix"`
	Pump    string   `json:"pump"`
	Suffix  string   `json:"suffix"`
	Spans   [][2]int `json:"spans"`
	Overlap string   `json:"overlap"`
	Search  bool     `json:"search"`
	Samples []Sample `json:"samples"`
}

type Rewrite struct {
	Source          string `json:"source"`
	Equivalence     string `json:"equivalence"`
	Strings         *int   `json:"strings"`
	CapturesChanged bool   `json:"capturesChanged"`
}

type Result struct {
	V        int       `json:"v"`
	Title    string    `json:"title"`
	Source   string    `json:"source"`
	Flags    string    `json:"flags"`
	Verdict  string    `json:"verdict"`
	Findings []Finding `json:"findings"`
	Rewrite  *Rewrite  `json:"rewrite"`
}

var errBadResult = errors.New("bad result")

func bad(format string, a ...any) error {
	return fmt.Errorf("%w: %s", errBadResult, fmt.Sprintf(format, a...))
}

// length counts UTF-16 code units, as JavaScript's String.length does, so the
// limits here match the page's.
func length(s string) int {
	n := 0
	for _, r := range s {
		if r > 0xffff {
			n += 2
		} else {
			n++
		}
	}
	return n
}

// text reports whether s is valid UTF-8 within max UTF-16 units. Patterns and
// attack strings may hold any character, so only the title is checked for
// control characters.
func text(s string, max int) bool {
	return utf8.ValidString(s) && length(s) <= max
}

func title(s string) bool {
	if !text(s, maxTitle) {
		return false
	}
	for _, r := range s {
		if r < 0x20 {
			return false
		}
	}
	return true
}

// decodeResult parses and checks a request body, returning the canonical
// encoding to store.
func decodeResult(body []byte) ([]byte, error) {
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.DisallowUnknownFields()
	var r Result
	if err := dec.Decode(&r); err != nil {
		return nil, bad("not a Snag result")
	}
	if dec.More() {
		return nil, bad("trailing data after the result")
	}
	if err := r.check(); err != nil {
		return nil, err
	}
	return json.Marshal(r)
}

func (r *Result) check() error {
	if r.V != 1 {
		return bad("unknown result version")
	}
	if !title(r.Title) {
		return bad("the title is too long or has control characters")
	}
	if strings.TrimSpace(r.Source) == "" || !text(r.Source, maxSource) {
		return bad("the pattern is missing or too long")
	}
	if !flagsRe.MatchString(r.Flags) {
		return bad("unknown flags")
	}
	if !verdicts[r.Verdict] {
		return bad("unknown verdict")
	}
	if r.Findings == nil {
		r.Findings = []Finding{}
	}
	if len(r.Findings) > maxFindings {
		return bad("a result holds at most %d findings", maxFindings)
	}
	srcLen := length(r.Source)
	for i := range r.Findings {
		f := &r.Findings[i]
		if !kinds[f.Kind] {
			return bad("unknown finding kind")
		}
		if f.Degree != nil && (*f.Degree < 1 || *f.Degree > 50) {
			return bad("degree out of range")
		}
		if !text(f.Prefix, maxPart) || !text(f.Pump, maxPart) || !text(f.Suffix, maxPart) || !text(f.Overlap, maxOverlap) {
			return bad("an attack string part is too long")
		}
		if f.Spans == nil {
			f.Spans = [][2]int{}
		}
		if len(f.Spans) > maxSpans {
			return bad("too many spans")
		}
		for _, s := range f.Spans {
			if s[0] < 0 || s[1] < s[0] || s[1] > srcLen {
				return bad("a span is outside the pattern")
			}
		}
		if f.Samples == nil {
			f.Samples = []Sample{}
		}
		if len(f.Samples) > maxSamples {
			return bad("too many samples")
		}
		for _, s := range f.Samples {
			if s.Length < 0 || s.Length > 1_000_000 || s.Steps < 0 || s.Steps > 1_000_000_000 {
				return bad("a sample is out of range")
			}
		}
	}
	if w := r.Rewrite; w != nil {
		if strings.TrimSpace(w.Source) == "" || !text(w.Source, maxSource*2) {
			return bad("the rewrite is missing or too long")
		}
		if !proofs[w.Equivalence] {
			return bad("unknown equivalence result")
		}
		if w.Strings != nil && (*w.Strings < 0 || *w.Strings > 1_000_000) {
			return bad("string count out of range")
		}
	}
	return nil
}
