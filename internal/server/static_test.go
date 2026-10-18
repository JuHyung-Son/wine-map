package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

// Run after the web build with CHROME set to include the real HTTP/browser check.
func TestBuiltSEO(t *testing.T) {
	if os.Getenv("CHROME") == "" {
		t.Skip("set CHROME and build web first for the browser check")
	}
	if _, err := os.Stat("../../web/dist/sitemap.xml"); err != nil {
		t.Fatal("build web first: ", err)
	}
	s := &Server{webDir: "../../web/dist"}
	srv := httptest.NewServer(http.HandlerFunc(s.handleStatic))
	defer srv.Close()
	cmd := exec.Command("node", "../../web/scripts/seo.mjs", srv.URL)
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("SEO browser check: %v\n%s", err, output)
	}
	t.Log(string(output))
}

// Keep HTTP routing coverage independent of the multi-GB map dataset.
func TestStaticPageRoutes(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"index", "about", "guide", "privacy", "contact"} {
		if err := os.WriteFile(filepath.Join(dir, name+".html"), []byte("<title>"+name+"</title>"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{webDir: dir}
	h := http.HandlerFunc(s.handleStatic)
	for _, path := range []string{"/", "/about", "/guide", "/privacy", "/contact"} {
		for _, gzip := range []bool{false, true} {
			rec := get(t, h, path+"?utm_source=test", gzip)
			name := path[1:]
			if name == "" {
				name = "index"
			}
			if rec.Code != 200 || string(body(t, rec)) != "<title>"+name+"</title>" || rec.Header().Get("Cache-Control") != "no-cache" {
				t.Fatalf("%s gzip=%v: %d %s", path, gzip, rec.Code, rec.Body.String())
			}
		}
	}
	for from, to := range map[string]string{"/index.html": "/", "/guide.html": "/guide", "/about/": "/about", "/privacy/?x=1": "/privacy?x=1"} {
		rec := get(t, h, from, false)
		if rec.Code != 301 || rec.Header().Get("Location") != to {
			t.Fatalf("redirect %s: %d %s", from, rec.Code, rec.Header().Get("Location"))
		}
	}
	for _, path := range []string{"/missing", "/missing.png", "/api/missing", "/assets/missing.js", "/fonts/missing.pbf"} {
		if rec := get(t, h, path, false); rec.Code != 404 {
			t.Fatalf("%s: %d", path, rec.Code)
		}
	}
}
