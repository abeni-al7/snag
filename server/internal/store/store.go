// Package store keeps shared results: an opaque, already validated JSON
// document, the hash of its delete key, and when it expires.
package store

import (
	"context"
	"errors"
	"time"
)

var ErrNotFound = errors.New("not found")

type Result struct {
	ID         string
	Doc        []byte
	DeleteHash []byte
	CreatedAt  time.Time
	ExpiresAt  time.Time
}

type Store interface {
	Put(ctx context.Context, s Result) error
	// Get returns ErrNotFound for unknown and for expired results.
	Get(ctx context.Context, id string, now time.Time) (Result, error)
	Delete(ctx context.Context, id string) error
	DeleteExpired(ctx context.Context, now time.Time) (int64, error)
}
