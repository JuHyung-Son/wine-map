package server

import (
	"bytes"
	"compress/gzip"
	"encoding/xml"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestStaticSitemap(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("<!doctype html><title>app</title>"), 0o644); err != nil {
		t.Fatal(err)
	}
	h := http.HandlerFunc((&Server{webDir: dir}).handleStatic)
	// A missing sitemap must never be replaced by the SPA HTML shell.
	if rec := get(t, h, "/sitemap.xml", false); rec.Code != http.StatusNotFound {
		t.Fatalf("missing sitemap: got %d, want 404", rec.Code)
	}
	const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://winegis.com/</loc></url></urlset>`
	if err := os.WriteFile(filepath.Join(dir, "sitemap.xml"), []byte(sitemap), 0o644); err != nil {
		t.Fatal(err)
	}
	for _, gzip := range []bool{false, true} {
		rec := get(t, h, "/sitemap.xml", gzip)
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "application/xml; charset=utf-8" {
			t.Fatalf("sitemap gzip=%v: %d %s", gzip, rec.Code, rec.Header().Get("Content-Type"))
		}
		data := body(t, rec)
		if string(data) != sitemap {
			t.Fatalf("unexpected sitemap body: %s", data)
		}
		var doc struct {
			XMLName xml.Name `xml:"http://www.sitemaps.org/schemas/sitemap/0.9 urlset"`
			URLs    []string `xml:"url>loc"`
		}
		if err := xml.Unmarshal(data, &doc); err != nil {
			t.Fatal(err)
		}
		if len(doc.URLs) != 1 || doc.URLs[0] != "https://winegis.com/" {
			t.Fatalf("unexpected sitemap URLs: %v", doc.URLs)
		}
	}
}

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
	for _, name := range []string{"index", "about", "guide", "privacy", "terms", "refund", "contact", "releases", "business"} {
		if err := os.WriteFile(filepath.Join(dir, name+".html"), []byte("<title>"+name+"</title>"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{webDir: dir}
	h := http.HandlerFunc(s.handleStatic)
	for _, path := range []string{"/", "/about", "/guide", "/privacy", "/terms", "/refund", "/contact", "/releases", "/business"} {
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
	for from, to := range map[string]string{"/business.html": "/business", "/business/?x=1": "/business?x=1", "/releases.html": "/releases", "/releases/?lang=en": "/releases?lang=en", "/index.html": "/", "/guide.html": "/guide", "/about/": "/about", "/privacy/?x=1": "/privacy?x=1", "/terms.html": "/terms", "/refund/?x=1": "/refund?x=1"} {
		rec := get(t, h, from, false)
		if rec.Code != 301 || rec.Header().Get("Location") != to {
			t.Fatalf("redirect %s: %d %s", from, rec.Code, rec.Header().Get("Location"))
		}
	}
	redirects := map[string]string{"/en/business": "/business", "/en/business/?x=1": "/business?x=1"}
	for _, lang := range []string{"fr", "it", "es", "ja", "ko"} {
		path, page := "/"+lang+"/business", "<title>"+lang+" business</title>"
		if err := os.MkdirAll(filepath.Join(dir, lang), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, lang, "business.html"), []byte(page), 0o644); err != nil {
			t.Fatal(err)
		}
		if rec := get(t, h, path+"?utm_source=test", false); rec.Code != 200 || string(body(t, rec)) != page {
			t.Fatalf("%s: %d %s", path, rec.Code, rec.Body.String())
		}
		redirects[path+"/"] = path
		redirects[path+".html?x=1"] = path + "?x=1"
		redirects["/business?lang="+lang+"&x=1"] = path + "?x=1"
	}
	for from, to := range redirects {
		if rec := get(t, h, from, false); rec.Code != 301 || rec.Header().Get("Location") != to {
			t.Fatalf("redirect %s: %d %s", from, rec.Code, rec.Header().Get("Location"))
		}
	}
	for _, path := range []string{"/de/business", "/business/unknown", "/missing", "/missing.png", "/api/missing", "/assets/missing.js", "/fonts/missing.pbf"} {
		if rec := get(t, h, path, false); rec.Code != 404 {
			t.Fatalf("%s: %d", path, rec.Code)
		}
	}
}

// Info pages in every language but English are generated under /{lang}/… . English lives at
// the unprefixed path; the former /en/… URLs redirect there.
func TestInfoPageStaticRoutes(t *testing.T) {
	dir := t.TempDir()
	ids := []string{"guide", "about", "privacy", "terms", "refund", "contact", "releases"}
	for _, name := range ids {
		if err := os.WriteFile(filepath.Join(dir, name+".html"), []byte("en "+name), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	for _, lang := range []string{"fr", "it", "es", "ja", "ko"} {
		if err := os.MkdirAll(filepath.Join(dir, lang), 0o700); err != nil {
			t.Fatal(err)
		}
		for _, id := range ids {
			if err := os.WriteFile(filepath.Join(dir, lang, id+".html"), []byte(lang+" "+id), 0o644); err != nil {
				t.Fatal(err)
			}
		}
	}
	h := http.HandlerFunc((&Server{webDir: dir}).handleStatic)
	for _, id := range ids {
		path := "/" + id
		if rec := get(t, h, path, false); rec.Code != 200 || string(body(t, rec)) != "en "+id || rec.Header().Get("Content-Type") != "text/html; charset=utf-8" {
			t.Fatalf("%s: %d %s", path, rec.Code, rec.Body.String())
		}
		for _, from := range []string{"/en/" + id, "/en/" + id + "/", "/en/" + id + ".html"} {
			if rec := get(t, h, from+"?utm=1", false); rec.Code != 301 || rec.Header().Get("Location") != path+"?utm=1" {
				t.Fatalf("%s: %d %s", from, rec.Code, rec.Header().Get("Location"))
			}
		}
		for _, lang := range []string{"fr", "it", "es", "ja", "ko"} {
			if rec := get(t, h, path+"?lang="+lang+"&from=menu", false); rec.Code != 301 || rec.Header().Get("Location") != "/"+lang+path+"?from=menu" {
				t.Fatalf("query lang %s %s: %d %s", lang, path, rec.Code, rec.Header().Get("Location"))
			}
		}
	}
	for _, lang := range []string{"fr", "it", "es", "ja", "ko"} {
		for _, id := range ids {
			path := "/" + lang + "/" + id
			if rec := get(t, h, path, false); rec.Code != 200 || string(body(t, rec)) != lang+" "+id || rec.Header().Get("Content-Type") != "text/html; charset=utf-8" {
				t.Fatalf("%s: %d %s", path, rec.Code, rec.Body.String())
			}
			for _, suffix := range []string{"/", ".html"} {
				if rec := get(t, h, path+suffix+"?lang=en", false); rec.Code != 301 || rec.Header().Get("Location") != path+"?lang=en" {
					t.Fatalf("%s%s: %d %s", path, suffix, rec.Code, rec.Header().Get("Location"))
				}
			}
		}
	}
	for _, path := range []string{"/de/guide", "/fr/business", "/de", "/en/guide/extra", "/en/missing"} {
		if rec := get(t, h, path, false); rec.Code != 404 {
			t.Fatalf("%s: %d", path, rec.Code)
		}
	}
}

// The map has a single URL, so /{lang} opens it with ?lang= and keeps the other parameters.
func TestLanguageHomeRedirect(t *testing.T) {
	h := http.HandlerFunc((&Server{webDir: t.TempDir()}).handleStatic)
	for _, lang := range siteLanguages {
		for from, to := range map[string]string{
			"/" + lang:                      "/?lang=" + lang,
			"/" + lang + "/":                "/?lang=" + lang,
			"/" + lang + "?region=rioja":    "/?lang=" + lang + "&region=rioja",
			"/" + lang + "/?lang=xx&debug=": "/?debug=&lang=" + lang,
		} {
			if rec := get(t, h, from, false); rec.Code != 301 || rec.Header().Get("Location") != to {
				t.Fatalf("%s: %d %s", from, rec.Code, rec.Header().Get("Location"))
			}
		}
	}
}

// Serves the built web/dist through the real static handler and runs the crawler-view
// check (no JS) on every sitemap URL. Run with SEO_STATIC=1 after `npm run build`.
func TestBuiltStaticSEO(t *testing.T) {
	if os.Getenv("SEO_STATIC") == "" {
		t.Skip("set SEO_STATIC=1 and build web first")
	}
	srv := httptest.NewServer(http.HandlerFunc((&Server{webDir: "../../web/dist"}).handleStatic))
	defer srv.Close()
	output, err := exec.Command("node", "../../web/scripts/seo-static-check.mjs", srv.URL).CombinedOutput()
	if err != nil {
		t.Fatalf("static SEO check: %v\n%s", err, output)
	}
	t.Log(string(output))
}

func TestStaticGeoJSONCache(t *testing.T) {
	dir := t.TempDir()
	s := &Server{webDir: dir}
	for path, want := range map[string]string{
		"/data/boundary.geojson":  "public, max-age=300, must-revalidate",
		"/data/config.json":       "no-cache",
		"/other/boundary.geojson": "no-cache",
		"/assets/app.js":          "public, max-age=31536000, immutable",
	} {
		file := filepath.Join(dir, path)
		if err := os.MkdirAll(filepath.Dir(file), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte("{}"), 0644); err != nil {
			t.Fatal(err)
		}
		w := httptest.NewRecorder()
		s.handleStatic(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 200 || w.Header().Get("Cache-Control") != want {
			t.Errorf("%s: %d %v", path, w.Code, w.Header())
		}
	}
}

func TestStaticGeoJSONGzip(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "data"), 0755); err != nil {
		t.Fatal(err)
	}
	want := []byte(`{"type":"FeatureCollection","features":[` + strings.Repeat(" ", 4096) + `]}`)
	if err := os.WriteFile(filepath.Join(dir, "data/boundary.geojson"), want, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{webDir: dir}
	r := httptest.NewRequest("GET", "/data/boundary.geojson", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	w := httptest.NewRecorder()
	s.handleStatic(w, r)
	for name, value := range map[string]string{
		"Content-Encoding": "gzip",
		"Vary":             "Accept-Encoding",
		"Content-Type":     "application/geo+json",
		"Cache-Control":    "public, max-age=300, must-revalidate",
	} {
		if got := w.Header().Get(name); got != value {
			t.Errorf("%s = %q, want %q", name, got, value)
		}
	}
	if w.Body.Len() >= len(want) {
		t.Errorf("compressed body is %d bytes, original %d", w.Body.Len(), len(want))
	}
	zr, err := gzip.NewReader(w.Body)
	if err != nil {
		t.Fatal(err)
	}
	got, err := io.ReadAll(zr)
	if err != nil || !bytes.Equal(got, want) {
		t.Errorf("decoded body differs from the file: %v", err)
	}
}

func TestSinglefilePreview(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "demo"), 0755); err != nil {
		t.Fatal(err)
	}
	const preview = "<title>Singlefile Wines</title>"
	if err := os.WriteFile(filepath.Join(dir, "demo", "singlefile.html"), []byte(preview), 0644); err != nil {
		t.Fatal(err)
	}
	h := http.HandlerFunc((&Server{webDir: dir}).handleStatic)
	for _, path := range []string{"/demo/singlefile", "/demo/singlefile/?debug", "/demo/singlefile.html"} {
		for _, gzip := range []bool{false, true} {
			rec := get(t, h, path, gzip)
			if rec.Code != 200 || rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" || string(body(t, rec)) != preview {
				t.Fatalf("%s gzip=%v: %d %v", path, gzip, rec.Code, rec.Header())
			}
		}
	}
}

func TestBusinessPreviews(t *testing.T) {
	dir := t.TempDir()
	h := http.HandlerFunc((&Server{webDir: dir}).handleStatic)
	for prefix, page := range map[string]string{"p": "<title>Sample Portfolio</title>", "w": "<title>Sample Winery</title>"} {
		if err := os.Mkdir(filepath.Join(dir, prefix), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, prefix, "demo.html"), []byte(page), 0644); err != nil {
			t.Fatal(err)
		}
		for _, suffix := range []string{"", "?embed=1", "/", ".html"} {
			path := "/" + prefix + "/demo" + suffix
			rec := get(t, h, path, false)
			if rec.Code != 200 || rec.Header().Get("X-Robots-Tag") != "noindex, nofollow" || rec.Body.String() != page {
				t.Fatalf("%s: %d %v", path, rec.Code, rec.Header())
			}
		}
		if got := get(t, h, "/"+prefix+"/unknown", false).Code; got != 404 {
			t.Fatalf("unexpected /%s/unknown status: %d", prefix, got)
		}
	}
}
