package server

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
)

func TestChiantiRegisteredVineyardBoundary(t *testing.T) {
	for _, tc := range []struct {
		name   string
		change func(geojson.Properties)
		valid  bool
	}{
		{"source-backed approximate boundary", func(geojson.Properties) {}, true},
		{"no reference geography", func(p geojson.Properties) { delete(p, "reference_sources") }, false},
		{"no source date", func(p geojson.Properties) { delete(p, "source_snapshot") }, false},
		{"pretends exact", func(p geojson.Properties) { p["approx"] = false }, false},
		{"no uncertainty", func(p geojson.Properties) { p["uncertainty_m"] = 0 }, false},
		{"not a legal boundary", func(p geojson.Properties) { p["meaning"] = "legal_boundary" }, false},
		{"Etna not enabled", func(p geojson.Properties) { p["region"] = "etna" }, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			f := geojson.NewFeature(orb.Polygon{{{11.33, 43.50}, {11.34, 43.50}, {11.34, 43.51}, {11.33, 43.50}}})
			f.Properties = geojson.Properties{"id": "registered-test-vineyard", "name": "Test Vineyard", "region": "chianti-classico", "source": "official", "source_url": "https://istine.it/", "location_method": "map-registration", "approx": true, "uncertainty_m": 50, "meaning": "georeferenced_vineyard_reference", "source_snapshot": "2020", "reference_sources": []string{"https://www.regione.toscana.it/"}}
			tc.change(f.Properties)
			fc := geojson.NewFeatureCollection()
			fc.Append(f)
			raw, _ := json.Marshal(fc)
			if err := os.WriteFile(filepath.Join(dir, "us-vineyard-geography.geojson"), raw, 0644); err != nil {
				t.Fatal(err)
			}
			rows := []NamedVineyard{{ID: "named-test-vineyard", Name: "Test Vineyard", Region: "chianti-classico", Source: "official", SourceURL: "https://istine.it/", Accessed: "2026-10-22", GeometryIDs: []string{"registered-test-vineyard"}}}
			raw, _ = json.Marshal(rows)
			if err := os.WriteFile(filepath.Join(dir, "us-vineyards.json"), raw, 0644); err != nil {
				t.Fatal(err)
			}
			s := &Server{}
			err := s.loadNamedVineyards(dir)
			if !tc.valid {
				if err == nil {
					t.Fatal("invalid reference boundary accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			v := s.vineyards.named["named-test-vineyard"]
			if v.LocationKind != "boundary" || v.LocationMethod != "map-registration" || v.UncertaintyM != 50 || v.BBox == nil {
				t.Fatalf("lost boundary provenance: %+v", v)
			}
			if len(s.vineyards.features) != 2 {
				t.Fatal("expected source boundary and one canonical label")
			}
		})
	}
}

func TestChiantiRegisterPlots(t *testing.T) {
	keep := func(*geojson.Feature) {}
	set := func(k string, v interface{}) func(*geojson.Feature) {
		return func(f *geojson.Feature) { f.Properties[k] = v }
	}
	shape := func(g orb.Geometry) func(*geojson.Feature) {
		return func(f *geojson.Feature) { f.Geometry = g }
	}
	for _, tc := range []struct {
		name   string
		change func(*geojson.Feature)
		valid  bool
	}{
		{"register plots", keep, true},
		{"single polygon", shape(orb.Polygon{{{11.33, 43.50}, {11.34, 43.50}, {11.34, 43.51}, {11.33, 43.50}}}), true},
		{"secondary source", set("source", "secondary"), false},
		{"other dataset", set("source_url", "https://dati.toscana.it/dataset/other"), false},
		{"lookalike host", set("source_url", "https://dati.toscana.it.example.com/dataset/vigneti-regione-toscana"), false},
		{"producer map", set("source_url", "https://www.fontodi.com/"), false},
		{"other license", set("license", "unspecified"), false},
		{"Etna", set("region", "etna"), false},
		{"Napa", set("region", "napa"), false},
		{"marked approximate", set("approx", true), false},
		{"approx not stated", func(f *geojson.Feature) { delete(f.Properties, "approx") }, false},
		{"with an uncertainty", set("uncertainty_m", 20), false},
		{"relabelled as map registration", set("location_method", "map-registration"), false},
		{"without a method", set("location_method", ""), false},
		{"claims ownership", set("meaning", "ownership_boundary"), false},
		{"no registered name", set("register_name", ""), false},
		{"no snapshot", func(f *geojson.Feature) { delete(f.Properties, "source_snapshot") }, false},
		{"no rows", set("register_objectids", []int{}), false},
		{"repeated row", set("register_objectids", []int{7, 7}), false},
		{"non-numeric row", set("register_objectids", []string{"7"}), false},
		{"point", shape(orb.Point{11.33, 43.50}), false},
		{"no polygons", shape(orb.MultiPolygon{}), false},
		{"open ring", shape(orb.Polygon{{{11.33, 43.50}, {11.34, 43.50}, {11.34, 43.51}, {11.33, 43.51}}}), false},
		{"zero area", shape(orb.Polygon{{{11.33, 43.50}, {11.34, 43.50}, {11.35, 43.50}, {11.33, 43.50}}}), false},
		{"outside Chianti", shape(orb.Polygon{{{12.33, 43.50}, {12.34, 43.50}, {12.34, 43.51}, {12.33, 43.50}}}), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			f := geojson.NewFeature(orb.MultiPolygon{
				{{{11.33, 43.50}, {11.34, 43.50}, {11.34, 43.51}, {11.33, 43.50}}},
				{{{11.35, 43.50}, {11.36, 43.50}, {11.36, 43.51}, {11.35, 43.50}}},
			})
			f.Properties = geojson.Properties{"id": "register-test-vineyard", "name": "Test Vineyard", "region": "chianti-classico", "source": "official", "source_url": arteaVigneti, "license": "CC BY", "location_method": "official-register", "approx": false, "meaning": "registered_plots_of_same_name", "register_name": "Test Vineyard (T)", "register_objectids": []int{7, 8}, "source_snapshot": "Vigneti2025"}
			tc.change(f)
			fc := geojson.NewFeatureCollection()
			fc.Append(f)
			region, _ := f.Properties["region"].(string)
			rows := []NamedVineyard{{ID: "named-test-vineyard", Name: "Test Vineyard", Region: region, Source: "official", SourceURL: "https://www.fontodi.com/", Accessed: "2026-12-25", GeometryIDs: []string{"register-test-vineyard"}}}
			for name, value := range map[string]interface{}{"us-vineyard-geography.geojson": fc, "us-vineyards.json": rows} {
				raw, err := json.Marshal(value)
				if err != nil {
					t.Fatal(err)
				}
				if err := os.WriteFile(filepath.Join(dir, name), raw, 0644); err != nil {
					t.Fatal(err)
				}
			}
			s := &Server{}
			err := s.loadNamedVineyards(dir)
			if !tc.valid {
				if err == nil {
					t.Fatal("invalid register plots accepted")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			v := s.vineyards.named["named-test-vineyard"]
			if v.LocationKind != "boundary" || v.LocationMethod != "official-register" || v.UncertaintyM != 0 || v.BBox == nil {
				t.Fatalf("lost register provenance: %+v", v)
			}
			if len(s.vineyards.features) != 2 {
				t.Fatal("expected the plots and one canonical label")
			}
		})
	}
}

func TestChiantiCollectedLocations(t *testing.T) {
	dir := t.TempDir()
	var catalog []NamedVineyard
	if _, err := readContent("../../content/us-vineyards.json", &catalog); err != nil {
		t.Fatal(err)
	}
	selected := []NamedVineyard{}
	for _, v := range catalog {
		if v.Region == "chianti-classico" {
			selected = append(selected, v)
		}
	}
	var source geojson.FeatureCollection
	if _, err := readContent("../../content/us-vineyard-geography.geojson", &source); err != nil {
		t.Fatal(err)
	}
	geography := geojson.NewFeatureCollection()
	for _, f := range source.Features {
		if f.Properties["region"] == "chianti-classico" {
			geography.Append(f)
		}
	}
	for name, value := range map[string]interface{}{"us-vineyards.json": selected, "us-vineyard-geography.geojson": geography} {
		raw, err := json.Marshal(value)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, name), raw, 0644); err != nil {
			t.Fatal(err)
		}
	}
	s := &Server{}
	if err := s.loadNamedVineyards(dir); err != nil {
		t.Fatal(err)
	}
	boundaries, points, registered := 0, 0, 0
	for _, v := range s.vineyards.named {
		if !strings.HasPrefix(v.ID, "named-it-") || v.Region != "chianti-classico" {
			continue
		}
		if v.LocationMethod == officialRegister {
			if v.BBox == nil || v.LocationKind != "boundary" || v.UncertaintyM != 0 {
				t.Fatalf("register plots served as approximate: %s", v.ID)
			}
			registered++
			continue
		}
		if v.LocationMethod != "map-registration" {
			continue
		}
		if v.BBox == nil || v.UncertaintyM <= 0 {
			t.Fatalf("missing location provenance: %s", v.ID)
		}
		switch v.LocationKind {
		case "boundary":
			boundaries++
		case "point":
			points++
		default:
			t.Fatalf("unexpected geometry kind: %s", v.ID)
		}
	}
	if boundaries != 18 || points != 4 || registered != 7 {
		t.Fatalf("got %d boundaries, %d points and %d register plots", boundaries, points, registered)
	}
}
