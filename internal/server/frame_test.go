package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func checkFrameHeaders(t *testing.T, h http.Header, csp, xfo string) {
	t.Helper()
	if !slices.Equal(h.Values("Content-Security-Policy"), []string{csp}) ||
		h.Get("X-Frame-Options") != xfo || len(h.Values("X-Frame-Options")) != 0 && xfo == "" {
		t.Fatalf("want CSP %q and X-Frame-Options %q, got %v", csp, xfo, h)
	}
}

func TestFrameDefaults(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "demo"), 0755); err != nil {
		t.Fatal(err)
	}
	for _, file := range []string{"index.html", "demo/singlefile.html", "about.html"} {
		if err := os.WriteFile(filepath.Join(dir, file), []byte("page"), 0644); err != nil {
			t.Fatal(err)
		}
	}
	h := (&Server{webDir: dir}).Handler()
	for target, status := range map[string]int{
		"/": 200, "/demo/singlefile": 200, "/demo/singlefile/?debug": 200,
		"/demo/singlefile.html": 200, "/about": 200, "/api/version": 200,
		"/index.html": 301, "/missing": 404,
	} {
		t.Run(target, func(t *testing.T) {
			res := get(t, h, target, true).Result()
			if res.StatusCode != status {
				t.Fatalf("got %d, want %d", res.StatusCode, status)
			}
			checkFrameHeaders(t, res.Header, "frame-ancestors 'self'", "SAMEORIGIN")
		})
	}
}

func TestFrameAllowlist(t *testing.T) {
	h := securityHeaders(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusOK) }), frameAllowlist{
		"/embed/singlefile": {"https://singlefilewines.com", "https://www.singlefilewines.com"},
		"/client/":          {"https://client.example"},
		"/client/private":   nil,
	})
	for _, target := range []string{"/demo/singlefile", "/embed/singlefile-more", "/embed/singlefile/child", "/client/private", "/client/../about"} {
		checkFrameHeaders(t, get(t, h, target, false).Result().Header, "frame-ancestors 'self'", "SAMEORIGIN")
	}
	checkFrameHeaders(t, get(t, h, "/client/map", false).Result().Header, "frame-ancestors 'self' https://client.example", "")

	w := httptest.NewRecorder()
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Add("Content-Security-Policy", "default-src 'self'; FRAME-ANCESTORS 'none'; img-src data:")
	w.Header().Add("Content-Security-Policy", "object-src 'none'")
	h.ServeHTTP(w, httptest.NewRequest("GET", "/embed/singlefile?view=map", nil))
	const frames = "frame-ancestors 'self' https://singlefilewines.com https://www.singlefilewines.com"
	checkFrameHeaders(t, get(t, h, "/embed/singlefile", false).Result().Header, frames, "")
	checkFrameHeaders(t, w.Result().Header, "default-src 'self'; img-src data:; "+frames+", object-src 'none'; "+frames, "")
}
