package main

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestApplyChateauCoords(t *testing.T) {
	raw := func() []rawChateau {
		return []rawChateau{
			{Name: "Château A", Class: "c1", LonLat: []float64{1, 2}, CoordSrc: "ign-bdtopo"},
			{Name: "Château B", Class: "c1"},
			{Name: "Château A", Class: "c2"},
		}
	}
	fix := chateauCoord{Name: "Château A", Class: "c1", LonLat: []float64{-0.1, 44.9}, CoordSrc: "ban-housenumber", Address: "1 Rue X", Sources: []string{"https://example.org"}}

	got := raw()
	if err := applyChateauCoords(got, []chateauCoord{fix}); err != nil {
		t.Fatal(err)
	}
	if got[0].LonLat[0] != -0.1 || got[0].CoordSrc != "ban-housenumber" {
		t.Errorf("fix not applied: %+v", got[0])
	}
	if got[1].LonLat != nil || got[2].CoordSrc != "" {
		t.Errorf("other châteaux changed: %+v %+v", got[1], got[2])
	}

	for name, f := range map[string]chateauCoord{
		"unknown name":  {Name: "Château Z", Class: "c1", LonLat: fix.LonLat, CoordSrc: fix.CoordSrc, Address: fix.Address, Sources: fix.Sources},
		"wrong class":   {Name: "Château B", Class: "c2", LonLat: fix.LonLat, CoordSrc: fix.CoordSrc, Address: fix.Address, Sources: fix.Sources},
		"no address":    {Name: fix.Name, Class: fix.Class, LonLat: fix.LonLat, CoordSrc: fix.CoordSrc, Sources: fix.Sources},
		"no sources":    {Name: fix.Name, Class: fix.Class, LonLat: fix.LonLat, CoordSrc: fix.CoordSrc, Address: fix.Address},
		"half a lonlat": {Name: fix.Name, Class: fix.Class, LonLat: []float64{1}, CoordSrc: fix.CoordSrc, Address: fix.Address, Sources: fix.Sources},
		"no class":      {Name: fix.Name, LonLat: fix.LonLat, CoordSrc: fix.CoordSrc, Address: fix.Address, Sources: fix.Sources},
	} {
		if err := applyChateauCoords(raw(), []chateauCoord{f}); err == nil {
			t.Errorf("%s: want an error", name)
		}
	}
	if err := applyChateauCoords(raw(), []chateauCoord{fix, fix}); err == nil {
		t.Error("duplicate fix: want an error")
	}
}

// The committed file must stay complete and inside Gironde: a pin from a
// record without address or sources, or one far outside the vineyards, would
// reach the map unnoticed.
func TestBordeauxChateauCoordsFile(t *testing.T) {
	b, err := os.ReadFile("../../content/bordeaux-chateau-coords.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixes []chateauCoord
	if err := json.Unmarshal(b, &fixes); err != nil {
		t.Fatal(err)
	}
	if len(fixes) == 0 {
		t.Fatal("no fixes")
	}
	// An all-matching raw list proves every record passes the same checks as the build.
	raw := make([]rawChateau, len(fixes))
	for i, f := range fixes {
		raw[i] = rawChateau{Name: f.Name, Class: f.Class}
	}
	if err := applyChateauCoords(raw, fixes); err != nil {
		t.Fatal(err)
	}
	for _, f := range fixes {
		if f.LonLat[0] < -1.4 || f.LonLat[0] > 0.1 || f.LonLat[1] < 44.4 || f.LonLat[1] > 45.6 {
			t.Errorf("%s: %v is outside Gironde", f.Name, f.LonLat)
		}
		for _, s := range f.Sources {
			if !strings.HasPrefix(s, "https://") {
				t.Errorf("%s: source %q is not an https URL", f.Name, s)
			}
		}
	}
}
