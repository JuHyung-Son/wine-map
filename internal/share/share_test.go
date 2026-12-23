package share

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"testing"
)

func TestSnapshots(t *testing.T) {
	dir := t.TempDir()
	handler := func() *http.ServeMux { m := http.NewServeMux(); New(dir).Routes(m); return m }
	m := handler()
	q := "?lang=ko&view=4,47,12,0,0&scene=" + url.QueryEscape(`{"v":1}`)
	post := func(body string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "/api/shares", bytes.NewBufferString(body))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		m.ServeHTTP(w, r)
		return w
	}
	b, _ := json.Marshal(snapshot{Query: q})
	w := post(string(b))
	if w.Code != 201 {
		t.Fatal(w.Code, w.Body.String())
	}
	var result map[string]string
	_ = json.Unmarshal(w.Body.Bytes(), &result)
	if !ValidID(result["id"]) {
		t.Fatal(result)
	}
	// A fresh handler can retrieve the immutable snapshot after a restart.
	w = httptest.NewRecorder()
	handler().ServeHTTP(w, httptest.NewRequest("GET", "/api/shares/"+result["id"], nil))
	var stored snapshot
	_ = json.Unmarshal(w.Body.Bytes(), &stored)
	if w.Code != 200 || stored.Query != q || w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal(w.Code, stored)
	}
	for _, body := range []string{`{}`, `{"query":"?lang=en"}`, string(b) + `{}`, `{"query":"x","unexpected":true}`} {
		if got := post(body).Code; got != 400 {
			t.Fatalf("invalid body: %d", got)
		}
	}
	for _, id := range []string{"invalid", "AAAAAAAAAAAAAAAA"} {
		w = httptest.NewRecorder()
		m.ServeHTTP(w, httptest.NewRequest("GET", "/api/shares/"+id, nil))
		if w.Code != 404 {
			t.Fatal(w.Code)
		}
	}
	files, _ := os.ReadDir(dir)
	if len(files) != 1 {
		t.Fatal(files)
	}
}
func TestRateLimit(t *testing.T) {
	h := New(t.TempDir())
	r := httptest.NewRequest("POST", "/api/shares", nil)
	for range 50 {
		if !h.allow(r) {
			t.Fatal("early limit")
		}
	}
	if h.allow(r) {
		t.Fatal("missing limit")
	}
}

func TestInvalidCoordinatesAndAnnotations(t *testing.T) {
	for _, view := range []string{"NaN,0,12,0,0", "181,0,12,0,0", "0,0,19,0,0"} {
		if validQuery("?lang=en&view=" + view + "&scene=" + url.QueryEscape(`{"v":1}`)) {
			t.Fatal(view)
		}
	}
	for _, scene := range []string{`{"v":1,"annotations":[{"id":"a","title":"a","memo":"","position":[181,0]}]}`, `{"v":1,"annotations":[{"id":"","title":"","memo":"","position":[0,0]}]}`} {
		if validQuery("?lang=en&view=0,0,12,0,0&scene=" + url.QueryEscape(scene)) {
			t.Fatal(scene)
		}
	}
}

func TestUntitledMarker(t *testing.T) {
	if !validQuery("?lang=en&view=0,0,12,0,0&scene=" + url.QueryEscape(`{"v":1,"annotations":[{"id":"a","title":"","memo":"","position":[0,0]}]}`)) {
		t.Fatal("untitled marker rejected")
	}
}

func TestSceneLanguages(t *testing.T) {
	for lang, want := range map[string]bool{"fr": true, "it": true, "es": true, "en": true, "ja": true, "ko": true, "de": false, "constructor": false} {
		query := "?lang=" + lang + "&view=0,0,12,0,0&scene=" + url.QueryEscape(`{"v":1}`)
		if validQuery(query) != want {
			t.Fatal(lang)
		}
	}
}
