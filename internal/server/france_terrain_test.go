package server

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

func TestFranceTerrainRoutes(t *testing.T) {
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "france-terrain"), 0o755); err != nil {
		t.Fatal(err)
	}
	png, _ := tiles.EncodeTerrarium(make([]float32, tiles.TerrainSize*tiles.TerrainSize))
	for _, name := range []string{"alsace", "Bad_Name"} {
		w, _ := tiles.NewWriter(dir, pmtiles.Png, pmtiles.NoCompression)
		w.Add(tiles.Tile{Z: 11, X: 1066, Y: 707}, png)
		if err := w.Finish(filepath.Join(dir, "france-terrain", name+".pmtiles")); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{}
	if err := s.loadFranceTerrain(dir); err != nil {
		t.Fatal(err)
	}
	defer s.closeFranceTerrain()
	if len(s.franceTerrain) != 1 {
		t.Fatalf("archives %v", s.franceTerrain)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /tiles/{kind}/{z}/{x}/{y}", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusTeapot) })
	mux.HandleFunc("GET /tiles/france-terrain/{region}/{z}/{x}/{y}", s.handleFranceTerrain)
	for path, want := range map[string]int{
		"/tiles/france-terrain/alsace/11/1066/707.png":  http.StatusOK,
		"/tiles/france-terrain/alsace/13/4265/2831.png": http.StatusOK, // overzoom of the z11 tile
		"/tiles/france-terrain/alsace/11/0/0.png":       http.StatusNoContent,
		"/tiles/france-terrain/loire/11/1025/716.png":   http.StatusNotFound,
		"/tiles/france-terrain/Bad_Name/11/1066/707":    http.StatusNotFound,
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		if rec.Code != want {
			t.Errorf("%s = %d, want %d", path, rec.Code, want)
		}
	}
	empty := &Server{}
	if err := empty.loadFranceTerrain(t.TempDir()); err != nil || len(empty.franceTerrain) != 0 {
		t.Fatalf("missing directory: %v %v", err, empty.franceTerrain)
	}
}
