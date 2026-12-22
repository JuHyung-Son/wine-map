package server

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"winemap/internal/tiles"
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
	s.terrainArchives = map[string]terrainArchive{"ava-terrain-napa": {Reader: &tiles.Reader{}}}
	if err := s.loadAVA(dir); err != nil {
		t.Fatal(err)
	}
	if s.ava.Entries[0].Terrain.Min != -2 {
		t.Fatal("lost negative elevation")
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

// The committed national file, on its own and beneath the pipeline's TTB outlines.
func TestNationalAVAs(t *testing.T) {
	alone := &Server{}
	if err := alone.loadNationalAVAs(t.TempDir()); err != nil || alone.ava != nil {
		t.Fatalf("optional: %v", err)
	}
	if err := alone.loadNationalAVAs("../../content"); err != nil {
		t.Fatal(err)
	}
	if n := len(alone.ava.Entries); n != 276 {
		t.Fatalf("%d AVAs", n)
	}
	s := &Server{}
	if err := s.loadAVA(avaFixture(t, "Established")); err != nil {
		t.Fatal(err)
	}
	if err := s.loadNationalAVAs("../../content"); err != nil {
		t.Fatal(err)
	}
	byName, names := map[string]AVA{}, map[string]bool{}
	count := map[string]int{}
	for _, e := range s.ava.Entries {
		if names[e.Name] {
			t.Errorf("duplicate %s", e.Name)
		}
		names[e.Name], byName[e.Name] = true, e
		count[e.Region]++
	}
	if len(s.ava.Entries) != 276 || len(s.ava.shapes.Features) != 276 {
		t.Fatalf("merged %d entries, %d outlines", len(s.ava.Entries), len(s.ava.shapes.Features))
	}
	if napa := byName["Napa Valley"]; napa.Source != "ttb" || napa.BBox != [4]float64{-122.5, 38.2, -122.3, 38.5} || !napa.Broad {
		t.Fatalf("the TTB outline must win: %+v", napa)
	}
	for region, n := range map[string]int{"paso-robles": 12, "santa-barbara": 7, "walla-walla": 2, "finger-lakes": 3} {
		if count[region] != n {
			t.Errorf("%s: %d AVAs, want %d", region, count[region], n)
		}
	}
	for _, name := range []string{"North Coast", "Central Coast", "Paso Robles", "Columbia Valley", "Finger Lakes"} {
		if !byName[name].Broad {
			t.Errorf("%s contains other AVAs", name)
		}
	}
	// 27 CFR 9.292(d) keeps Comptche out of the North Coast around it.
	if c := byName["Comptche"]; c.CFR != "9.292" || len(c.Within) != 0 {
		t.Errorf("Comptche: %+v", c)
	}
	for _, e := range s.ava.Entries {
		if e.Source != "uc-davis" {
			continue
		}
		for _, parent := range e.Within {
			if !names[parent] {
				t.Errorf("%s: unknown parent %q", e.Name, parent)
			}
		}
	}
	if got := s.searchAVA("finger lakes", ""); len(got) == 0 || got[0].Region != "finger-lakes" {
		t.Errorf("search: %+v", got)
	}
}
