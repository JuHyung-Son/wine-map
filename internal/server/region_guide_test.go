package server

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestRegionGuideStaticRoutes(t *testing.T) {
	dir := t.TempDir()
	for _, lang := range []string{"ko", "en", "ja"} {
		if err := os.MkdirAll(filepath.Join(dir, lang, "regions"), 0700); err != nil {
			t.Fatal(err)
		}
		for _, slug := range []string{"burgundy", "barolo", "napa-valley", "meursault", "montrachet"} {
			body := "<html lang=" + lang + "><h1>" + slug + "</h1></html>"
			if err := os.WriteFile(filepath.Join(dir, lang, "regions", slug+".html"), []byte(body), 0600); err != nil {
				t.Fatal(err)
			}
			s := &Server{webDir: dir}
			path := "/" + lang + "/regions/" + slug
			w := httptest.NewRecorder()
			s.handleStatic(w, httptest.NewRequest("GET", path, nil))
			if w.Code != 200 || w.Body.String() != body || w.Header().Get("X-Robots-Tag") != "" {
				t.Fatal(path, w.Code, w.Header())
			}
			for _, suffix := range []string{"/", ".html"} {
				w = httptest.NewRecorder()
				s.handleStatic(w, httptest.NewRequest("GET", path+suffix+"?lang=en", nil))
				if w.Code != 301 || w.Header().Get("Location") != path+"?lang=en" {
					t.Fatal(path, suffix, w.Code, w.Header())
				}
			}
		}
	}
	for _, path := range []string{"/en/regions/missing", "/ko/regions/missing.html", "/fr/regions/barolo"} {
		w := httptest.NewRecorder()
		(&Server{webDir: dir}).handleStatic(w, httptest.NewRequest("GET", path, nil))
		if w.Code != 404 {
			t.Fatal(path, w.Code)
		}
	}
}
func TestProducerGuideStaticRoutes(t *testing.T) {
	dir := t.TempDir()
	for _, lang := range []string{"ko", "en", "ja"} {
		path := "/" + lang + "/producers/vietti"
		file := filepath.Join(dir, lang, "producers", "vietti.html")
		if err := os.MkdirAll(filepath.Dir(file), 0700); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte("Vietti guide"), 0600); err != nil {
			t.Fatal(err)
		}
		for _, suffix := range []string{"", "/", ".html"} {
			w := httptest.NewRecorder()
			(&Server{webDir: dir}).handleStatic(w, httptest.NewRequest("GET", path+suffix, nil))
			if suffix == "" {
				if w.Code != 200 || w.Body.String() != "Vietti guide" {
					t.Fatal(w.Code, w.Body.String())
				}
			} else if w.Code != 301 || w.Header().Get("Location") != path {
				t.Fatal(w.Code, w.Header())
			}
		}
		w := httptest.NewRecorder()
		(&Server{webDir: dir}).handleStatic(w, httptest.NewRequest("GET", "/"+lang+"/producers/missing", nil))
		if w.Code != 404 {
			t.Fatal(w.Code)
		}
	}
}
func TestLegacySharedMapNoIndex(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "index.html"), []byte("map"), 0600); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	(&Server{webDir: dir}).handleStatic(w, httptest.NewRequest("GET", "/?scene=test", nil))
	if w.Code != 200 || w.Header().Get("X-Robots-Tag") != "noindex, nofollow" || w.Header().Get("Referrer-Policy") != "no-referrer" {
		t.Fatal(w.Code, w.Header())
	}
}

func TestRegionGuideFocusServesMap(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "en", "regions"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(filepath.Join(dir, "en", "producers"), 0700); err != nil {
		t.Fatal(err)
	}
	for path, body := range map[string]string{"index.html": "map shell", "en/regions/barolo.html": "barolo guide", "en/producers/vietti.html": "vietti guide"} {
		if err := os.WriteFile(filepath.Join(dir, filepath.FromSlash(path)), []byte(body), 0600); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{webDir: dir}
	cases := []struct {
		url, body, robots string
	}{
		{"/en/regions/barolo", "barolo guide", ""},
		{"/en/regions/barolo?utm_source=instagram", "barolo guide", ""},
		{"/en/regions/barolo?focus=serralunga-dalba&utm_source=instagram", "map shell", "noindex, nofollow"},
		{"/en/regions/barolo?focus=", "map shell", "noindex, nofollow"},
		{"/en/producers/vietti?focus=x", "vietti guide", ""},
	}
	for _, c := range cases {
		w := httptest.NewRecorder()
		s.handleStatic(w, httptest.NewRequest("GET", c.url, nil))
		if w.Code != 200 || w.Body.String() != c.body || w.Header().Get("X-Robots-Tag") != c.robots {
			t.Fatal(c.url, w.Code, w.Body.String(), w.Header())
		}
	}
	w := httptest.NewRecorder()
	s.handleStatic(w, httptest.NewRequest("GET", "/en/regions/barolo/?focus=brea&utm_source=instagram", nil))
	if w.Code != 301 || w.Header().Get("Location") != "/en/regions/barolo?focus=brea&utm_source=instagram" {
		t.Fatal(w.Code, w.Header())
	}
	w = httptest.NewRecorder()
	s.handleStatic(w, httptest.NewRequest("GET", "/en/regions/missing?focus=x", nil))
	if w.Code != 404 {
		t.Fatal(w.Code)
	}
}
