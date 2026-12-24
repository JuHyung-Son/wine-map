package server

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"winemap/internal/geography"
)

func TestGeographyHTTP(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "input.json")
	raw := `{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"id":"test","name":"Test"},"geometry":{"type":"Point","coordinates":[15,37.8]}}]}`
	if err := os.WriteFile(src, []byte(raw), 0600); err != nil {
		t.Fatal(err)
	}
	if err := geography.Build(src, filepath.Join(dir, "geography", "etna-contrada-reference.pmtiles"), 7); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadGeography(dir); err != nil {
		t.Fatal(err)
	}
	defer func() {
		for _, r := range s.geography {
			r.Close()
		}
	}()
	for _, tc := range []struct {
		name, z, x, y string
		status        int
	}{{"unknown", "7", "0", "0", 404}, {"etna-contrada-reference", "99", "0", "0", 400}, {"etna-contrada-reference", "7", "0", "0", 204}, {"etna-contrada-reference", "7", "69", "49", 200}} {
		r := httptest.NewRequest("GET", "/", nil)
		r.SetPathValue("name", tc.name)
		r.SetPathValue("z", tc.z)
		r.SetPathValue("x", tc.x)
		r.SetPathValue("y", tc.y)
		w := httptest.NewRecorder()
		s.handleGeography(w, r)
		if w.Code != tc.status {
			t.Fatalf("%+v: %d", tc, w.Code)
		}
		if w.Code == 200 && (w.Header().Get("Content-Encoding") != "gzip" || w.Body.Len() == 0) {
			t.Fatal("missing compressed vector")
		}
	}
}
