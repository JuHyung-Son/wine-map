package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestItalyTerrainSourceSelection(t *testing.T) {
	dir := t.TempDir()
	local := filepath.Join(dir, "12", "2138")
	if err := os.MkdirAll(local, 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(local, "1479.png"), []byte("local-tinitaly"), 0644); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	italyTerrainMount(dir)(mux)
	for _, tc := range []struct {
		path   string
		status int
		source string
	}{
		{"12/2138/1479", 200, "TINITALY-1.1-10m"},
		{"12/2139/1479", 307, "Mapzen-context"},
		{"5/16/11", 307, "Mapzen-context"},
		{"12/0/0", 404, ""}, {"15/2138/1479", 404, ""},
		{"4/8/5", 404, ""}, {"12/-1/1479", 404, ""},
		{"12/4096/1479", 404, ""}, {"x/2138/1479", 404, ""},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", "/tiles/italy-terrain/"+tc.path, nil))
		if rec.Code != tc.status || rec.Header().Get("X-Terrain-Source") != tc.source {
			t.Errorf("%s: %d %v", tc.path, rec.Code, rec.Header())
		}
		if tc.status == 307 && rec.Header().Get("Location") != "/ign/maps/italy-terrain/"+tc.path {
			t.Errorf("wrong context redirect: %v", rec.Header())
		}
		if tc.status == 200 && rec.Body.String() != "local-tinitaly" {
			t.Errorf("did not serve local raster")
		}
	}
}
