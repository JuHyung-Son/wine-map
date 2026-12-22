package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"

	"winemap/internal/tiles"
)

func TestBuildVineyards(t *testing.T) {
	dir := t.TempDir()
	write := func(name, body string) {
		t.Helper()
		p := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	out := filepath.Join(dir, "vineyards.pmtiles")
	if err := buildVineyards(filepath.Join(dir, "data"), filepath.Join(dir, "content"), out); err == nil {
		t.Fatal("built without vineyard data")
	}
	write("data/us-vineyards/napa.geojson", `{"type":"FeatureCollection","features":[{"type":"Feature",
		"properties":{"id":"napa-field-1","name":"","region":"napa","source":"napa-county","source_url":"https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0"},
		"geometry":{"type":"Polygon","coordinates":[[[-122.4,38.4],[-122.397,38.4],[-122.397,38.403],[-122.4,38.403],[-122.4,38.4]]]}}]}`)
	write("content/us-vineyards.json", `[
		{"id":"named-field","name":"Reviewed Field","region":"napa","producer":"Grower","source":"official","source_url":"https://example.com/","accessed":"2026-10-20","geometry_ids":["napa-field-1"]},
		{"id":"named-area","name":"Candidate","region":"sonoma","producer":"Other","source":"official","source_url":"https://example.com/","accessed":"2026-10-20","geometry_ids":["area-1"]}]`)
	write("content/us-vineyard-geography.geojson", `{"type":"FeatureCollection","features":[{"type":"Feature",
		"properties":{"id":"area-1","name":"Candidate","region":"sonoma","source":"official","source_url":"https://example.com/","approx":true,"location_method":"area-estimate","uncertainty_m":5000,"location_label":"Russian River Valley"},
		"geometry":{"type":"Point","coordinates":[-122.9,38.5]}}]}`)
	if err := buildVineyards(filepath.Join(dir, "data"), filepath.Join(dir, "content"), out); err != nil {
		t.Fatal(err)
	}
	rd, err := tiles.OpenReader(out)
	if err != nil {
		t.Fatal(err)
	}
	defer rd.Close()
	at := func(z uint8, lon, lat float64) map[string]map[string]interface{} {
		x, y, _, _ := tiles.Range(z, lon, lat, lon, lat)
		raw, err := rd.Get(z, x, y)
		if err != nil {
			t.Fatal(err)
		}
		got := map[string]map[string]interface{}{}
		if raw == nil {
			return got
		}
		layers, err := mvt.UnmarshalGzipped(raw)
		if err != nil {
			t.Fatal(err)
		}
		for _, f := range layers[0].Features {
			kind := "polygon"
			if _, ok := f.Geometry.(orb.Point); ok {
				kind = "point"
			}
			got[kind] = f.Properties
		}
		return got
	}
	// The catalog names the anonymous field and adds its label point.
	field := at(14, -122.3985, 38.4015)
	for _, kind := range []string{"polygon", "point"} {
		p := field[kind]
		if p["id"] != "napa-field-1" || p["catalog_id"] != "named-field" || p["catalog_name"] != "Reviewed Field" || p["producer"] != "Grower" || p["region"] != "napa" {
			t.Errorf("%s: %v", kind, p)
		}
	}
	area := at(9, -122.9, 38.5)["point"]
	if area["catalog_id"] != "named-area" || area["location_kind"] != "point" || area["location_method"] != "area-estimate" || area["location_label"] != "Russian River Valley" {
		t.Errorf("area estimate: %v", area)
	}
}
