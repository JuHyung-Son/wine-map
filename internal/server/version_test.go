package server

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestVersion(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "20261019-us")
	if err := os.Mkdir(target, 0755); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(root, "current")
	if err := os.Symlink(target, link); err != nil {
		t.Fatal(err)
	}
	s := &Server{dataVersion: dataVersion(link)}
	// Capture the data loaded at startup, not a later symlink target.
	if err := os.Remove(link); err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	s.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/version", nil))
	var got Version
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Commit != Commit || got.BuiltAt != BuiltAt || got.DataVersion != "20261019-us" {
		t.Fatalf("unexpected version: %+v", got)
	}
	if rec.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("version must not be cached")
	}
}
