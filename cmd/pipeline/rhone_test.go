package main

import (
	"testing"
	"winemap/internal/aoc"
)

func TestRhoneBuild(t *testing.T) {
	var data aoc.RhoneIndex
	loadExtra(t, "rhone.json", &data)
	if len(data.Entries) != 54 {
		t.Fatalf("entries: %d", len(data.Entries))
	}
	drawn := 0
	for _, e := range data.Entries {
		if e.BBox == nil {
			if e.DenomID != "" || e.AreaHa != nil || e.Center != nil {
				t.Fatalf("invalid missing geometry: %+v", e)
			}
			continue
		}
		drawn++
		b := *e.BBox
		if b[0] < 3.8 || b[2] > 6.1 || b[1] < 43.3 || b[3] > 45.7 || b[0] >= b[2] || b[1] >= b[3] {
			t.Errorf("outside Rhône map bounds: %s %v", e.Name, b)
		}
		if e.AreaHa == nil || *e.AreaHa <= 0 || e.Center == nil || len(e.Communes) == 0 {
			t.Errorf("missing geometry stats: %s", e.Name)
		}
	}
	if drawn != 52 {
		t.Fatalf("drawn: %d", drawn)
	}
}

func TestRhoneEnrichment(t *testing.T) {
	var data aoc.RhoneIndex
	loadExtra(t, "rhone.json", &data)
	if len(data.LieuxDits) == 0 {
		t.Skip("run Rhône enrichment first")
	}
	parents := map[string]bool{}
	for _, e := range data.Entries {
		parents[e.ID] = true
		if e.BBox != nil && (e.Terrain == nil || e.Terrain.Samples == 0 || e.Terrain.ElevMax <= e.Terrain.ElevMin) {
			t.Errorf("missing terrain: %s", e.ID)
		}
	}
	ids := map[string]bool{}
	for _, e := range data.LieuxDits {
		if ids[e.ID] || !parents[e.Parent] || e.Category != "lieudit" || e.BBox == nil || e.Vineyard < .2 || e.Vineyard > 1 || e.SourceURL == "" {
			t.Errorf("invalid lieu-dit: %+v", e)
		}
		ids[e.ID] = true
	}
	if len(ids) < 1000 {
		t.Errorf("only %d Rhône lieux-dits", len(ids))
	}
	var geol struct{ Climats map[string][]GeolShare }
	loadExtra(t, "geology.json", &geol)
	for _, e := range data.Entries {
		if e.BBox != nil && len(geol.Climats[e.ID]) == 0 {
			t.Errorf("missing geology: %s", e.ID)
		}
	}
}
