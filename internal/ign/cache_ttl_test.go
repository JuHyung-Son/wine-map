package ign

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestDefaultCacheLifetime90Days(t *testing.T) {
	p := New(t.TempDir())
	if p.TTL != 90*24*time.Hour {
		t.Fatalf("cache lifetime = %s", p.TTL)
	}
	path := filepath.Join(p.Dir, "tile")
	if err := os.WriteFile(path, []byte("cached tile"), 0644); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		days  int
		fresh bool
	}{{60, true}, {89, true}, {91, false}} {
		modified := time.Now().Add(-time.Duration(tc.days) * 24 * time.Hour)
		if err := os.Chtimes(path, modified, modified); err != nil {
			t.Fatal(err)
		}
		body, fresh := p.read("tile")
		if string(body) != "cached tile" || fresh != tc.fresh {
			t.Fatalf("%d-day cache: body=%q fresh=%v", tc.days, body, fresh)
		}
	}
}
