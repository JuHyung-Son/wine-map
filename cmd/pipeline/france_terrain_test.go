package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"winemap/internal/geo"
)

func TestRegionTerrainBoxes(t *testing.T) {
	dir := t.TempDir()
	france := filepath.Join(dir, "france.json")
	champagne := filepath.Join(dir, "champagne.json")
	os.WriteFile(france, []byte(`{"regions":[{"id":"alsace","entries":[{"bbox":[7.1,47.8,7.2,47.9]},{"id":"no-boundary"}]},{"id":"normandie","entries":[{"bbox":[0,47,1,48]}]}]}`), 0o600)
	os.WriteFile(champagne, []byte(`{"communes":[{"id":"51029","bbox":[3.99,48.96,4.04,48.98]},{"id":"x"}]}`), 0o600)
	if b, err := regionTerrainBoxes("alsace", france, champagne); err != nil || len(b) != 1 || b[0][0] != 7.1 {
		t.Fatalf("alsace boxes %v %v", b, err)
	}
	if b, err := regionTerrainBoxes("champagne", france, champagne); err != nil || len(b) != 1 || b[0][0] != 3.99 {
		t.Fatalf("champagne boxes %v %v", b, err)
	}
	if err := buildFranceTerrain("normandie", dir, france, champagne, "", dir); err == nil || !strings.Contains(err.Error(), "unsupported") {
		t.Fatalf("regions without probes must be rejected: %v", err)
	}
	if err := buildFranceTerrain("alsace", dir, france, champagne, "", dir); err == nil || !strings.Contains(err.Error(), "no DEM") {
		t.Fatalf("missing DEM must fail: %v", err)
	}
}

func TestLandMaskSea(t *testing.T) {
	path := filepath.Join(t.TempDir(), "land.geojson")
	// a square island with a lagoon (hole) and a separate islet
	os.WriteFile(path, []byte(`{"features":[
		{"geometry":{"type":"Polygon","coordinates":[[[0,0],[1,0],[1,1],[0,1],[0,0]],[[0.4,0.4],[0.6,0.4],[0.6,0.6],[0.4,0.6],[0.4,0.4]]]}},
		{"geometry":{"type":"MultiPolygon","coordinates":[[[[1.5,1.5],[1.7,1.5],[1.7,1.7],[1.5,1.7],[1.5,1.5]]]]}}]}`), 0o600)
	m, err := loadLandMask(path, geo.Bounds{MinX: -0.5, MinY: -0.5, MaxX: 2, MaxY: 2}, 0.01)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		lon, lat float64
		sea      bool
	}{{0.2, 0.2, false}, {0.5, 0.5, true}, {1.2, 0.5, true}, {1.6, 1.6, false}, {-0.3, -0.3, true}, {5, 5, false}} {
		if got := m.Sea(c.lon, c.lat); got != c.sea {
			t.Errorf("Sea(%v,%v) = %v, want %v", c.lon, c.lat, got, c.sea)
		}
	}
}
