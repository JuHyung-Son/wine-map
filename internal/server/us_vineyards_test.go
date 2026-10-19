package server

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
)

func TestUSVineyards(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"provenance": map[string]string{"license": "ODbL-1.0"}}
	for _, id := range []string{"osm-way-1", "osm-way-2"} {
		f := geojson.NewFeature(orb.Polygon{{{-123, 45}, {-122.99, 45}, {-122.99, 45.01}, {-123, 45}}})
		f.Properties = geojson.Properties{"id": id, "name": "Same Vineyard", "region": "willamette", "source": "osm", "source_url": "https://www.openstreetmap.org/way/1", "center": []float64{-122.995, 45.002}}
		fc.Append(f)
	}
	raw, _ := json.Marshal(fc)
	path := filepath.Join(dir, "us-vineyards", "willamette.geojson")
	if err := os.WriteFile(path, raw, 0644); err != nil {
		t.Fatal(err)
	}
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	if len(s.vineyards.entries) != 2 {
		t.Fatal("lost polygons")
	}
	r := httptest.NewRequest("GET", "/api/us-vineyards/willamette", nil)
	r.SetPathValue("region", "willamette")
	w := httptest.NewRecorder()
	s.handleUSVineyards(w, r)
	// serveGz handles non-gzip clients.
	var got geojson.FeatureCollection
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Features) != 3 {
		t.Fatalf("expected two polygons and one name, got %d", len(got.Features))
	}
	if got.ExtraMembers["provenance"] == nil {
		t.Fatal("lost downloadable license provenance")
	}
	fc.Features[0].Properties["source_url"] = "https://example.com/unverified"
	raw, _ = json.Marshal(fc)
	os.WriteFile(path, raw, 0644)
	if err := s.loadUSVineyards(dir); err == nil {
		t.Fatal("unverified source accepted")
	}
}

func TestNamedVineyardSearchAndUnlocatedSites(t *testing.T) {
	dir := t.TempDir()
	catalog := []NamedVineyard{{ID: "named-cix", Name: "CIX", Region: "sonoma", Producer: "Aubert", Source: "official", SourceURL: "https://www.aubertwines.com/vineyards/", Accessed: "2026-10-19", Aliases: []string{"오베르"}}}
	write := func() {
		t.Helper()
		raw, _ := json.Marshal(catalog)
		if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
			t.Fatal(err)
		}
	}
	write()
	s := &Server{}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, q := range [][2]string{{"aubert", ""}, {"cix", ""}, {"", koFold("오베르")}} {
		hits := s.searchVineyards(q[0], q[1])
		if len(hits) != 1 || hits[0].BBox != nil || hits[0].Type != "vineyard" {
			t.Fatalf("unexpected named search: %+v", hits)
		}
	}
	if len(s.searchVineyards("unknown", "")) != 0 {
		t.Fatal("irrelevant search hit")
	}
	catalog[0].BBox = &[4]float64{-123, 38, -122, 39}
	write()
	if err := s.loadNamedVineyards(dir); err == nil {
		t.Fatal("invented location accepted")
	}
}

func TestNamedVineyardGeometryReferences(t *testing.T) {
	dir := t.TempDir()
	b := [4]float64{-123, 45, -122.99, 45.01}
	s := &Server{vineyards: &vineyardData{entries: map[string][]byte{}, named: map[string]NamedVineyard{
		"osm-way-1": {ID: "osm-way-1", Name: "Shea Vineyard", Region: "willamette", Source: "osm", SourceURL: "https://www.openstreetmap.org/way/1", BBox: &b},
	}}}
	catalog := []NamedVineyard{{ID: "named-shea", Name: "Shea Vineyard", Region: "willamette", Producer: "Penner-Ash", Source: "official", SourceURL: "https://www.pennerash.com/vineyards.html", Accessed: "2026-10-19", GeometryIDs: []string{"osm-way-1"}}}
	raw, _ := json.Marshal(catalog)
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	hits := s.searchVineyards("shea", "")
	if len(hits) != 1 || hits[0].ID != "named-shea" || hits[0].BBox == nil || *hits[0].BBox != b || len(hits[0].Vineyards) != 1 {
		t.Fatalf("duplicate or unlocated mapped name: %+v", hits)
	}
	if len(s.vineyards.named["named-shea"].GeometrySources) != 1 {
		t.Fatal("lost OSM attribution")
	}
	catalog[0].GeometryIDs = []string{"missing"}
	raw, _ = json.Marshal(catalog)
	os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644)
	if err := s.loadNamedVineyards(dir); err == nil {
		t.Fatal("unknown geometry accepted")
	}
}

func TestUSVineyardViewport(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	for i, region := range []string{"napa", "sonoma"} {
		x := -122.5 + float64(i)*.02
		fc := geojson.NewFeatureCollection()
		fc.ExtraMembers = geojson.Properties{"provenance": map[string]string{"license": "ODbL-1.0"}}
		f := geojson.NewFeature(orb.Polygon{{{x, 38.4}, {x + .01, 38.4}, {x + .01, 38.41}, {x, 38.4}}})
		f.Properties = geojson.Properties{"id": region + "-test", "region": region, "source": "osm", "source_url": "https://www.openstreetmap.org/way/1"}
		fc.Append(f)
		raw, _ := json.Marshal(fc)
		if err := os.WriteFile(filepath.Join(dir, "us-vineyards", region+".geojson"), raw, 0644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		bbox        string
		code, count int
	}{
		{"-122.51,38.39,-122.46,38.42", 200, 2},
		{"-122.501,38.399,-122.489,38.411", 200, 1},
		{"3,48,4,49", 200, 0},
		{"", 400, 0}, {"NaN,38,-122,39", 400, 0}, {"-122,38,-123,39", 400, 0}, {"-200,38,-122,39", 400, 0},
	} {
		t.Run(tc.bbox, func(t *testing.T) {
			request := httptest.NewRequest("GET", "/api/us-vineyards?bbox="+tc.bbox, nil)
			response := httptest.NewRecorder()
			s.handleUSVineyardViewport(response, request)
			if response.Code != tc.code {
				t.Fatalf("status %d", response.Code)
			}
			if tc.code != 200 {
				return
			}
			var fc geojson.FeatureCollection
			if err := json.Unmarshal(response.Body.Bytes(), &fc); err != nil {
				t.Fatal(err)
			}
			if len(fc.Features) != tc.count {
				t.Fatalf("got %d features, want %d", len(fc.Features), tc.count)
			}
			if fc.ExtraMembers["sources"] == nil {
				t.Fatal("missing source provenance")
			}
		})
	}
}
