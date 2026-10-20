package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestUSProducerLocationsAndPublicProvenance(t *testing.T) {
	h := openContent(t).Handler()
	var p ProducerView
	if err := json.Unmarshal(body(t, get(t, h, "/api/producer/cristom", true)), &p); err != nil {
		t.Fatal(err)
	}
	if p.LonLat == nil || *p.LonLat != [2]float64{-123.120539, 45.034775} || p.CoordSrc != "wikidata" || p.CoordEvidence != "https://www.wikidata.org/wiki/Q5186492" {
		t.Fatalf("Cristom must identify the producer location and its CC0 source: %+v", p.Producer)
	}
	var rows []ProducerBrief
	if err := json.Unmarshal(body(t, get(t, h, "/api/producers", true)), &rows); err != nil {
		t.Fatal(err)
	}
	var cc0, osm bool
	for _, r := range rows {
		if r.ID == "cristom" {
			cc0 = r.LonLat != nil && r.CoordEvidence == p.CoordEvidence
		}
		if r.ID == "elk-cove-vineyards" {
			osm = r.LonLat != nil && r.CoordSrc == "osm" && strings.HasPrefix(r.CoordEvidence, "https://www.openstreetmap.org/")
		}
	}
	if !cc0 || !osm {
		t.Fatal("public location database must retain coordinate provenance, including ODbL sources")
	}
	var conflict ProducerView
	if err := json.Unmarshal(body(t, get(t, h, "/api/producer/us-alpha-omega", true)), &conflict); err != nil {
		t.Fatal(err)
	}
	if conflict.LonLat == nil || *conflict.LonLat == [2]float64{-122.4094, 38.4585} || conflict.CoordSrc != "napa-county" {
		t.Fatal("use the current county winery registration, not the conflicting website point")
	}
}
