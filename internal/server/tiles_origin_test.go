package server

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

func TestNormalizeTilesOrigin(t *testing.T) {
	for in, want := range map[string]string{
		"":                                     "",
		"  ":                                   "",
		" https://Tiles.WineGIS.com/ ":         "https://tiles.winegis.com",
		"http://127.0.0.1:8787":                "http://127.0.0.1:8787",
		"https://tiles.winegis.com/v/20261222": "https://tiles.winegis.com/v/20261222",
		"https://tiles.winegis.com/v/2026.1/":  "https://tiles.winegis.com/v/2026.1",
		"https://tiles.winegis.com/current":    "https://tiles.winegis.com/current",
		"https://tiles.winegis.com/current/":   "https://tiles.winegis.com/current",
	} {
		if got, err := NormalizeTilesOrigin(in); err != nil || got != want {
			t.Errorf("%q: got %q, %v; want %q", in, got, err, want)
		}
	}
	for _, in := range []string{
		"tiles.winegis.com", "//tiles.winegis.com", "ftp://tiles.winegis.com", "javascript:alert(1)", "https://",
		"https://user:secret@tiles.winegis.com", "https://tiles.winegis.com/tiles", "https://tiles.winegis.com/v/",
		"https://tiles.winegis.com/v/a/b", "https://tiles.winegis.com/current/x", "https://tiles.winegis.com/currently",
		"https://tiles.winegis.com/Current", "https://tiles.winegis.com/v/current/x", "https://tiles.winegis.com?x=1", "https://tiles.winegis.com#x", `https://a"><script>`,
	} {
		got, err := NormalizeTilesOrigin(in)
		if err == nil || got != "" {
			t.Errorf("%q: got %q, want an error", in, got)
		} else if strings.Contains(err.Error(), "secret") {
			t.Errorf("%q: error leaks the password: %v", in, err)
		}
	}
}

const tilesMeta = `<meta name="winemap-tiles-origin" content="https://tiles.winegis.com">`

// tilesOriginSite serves a page and an asset through the real static handler.
func tilesOriginSite(t *testing.T, origin string) http.Handler {
	t.Helper()
	dir := t.TempDir()
	for name, body := range map[string]string{
		"index.html":    "<!doctype html><html><head><title>t</title></head><body></body></html>",
		"assets/app.js": "const page = '<head></head>';",
	} {
		p := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{webDir: dir}
	return WithTilesOrigin(origin, http.HandlerFunc(s.handleStatic))
}

func ask(h http.Handler, method, path string, header map[string]string) *http.Response {
	r := httptest.NewRequest(method, path, nil)
	for k, v := range header {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w.Result()
}

func text(t *testing.T, res *http.Response) string {
	t.Helper()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	if n := res.Header.Get("Content-Length"); n != "" && n != strconv.Itoa(len(b)) {
		t.Errorf("Content-Length %s for %d bytes", n, len(b))
	}
	if res.Header.Get("Content-Encoding") == "gzip" {
		if b, err = gunzip(b); err != nil {
			t.Fatal(err)
		}
	}
	return string(b)
}

func TestWithTilesOriginInjectsIntoHTMLOnly(t *testing.T) {
	h := tilesOriginSite(t, "https://tiles.winegis.com/")
	for _, encoding := range []string{"", "gzip"} {
		header := map[string]string{"Accept-Encoding": encoding}
		page := ask(h, "GET", "/", header)
		if got := text(t, page); page.StatusCode != 200 || !strings.Contains(got, tilesMeta+"</head>") || strings.Count(got, tilesMeta) != 1 {
			t.Errorf("%q: page %d %s", encoding, page.StatusCode, got)
		}
		if page.Header.Get("Content-Encoding") != encoding || page.Header.Get("Cache-Control") != "no-cache" || page.Header.Get("Last-Modified") != "" {
			t.Errorf("%q: headers %v", encoding, page.Header)
		}
		asset := ask(h, "GET", "/assets/app.js", header)
		if got := text(t, asset); got != "const page = '<head></head>';" || asset.Header.Get("Last-Modified") == "" {
			t.Errorf("%q: asset changed: %s %v", encoding, got, asset.Header)
		}
	}
	if res := ask(h, "GET", "/missing", nil); res.StatusCode != 404 {
		t.Errorf("missing page: %d", res.StatusCode)
	}
	head := ask(h, "HEAD", "/", nil)
	if head.StatusCode != 200 || head.Header.Get("Content-Length") != "" || text(t, head) != "" {
		t.Errorf("HEAD: %d %v", head.StatusCode, head.Header)
	}
}

func TestWithTilesOriginRevalidation(t *testing.T) {
	h := tilesOriginSite(t, "https://tiles.winegis.com")
	etag := ask(h, "GET", "/", nil).Header.Get("ETag")
	if res := ask(h, "GET", "/", map[string]string{"If-None-Match": etag}); etag == "" || res.StatusCode != 304 || text(t, res) != "" {
		t.Errorf("same page: %q %d", etag, res.StatusCode)
	}
	// Copies stored under another configuration are replaced, in both directions.
	other := tilesOriginSite(t, "https://tiles.winegis.com/v/2")
	plain := tilesOriginSite(t, "")
	future := time.Now().Add(time.Hour).UTC().Format(http.TimeFormat)
	for name, res := range map[string]*http.Response{
		"new version":   ask(other, "GET", "/", map[string]string{"If-None-Match": etag}),
		"disabled":      ask(plain, "GET", "/", map[string]string{"If-None-Match": etag}),
		"newly enabled": ask(h, "GET", "/", map[string]string{"If-Modified-Since": future, "Accept": "text/html,*/*"}),
	} {
		if res.StatusCode != 200 {
			t.Errorf("%s: %d, want the full page", name, res.StatusCode)
		}
	}
}

func TestWithTilesOriginDisabled(t *testing.T) {
	for _, origin := range []string{"", "not a url"} {
		h := tilesOriginSite(t, origin)
		if _, wrapped := h.(http.HandlerFunc); !wrapped {
			t.Fatalf("%q: unexpected handler %T", origin, h)
		}
		page := ask(h, "GET", "/", nil)
		if strings.Contains(text(t, page), "winemap-tiles-origin") || page.Header.Get("Last-Modified") == "" {
			t.Errorf("%q: page was changed: %v", origin, page.Header)
		}
	}
}
