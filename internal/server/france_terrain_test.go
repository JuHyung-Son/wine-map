package server

import (
	"encoding/json"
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

func TestUnifiedFranceTerrain(t *testing.T) {
	testTerrainArchive(t, "france-terrain-unified", tiles.TerrainSize, "IGN RGE ALTI · Mapzen Terrain Tiles")
}

func TestAustraliaTerrain(t *testing.T) {
	testTerrainArchive(t, "great-southern-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "barossa-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "adelaide-hills-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "hunter-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "mclaren-vale-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "margaret-river-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "yarra-valley-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "tasmania-terrain", 256, "Mapzen Terrain Tiles")
}

func testTerrainArchive(t *testing.T, name string, tileSize int, attribution string) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "climats.json"), []byte("{}"), 0o600); err != nil {
		t.Fatal(err)
	}
	png, err := tiles.EncodeTerrarium(make([]float32, tiles.TerrainSize*tiles.TerrainSize))
	if err != nil {
		t.Fatal(err)
	}
	writeArchive := func(name string, kind pmtiles.TileType, data []byte) {
		t.Helper()
		w, err := tiles.NewWriter(dir, kind, pmtiles.NoCompression)
		if err != nil {
			t.Fatal(err)
		}
		if err := w.Add(tiles.Tile{Z: 11, X: 1066, Y: 707}, data); err != nil {
			t.Fatal(err)
		}
		if err := w.Finish(filepath.Join(dir, name+".pmtiles")); err != nil {
			t.Fatal(err)
		}
	}
	writeArchive("climats", pmtiles.Mvt, []byte{0})
	writeArchive("terrain", pmtiles.Png, png)
	base := "/tiles/" + name + "/"
	s, err := Open(dir, "")
	if err != nil {
		t.Fatal(err)
	}
	rec := get(t, s.Handler(), base+"11/1066/707.png", false)
	s.Close()
	if rec.Code != http.StatusNotFound {
		t.Fatalf("missing archive: %d", rec.Code)
	}

	tile, err := tiles.EncodeTerrariumFast(make([]float32, tileSize*tileSize), tileSize)
	if err != nil {
		t.Fatal(err)
	}
	writeArchive(name, pmtiles.Png, tile)
	s, err = Open(dir, "")
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	h := s.Handler()
	rec = get(t, h, base+"tile.json", false)
	var meta TileJSON
	if err := json.Unmarshal(rec.Body.Bytes(), &meta); err != nil {
		t.Fatal(err)
	}
	if len(meta.Tiles) != 1 || meta.Tiles[0] != base+"{z}/{x}/{y}.png" || meta.Encoding != "terrarium" || meta.TileSize != tileSize || meta.Attribution != attribution {
		t.Errorf("unexpected TileJSON: %+v", meta)
	}
	for _, path := range []string{"11/1066/707.png", "13/4265/2831.png"} {
		rec := get(t, h, base+path, false)
		if rec.Code != http.StatusOK || rec.Header().Get("Content-Type") != "image/png" {
			t.Fatalf("%s: %d %s", path, rec.Code, rec.Header().Get("Content-Type"))
		}
		if _, size, err := tiles.DecodeTerrarium(rec.Body.Bytes()); err != nil || size != tileSize {
			t.Fatalf("%s: size=%d err=%v", path, size, err)
		}
	}
	if rec := get(t, h, base+"11/0/0.png", false); rec.Code != http.StatusNoContent {
		t.Errorf("missing tile: %d", rec.Code)
	}
}

func TestRegionalTerrainArchives(t *testing.T) {
	testTerrainArchive(t, "ava-terrain-napa", 512, "USGS 3DEP")
	testTerrainArchive(t, "ava-terrain-sonoma", 512, "USGS 3DEP")
	testTerrainArchive(t, "ava-terrain-willamette", 512, "USGS 3DEP")
	testTerrainArchive(t, "ribera-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "rioja-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "galicia-terrain", 256, "Mapzen Terrain Tiles")
	testTerrainArchive(t, "italy-terrain", 256, "INGV TINITALY 1.1 CC BY 4.0 · Mapzen Terrain Tiles")
	testTerrainArchive(t, "priorat-terrain", 512, "ICGC CC BY 4.0 · Mapzen Terrain Tiles")
}
