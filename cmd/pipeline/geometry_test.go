package main

import (
	"strings"
	"testing"
	"winemap/internal/geo"
	"winemap/internal/shp"
)

func TestGroupBurgundyRejectsAmbiguousLadoixGeometry(t *testing.T) {
	attrs := []map[string]string{
		{"app": "Ladoix", "denom": "Ladoix", "insee2011": "21368", "nomcom": "MAGNY-LES-VILLERS"},
		{"app": "Ladoix", "denom": "Ladoix", "insee2011": "21606", "nomcom": "LADOIX-SERRIGNY"},
		{"app": "Ladoix", "denom": "Ladoix ou Ladoix Côte de Beaune", "insee": "21606", "nomcom": "LADOIX-SERRIGNY"},
	}
	a := sq(0, 0, 100, 100)
	b := sq(100, 0, 200, 100)
	entries, geom, _, err := groupBurgundy(attrs, [][]shp.Ring{{a}, {b}, {b}})
	if err != nil || len(entries) != 1 || len(entries[0].Communes) != 2 || geo.Area(geom[0].rings) != 20000 {
		t.Fatalf("two communes and an identical alias must group without duplication: %v, %v", entries, err)
	}
	if _, _, _, err := groupBurgundy(attrs, [][]shp.Ring{{a}, {b}, {sq(100, 0, 180, 100)}}); err == nil || !strings.Contains(err.Error(), "ladoix in 21606") {
		t.Fatalf("expected Ladoix ambiguity error, got %v", err)
	}
}

func TestAddGeometryDeduplicatesLabellingVariants(t *testing.T) {
	var g entryGeom
	addGeometry(&g, []shp.Ring{sq(0, 0, 100, 100)})
	addGeometry(&g, []shp.Ring{sq(0, 0, 100, 100)})
	if len(g.records) != 1 || geo.Area(g.rings) != 10000 {
		t.Fatalf("duplicate geometry retained: %+v", g)
	}
	if xs := geo.Spans(g.rings, 50, nil); len(xs) != 2 || xs[1]-xs[0] != 100 {
		t.Fatalf("sampling cancelled: %v", xs)
	}
	addGeometry(&g, []shp.Ring{sq(100, 0, 200, 100)})
	if len(g.records) != 2 || geo.Area(g.rings) != 20000 {
		t.Fatal("different geometry lost")
	}
}

func TestVillageAliasGeometryBuild(t *testing.T) {
	idx := loadIndex(t)
	want := map[string]float64{"auxey-duresses": 172.9, "chorey-les-beaune": 152.67, "ladoix": 134.36, "maranges": 233.67, "saint-aubin": 239, "santenay": 407.02, "savigny-les-beaune": 381.41}
	for _, e := range idx.Entries {
		if area, ok := want[e.ID]; ok {
			if e.AreaHa < area*.99 || e.AreaHa > area*1.01 || e.Samples == 0 || e.ElevMax == 0 {
				t.Errorf("%s: area=%v samples=%v", e.ID, e.AreaHa, e.Samples)
			}
			delete(want, e.ID)
		}
	}
	if len(want) > 0 {
		t.Fatalf("missing village entries: %v", want)
	}
}
