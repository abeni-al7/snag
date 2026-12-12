package store

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"
)

// Runs against a real Postgres when STAMPEDE_TEST_DATABASE_URL is set, for
// example a throwaway container; skipped otherwise.
func TestPostgresRoundTrip(t *testing.T) {
	url := os.Getenv("STAMPEDE_TEST_DATABASE_URL")
	if url == "" {
		t.Skip("STAMPEDE_TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pg, err := NewPostgres(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pg.Close()
	if _, err := pg.pool.Exec(ctx, Schema); err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC().Truncate(time.Second)
	sc := Result{ID: "testroundtrip" + now.Format("150405"), Doc: []byte(`{"v":1,"name":"x"}`), DeleteHash: []byte{1, 2, 3}, CreatedAt: now, ExpiresAt: now.Add(time.Hour)}
	if err := pg.Put(ctx, sc); err != nil {
		t.Fatalf("put: %v", err)
	}
	got, err := pg.Get(ctx, sc.ID, now)
	if err != nil || string(got.Doc) != `{"v": 1, "name": "x"}` || len(got.DeleteHash) != 3 {
		t.Fatalf("get: %v %s", err, got.Doc)
	}
	if _, err := pg.Get(ctx, sc.ID, now.Add(2*time.Hour)); !errors.Is(err, ErrNotFound) {
		t.Fatalf("expired get: %v", err)
	}
	if n, err := pg.DeleteExpired(ctx, now.Add(2*time.Hour)); err != nil || n < 1 {
		t.Fatalf("sweep: %d %v", n, err)
	}
	if err := pg.Delete(ctx, sc.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("delete after sweep: %v", err)
	}
}
