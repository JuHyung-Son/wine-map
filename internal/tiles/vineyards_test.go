package tiles

import (
	"math"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/geojson"
	"github.com/protomaps/go-pmtiles/pmtiles"
)

func vineyardFeature(g orb.Geometry, props geojson.Properties) *geojson.Feature {
	f := geojson.NewFeature(g)
	f.Properties = props
	return f
}

func box(x, y, d float64) orb.Ring {
	return orb.Ring{{x, y}, {x + d, y}, {x + d, y + d}, {x, y + d}, {x, y}}
}

func TestWriteVineyards(t *testing.T) {
	reversed := box(-122.396, 38.404, .001)
	reversed.Reverse()
	features := []*geojson.Feature{
		// Second part wound the other way, first part with a hole wound like its exterior.
		vineyardFeature(orb.MultiPolygon{{box(-122.4, 38.4, .003), box(-122.399, 38.401, .001)}, {reversed}}, geojson.Properties{
			"id": "field", "name": "", "region": "napa", "source": "napa-county", "source_url": "https://example.com", "catalog_id": "named-x",
			"catalog_name": "밭 X", "producer": "P", "area_ha": 1.5, "location_kind": "boundary", "bbox": []interface{}{1.0}, "center": nil}),
		vineyardFeature(orb.Point{-122.3985, 38.4015}, geojson.Properties{"id": "field", "name": "Field", "region": "napa"}),
		vineyardFeature(orb.Point{-122.41, 38.41}, geojson.Properties{"id": "area", "name": "Area", "region": "sonoma", "location_kind": "point", "location_method": "area-estimate", "location_label": "AVA"}),
		vineyardFeature(orb.Polygon{box(-3.8, 41.6, .002)}, geojson.Properties{"id": "z13", "region": "ribera", "min_display_zoom": 13.0}),
		vineyardFeature(orb.Polygon{box(.8, 41.2, .002)}, geojson.Properties{"id": "z15", "region": "priorat", "min_display_zoom": 15.0}),
	}
	path := filepath.Join(t.TempDir(), "vineyards.pmtiles")
	n, err := WriteVineyards(path, features, map[string]interface{}{"attribution": "credits"})
	if err != nil {
		t.Fatal(err)
	}
	r, err := OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	h := r.Header
	if h.MinZoom != 9 || h.MaxZoom != 14 || h.TileType != pmtiles.Mvt || h.TileCompression != pmtiles.Gzip || h.MinLonE7 != -1224100000 {
		t.Fatalf("header %+v", h)
	}
	if meta, err := r.Metadata(); err != nil || meta["attribution"] != "credits" || meta["vector_layers"] == nil {
		t.Fatal(meta, err)
	}
	// feature id and kind -> first zoom, and the pieces at the last zoom
	first, last, count := map[string]uint8{}, map[string][]*geojson.Feature{}, 0
	r.Each(func(at Tile, _ uint32) {
		count++
		raw, err := r.Get(at.Z, at.X, at.Y)
		if err != nil {
			t.Fatal(err)
		}
		layers, err := mvt.UnmarshalGzipped(raw)
		if err != nil || len(layers) != 1 || layers[0].Name != VineyardLayer || layers[0].Extent != Extent {
			t.Fatal(at, layers, err)
		}
		for _, f := range layers[0].Features {
			key := f.Properties["id"].(string) + "/" + f.Geometry.GeoJSONType()
			if z, ok := first[key]; !ok || at.Z < z {
				first[key] = at.Z
			}
			if at.Z == 14 {
				f.Geometry = mvtToLonLat(at, f.Geometry)
				last[key] = append(last[key], f)
			}
		}
	})
	if count != n {
		t.Fatalf("wrote %d tiles, read %d", n, count)
	}
	for key, z := range map[string]uint8{"field/MultiPolygon": 12, "field/Point": 12, "area/Point": 9, "z13/Polygon": 13, "z15/Polygon": 14} {
		if first[key] != z || len(last[key]) == 0 {
			t.Errorf("%s first drawn at z%d, want z%d (%v)", key, first[key], z, first)
		}
	}
	for _, key := range []string{"field/Point", "area/Point"} {
		if len(last[key]) != 1 {
			t.Errorf("%s drawn %d times", key, len(last[key]))
		}
	}
	field := last["field/MultiPolygon"][0]
	for k, want := range map[string]interface{}{"catalog_id": "named-x", "catalog_name": "밭 X", "producer": "P", "area_ha": 1.5, "location_kind": "boundary", "source": "napa-county", "region": "napa"} {
		if field.Properties[k] != want {
			t.Errorf("%s = %v", k, field.Properties[k])
		}
	}
	for _, k := range []string{"source_url", "bbox", "center", "name"} {
		if v, ok := field.Properties[k]; ok {
			t.Errorf("unused property %s = %v", k, v)
		}
	}
	if p := last["area/Point"][0].Geometry.(orb.Point); math.Abs(p[0]+122.41) > 1e-5 || math.Abs(p[1]-38.41) > 1e-5 {
		t.Errorf("point moved to %v", p)
	}
	mp := field.Geometry.(orb.MultiPolygon)
	if len(mp) != 2 || len(mp[0]) != 2 {
		t.Fatalf("parts or hole lost: %v", mp)
	}
	// Exterior rings share one direction and holes have the other (lat is y-up, so signs flip).
	if ringArea(mp[0][0]) >= 0 || ringArea(mp[1][0]) >= 0 || ringArea(mp[0][1]) <= 0 {
		t.Error("ring winding would turn a field into a hole")
	}
	if got := -ringArea(mp[0][0]); math.Abs(got-9e-6) > 5e-8 {
		t.Errorf("field area %g", got)
	}
}

func mvtToLonLat(t Tile, g orb.Geometry) orb.Geometry {
	n := float64(uint32(1) << t.Z)
	at := func(p orb.Point) orb.Point {
		lon, lat := WorldToLonLat((float64(t.X)+p[0]/Extent)/n, (float64(t.Y)+p[1]/Extent)/n)
		return orb.Point{lon, lat}
	}
	switch g := g.(type) {
	case orb.Point:
		return at(g)
	case orb.Polygon:
		for _, r := range g {
			for i := range r {
				r[i] = at(r[i])
			}
		}
	case orb.MultiPolygon:
		for _, p := range g {
			mvtToLonLat(t, p)
		}
	}
	return g
}

// A point that rounds to the tile extent would be skipped by MapLibre in every tile.
func TestVineyardPointOnTileEdge(t *testing.T) {
	n := float64(uint32(1) << 14)
	lon, lat := WorldToLonLat((2620-1e-6)/n, (6300-1e-6)/n)
	path := filepath.Join(t.TempDir(), "v.pmtiles")
	if _, err := WriteVineyards(path, []*geojson.Feature{vineyardFeature(orb.Point{lon, lat}, geojson.Properties{"id": "edge"})}, nil); err != nil {
		t.Fatal(err)
	}
	r, err := OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	raw, _ := r.Get(14, 2619, 6299)
	layers, err := mvt.UnmarshalGzipped(raw)
	if err != nil || len(layers) != 1 || layers[0].Features[0].Geometry != (orb.Point{4095, 4095}) {
		t.Fatal(layers, err)
	}
	if next, _ := r.Get(14, 2620, 6300); next != nil {
		t.Fatal("point drawn twice")
	}
}

func TestWriteVineyardsRejectsBadInput(t *testing.T) {
	path := filepath.Join(t.TempDir(), "v.pmtiles")
	for name, in := range map[string][]*geojson.Feature{
		"empty": nil, "nil": {nil}, "line": {vineyardFeature(orb.LineString{{0, 0}, {1, 1}}, nil)},
	} {
		if _, err := WriteVineyards(path, in, nil); err == nil {
			t.Error(name, "accepted")
		}
	}
	if left, _ := filepath.Glob(filepath.Join(filepath.Dir(path), "*")); len(left) != 0 {
		t.Error("files left behind:", left)
	}
}
