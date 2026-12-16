package server

import (
	"os"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
	"github.com/paulmach/orb/planar"
)

func TestGaliciaProducerPicks(t *testing.T) {
	raw, err := os.ReadFile("../../web/public/data/galicia-boundary.geojson")
	if err != nil {
		t.Fatal(err)
	}
	boundaries, err := geojson.UnmarshalFeatureCollection(raw)
	if err != nil {
		t.Fatal(err)
	}
	areas := map[string]orb.MultiPolygon{}
	for _, f := range boundaries.Features {
		name := f.Properties["name"].(string)
		switch g := f.Geometry.(type) {
		case orb.Polygon:
			areas[name] = orb.MultiPolygon{g}
		case orb.MultiPolygon:
			areas[name] = g
		}
	}
	var all, picks []Producer
	if _, err := readContent("../../content/producers.json", &all); err != nil {
		t.Fatal(err)
	}
	points := map[orb.Point]bool{}
	for _, p := range all {
		if p.Region != "galicia" {
			continue
		}
		if p.Kind != "winery" || p.Village == "" || p.LonLat == nil || p.Address != "" || len(p.Wines) != 0 ||
			p.ExpertPick == nil || p.ExpertPick.Title != "Simone's picks" || p.ExpertPick.URL != "https://b2w.wine" ||
			p.CoordEvidence != p.ExpertPick.URL || p.SourceType != "secondary" {
			t.Fatalf("unexpected winery details for %s", p.ID)
		}
		point := orb.Point(*p.LonLat)
		if points[point] || !planar.MultiPolygonContains(areas[p.LocationArea], point) {
			t.Fatalf("%s: duplicate point or outside %s", p.ID, p.LocationArea)
		}
		points[point] = true
		picks = append(picks, p)
	}
	if len(picks) != 57 {
		t.Fatalf("got %d Galicia producers, want 57", len(picks))
	}
	if _, err := (&Server{}).buildWines(picks); err != nil {
		t.Fatal(err)
	}
	picks[0].ExpertPick.Credit = ""
	if _, err := (&Server{}).buildWines(picks); err == nil {
		t.Fatal("accepted an uncredited selection")
	}
}
