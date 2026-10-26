package server

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestSharedMapShell(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("map shell"), 0600); err != nil {
		t.Fatal(err)
	}
	s := &Server{webDir: dir}
	for _, path := range []string{"/s/Abcdefgh1234_-xy", "/s/AAAAAAAAAAAAAAAA"} {
		w := httptest.NewRecorder()
		s.handleStatic(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 200 || w.Body.String() != "map shell" || w.Header().Get("Referrer-Policy") != "no-referrer" || w.Header().Get("X-Robots-Tag") != "noindex, nofollow" {
			t.Fatal(w.Code, w.Header())
		}
	}
	for _, path := range []string{"/s/invalid", "/s/AAAAAAAAAAAAAAAA/extra", "/not-a-page"} {
		w := httptest.NewRecorder()
		s.handleStatic(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 404 {
			t.Fatal(path, w.Code)
		}
	}
}
