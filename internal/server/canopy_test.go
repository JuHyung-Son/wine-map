package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestCanopyFiles(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"index.json", "0849-6682.json", "status.json"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(`[]`), 0600); err != nil {
			t.Fatal(err)
		}
	}
	mux := http.NewServeMux()
	canopyMount(dir)(mux)
	for name, want := range map[string]int{"index.json": 200, "0849-6682.json": 200, "status.json": 404, "unknown.json": 404, "0000-0000.json": 404} {
		r := httptest.NewRecorder()
		mux.ServeHTTP(r, httptest.NewRequest("GET", "/api/canopy/"+name, nil))
		if r.Code != want {
			t.Fatalf("%s: got %d want %d", name, r.Code, want)
		}
	}
}
