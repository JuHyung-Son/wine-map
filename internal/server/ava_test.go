package server

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func avaFixture(t *testing.T, status string) string {
	t.Helper()
	dir := t.TempDir()
	raw := `{"type":"FeatureCollection","provenance":{"output_crs":"EPSG:4326","accessed":"2026-10-18"},"features":[{"type":"Feature","properties":{"id":"ava-9-23","name":"Napa Valley","region":"napa","cfr":"9.23","source_url":"https://www.ecfr.gov/current/title-27/section-9.23","Status":"` + status + `","Within":" North Coast, California ","Partially_Overlaps":"None"},"geometry":{"type":"Polygon","coordinates":[[[-122.5,38.2],[-122.3,38.2],[-122.3,38.5],[-122.5,38.5],[-122.5,38.2]]]}}]}`
	if err := os.WriteFile(filepath.Join(dir, "ava.geojson"), []byte(raw), 0600); err != nil {
		t.Fatal(err)
	}
	return dir
}
func TestAVA(t *testing.T) {
	s := &Server{}
	if err := s.loadAVA(t.TempDir()); err != nil || s.ava != nil {
		t.Fatalf("optional: %v", err)
	}
	if err := s.loadAVA(avaFixture(t, "Established")); err != nil {
		t.Fatal(err)
	}
	e := s.ava.Entries[0]
	if e.AreaHa <= 0 || len(e.Within) != 2 || len(e.Overlaps) != 0 {
		t.Fatalf("entry: %+v", e)
	}
	for _, q := range []string{"napa", "나파"} {
		nq, fq := normalize(q), ""
		if q == "나파" {
			nq, fq = "", koFold(q)
		}
		if got := s.searchAVA(nq, fq); len(got) != 1 || got[0].Type != "ava" || got[0].Region != "napa" {
			t.Fatalf("search %s: %+v", q, got)
		}
	}
	if got := s.searchAVA("unknown", "unknown"); len(got) != 0 {
		t.Fatal(got)
	}
	if err := (&Server{}).loadAVA(avaFixture(t, "Pending")); err == nil {
		t.Fatal("accepted pending AVA")
	}
}
func TestAVATerrain(t *testing.T) {
	dir := avaFixture(t, "Established")
	metadata := map[string]any{"entries": map[string]any{"ava-9-23": AVAElevation{Min: -2, Max: 300, Mean: 100, Samples: 12}}, "regions": map[string]any{"napa": AVATerrainRegion{Bounds: [4]float64{-123, 38, -122, 39}, Tiles: 1}}}
	raw, _ := json.Marshal(metadata)
	os.WriteFile(filepath.Join(dir, "ava-elevation.json"), raw, 0600)
	s := &Server{}
	if err := s.loadAVA(dir); err == nil {
		t.Fatal("accepted missing tiles")
	}
	tileDir := filepath.Join(dir, "ava-terrain", "napa", "5", "5")
	if err := os.MkdirAll(tileDir, 0700); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(filepath.Join(tileDir, "10.png"), []byte("tile"), 0600)
	if err := s.loadAVA(dir); err != nil {
		t.Fatal(err)
	}
	if s.ava.Entries[0].Terrain.Min != -2 {
		t.Fatal("lost negative elevation")
	}
	for _, tc := range []struct {
		region, z, x, y string
		status          int
	}{{"napa", "5", "5", "10.png", 200}, {"napa", "5", "-1", "10.png", 404}, {"napa", "14", "5", "10.png", 404}, {"other", "5", "5", "10.png", 404}, {"napa", "5", "5", "../x", 404}} {
		r := httptest.NewRequest("GET", "/tiles/ava-terrain/", nil)
		r.SetPathValue("region", tc.region)
		r.SetPathValue("z", tc.z)
		r.SetPathValue("x", tc.x)
		r.SetPathValue("y", tc.y)
		w := httptest.NewRecorder()
		s.handleAVATerrain(w, r)
		if w.Code != tc.status {
			t.Fatalf("%+v: %d", tc, w.Code)
		}
	}
}

func TestAVASonomaWithoutTerrain(t *testing.T) {
	dir := avaFixture(t, "Established")
	path := filepath.Join(dir, "ava.geojson")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	raw = []byte(strings.ReplaceAll(string(raw), `"region":"napa"`, `"region":"sonoma","regions":["sonoma","napa"]`))
	if err := os.WriteFile(path, raw, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "ava-elevation.json"), []byte(`{"entries":{},"regions":{}}`), 0600); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadAVA(dir); err != nil {
		t.Fatal(err)
	}
	e := s.ava.Entries[0]
	if e.Region != "sonoma" || len(e.Regions) != 2 || e.Terrain != nil {
		t.Fatalf("unexpected Sonoma entry: %+v", e)
	}
}

func TestAVAHierarchyUsesPublishedRelations(t *testing.T) {
	s := openReal(t)
	defer s.Close()
	if s.ava == nil {
		t.Skip("no AVA build")
	}
	var geometry struct {
		Features []struct {
			Properties struct {
				ID    string `json:"id"`
				Broad bool   `json:"broad"`
			} `json:"properties"`
		} `json:"features"`
	}
	if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/avas/geojson", false)), &geometry); err != nil {
		t.Fatal(err)
	}
	parents := map[string]bool{}
	for _, e := range s.ava.Entries {
		for _, name := range e.Within {
			parents[name] = true
		}
	}
	for i, e := range s.ava.Entries {
		if e.Broad != parents[e.Name] || geometry.Features[i].Properties.Broad != e.Broad {
			t.Fatalf("wrong AVA hierarchy: %s", e.Name)
		}
	}
}
