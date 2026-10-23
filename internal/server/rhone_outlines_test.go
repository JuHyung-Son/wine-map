package server

import (
	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
	"testing"
	"winemap/internal/aoc"
)

func TestRhoneDisplayOutlineContract(t *testing.T) {
	box := [4]float64{4, 44, 5, 45}
	feature := geojson.NewFeature(orb.LineString{{4, 44}, {4, 45}, {5, 45}, {4, 44}})
	feature.Properties = geojson.Properties{"id": "rh-one", "approx": true, "meaning": "display-summary", "source_url": "https://www.data.gouv.fr/"}
	fc := geojson.NewFeatureCollection()
	fc.Append(feature)
	index := aoc.RhoneIndex{Entries: []aoc.RhoneEntry{{ID: "rh-one", BBox: &box}, {ID: "missing-source"}}, Outlines: fc}
	if err := validateRhoneOutlines(&index); err != nil {
		t.Fatal(err)
	}
	delete(feature.Properties, "approx")
	if validateRhoneOutlines(&index) == nil {
		t.Fatal("unmarked approximation accepted")
	}
	feature.Properties["approx"] = true
	fc.Features = nil
	if validateRhoneOutlines(&index) == nil {
		t.Fatal("missing available boundary accepted")
	}
}
