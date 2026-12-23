package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

func TestSlopeAndAspectComeFromArchives(t *testing.T) {
	dir := t.TempDir()
	png := []byte("\x89PNG slope")
	w, err := tiles.NewWriter(dir, pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		t.Fatal(err)
	}
	if err := w.Add(tiles.Tile{Z: 14, X: 8418, Y: 5752}, png); err != nil {
		t.Fatal(err)
	}
	if err := w.Finish(filepath.Join(dir, "slope.pmtiles")); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadExtras(dir); err != nil {
		t.Fatal(err)
	}
	defer s.closeExtras()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /tiles/{name}/{z}/{x}/{y}", s.handleExtraTile)
	mux.HandleFunc("GET /tiles/{name}/tile.json", s.handleTileJSON)
	call := func(path string) *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest("GET", path, nil))
		return rec
	}

	rec := call("/tiles/slope/14/8418/5752.png")
	if rec.Code != http.StatusOK || rec.Body.String() != string(png) || rec.Header().Get("Content-Type") != "image/png" ||
		rec.Header().Get("Content-Encoding") != "" || rec.Header().Get("Cache-Control") != "public, max-age=86400" {
		t.Errorf("stored tile: %d %q %v", rec.Code, rec.Body, rec.Header())
	}
	for path, want := range map[string]int{
		"/tiles/slope/14/8419/5752.png":  http.StatusNoContent,
		"/tiles/slope/14/16384/0.png":    http.StatusBadRequest,
		"/tiles/aspect/14/8418/5752.png": http.StatusNotFound, // archive not installed
		"/tiles/other/14/1/1.png":        http.StatusNotFound,
	} {
		if rec := call(path); rec.Code != want {
			t.Errorf("%s: %d, want %d", path, rec.Code, want)
		}
	}
	var tj TileJSON
	if err := json.Unmarshal(call("/tiles/slope/tile.json").Body.Bytes(), &tj); err != nil || len(tj.Tiles) != 1 ||
		tj.Tiles[0] != "/tiles/slope/{z}/{x}/{y}.png" || tj.Attribution != "IGN RGE ALTI" {
		t.Errorf("tile.json: %v %+v", err, tj)
	}
}
