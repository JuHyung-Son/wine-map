package server

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http/httptest"
	"testing"
)

func TestUSVineyardViewportCacheHeaders(t *testing.T) {
	s := &Server{vineyards: &vineyardData{}}
	get := func(query, encoding string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/api/us-vineyards?"+query, nil)
		r.Header.Set("Accept-Encoding", encoding)
		w := httptest.NewRecorder()
		s.handleUSVineyardViewport(w, r)
		return w
	}
	const ok = "bbox=-122.519532,38.272688,-122.167968,38.548166&zoom=11"
	plain, zipped := get(ok, ""), get(ok, "gzip")
	for _, w := range []*httptest.ResponseRecorder{plain, zipped} {
		h := w.Header()
		if w.Code != 200 || h.Get("Cache-Control") != "public, max-age=86400, stale-while-revalidate=604800" || h.Get("Vary") != "Accept-Encoding" || h.Get("Content-Type") != "application/json; charset=utf-8" {
			t.Fatal(w.Code, h)
		}
	}
	if zipped.Header().Get("Content-Encoding") != "gzip" || plain.Header().Get("Content-Encoding") != "" {
		t.Fatal("wrong encoding")
	}
	zr, err := gzip.NewReader(zipped.Body)
	if err != nil {
		t.Fatal(err)
	}
	if body, err := io.ReadAll(zr); err != nil || !bytes.Equal(body, plain.Body.Bytes()) {
		t.Fatal("gzip body differs", err)
	}
	for _, bad := range []string{"bbox=1,2,3", "bbox=0,0,1,1&zoom=25"} {
		if w := get(bad, ""); w.Code != 400 || w.Header().Get("Cache-Control") != "" {
			t.Fatal(bad, w.Code, w.Header())
		}
	}
}
