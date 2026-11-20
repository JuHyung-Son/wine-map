package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb/encoding/mvt"
	"winemap/internal/tiles"
)

// Checks of the `pipeline extras` output (skipped when it was not built).

func loadExtra(t *testing.T, name string, v interface{}) {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(buildDir, name))
	if os.IsNotExist(err) {
		t.Skipf("no %s; run `pipeline extras` first", name)
	}
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(b, v); err != nil {
		t.Fatal(err)
	}
}

func TestChablisLieuDitStableIDs(t *testing.T) {
	var f struct{ Entries []LieuDit }
	loadExtra(t, "lieuxdits.json", &f)
	want := map[string]string{
		"ld-89068-les-beugnons":  "chablis-premier-cru-beugnons",
		"ld-89068-les-chatains":  "chablis-premier-cru-chatains",
		"ld-89068-les-forets":    "chablis-premier-cru-forets",
		"ld-89068-les-roncieres": "chablis-premier-cru-roncieres",
	}
	for _, ld := range f.Entries {
		if climat, ok := want[ld.ID]; ok {
			if ld.Climat != climat {
				t.Errorf("%s: climat = %q, want %q", ld.ID, ld.Climat, climat)
			}
			delete(want, ld.ID)
		}
	}
	if len(want) > 0 {
		t.Fatalf("old cadastral IDs missing: %v", want)
	}
}

func TestLieuxDits(t *testing.T) {
	var f struct{ Entries []LieuDit }
	loadExtra(t, "lieuxdits.json", &f)
	if n := len(f.Entries); n < 2500 || n > 4000 {
		t.Errorf("%d lieux-dits", n)
	}
	type key struct{ commune, name string }
	by := map[key]LieuDit{}
	ids := map[string]bool{}
	for _, l := range f.Entries {
		by[key{l.Commune, l.Name}] = l
		if ids[l.ID] {
			t.Errorf("duplicate id %s", l.ID)
		}
		ids[l.ID] = true
		if l.Main == "" || len(l.Overlaps) == 0 || l.Vineyard < minVineyard || l.Samples == 0 {
			t.Errorf("%s incomplete: %+v", l.ID, l)
		}
	}
	cases := []struct {
		commune, name, grade, main, climat string
	}{
		// cadastre "LA ROMANEE CONTI" is the grand cru
		{"Vosne-Romanee", "Romanée-Conti", "grand", "romanee-conti", "romanee-conti"},
		{"Vosne-Romanee", "Les Chaumes", "premier", "vosne-romanee-premier-cru-les-chaumes", "vosne-romanee-premier-cru-les-chaumes"},
		// village-level lieu-dit: no climat of that name
		{"Vosne-Romanee", "Aux Réas", "village", "vosne-romanee", ""},
		{"Gevrey-Chambertin", "En Champs", "village", "gevrey-chambertin", ""},
		{"Chablis", "Les Clos", "grand", "chablis-grand-cru-les-clos", "chablis-grand-cru-les-clos"},
	}
	for _, c := range cases {
		l, ok := by[key{c.commune, c.name}]
		if !ok && c.name == "Aux Réas" {
			l, ok = by[key{c.commune, "Aux Reas"}] // cadastre spelling, no accent
		}
		if !ok {
			t.Errorf("missing %s %s", c.commune, c.name)
			continue
		}
		if l.Grade != c.grade || l.Main != c.main || l.Climat != c.climat {
			t.Errorf("%s %s: grade %s main %s climat %q", c.commune, c.name, l.Grade, l.Main, l.Climat)
		}
	}
}

func TestBordeaux(t *testing.T) {
	var f struct {
		Entries  []BxIndexEntry
		Chateaux []Chateau
	}
	loadExtra(t, "bordeaux.json", &f)
	if len(f.Entries) != 43 {
		t.Errorf("%d Gironde denominations, want 43", len(f.Entries))
	}
	perClass := map[string]int{}
	perAOC := map[[2]string]int{}
	located := 0
	for _, c := range f.Chateaux {
		perClass[c.Class]++
		if c.LonLat != nil {
			located++
			if c.AOC == "" {
				t.Errorf("%s located but outside every appellation", c.Name)
			}
		}
		perAOC[[2]string{c.Class, c.AOC}]++
	}
	// 1855: 61 Médoc (+ Haut-Brion in Pessac), 27 Sauternes-Barsac;
	// Saint-Émilion 2022: 85 + 4 that withdrew; Graves: 14 after merges.
	want := map[string]int{"medoc1855": 61, "sauternes1855": 27, "saintemilion2022": 89, "graves1959": 14}
	for k, v := range want {
		if perClass[k] != v {
			t.Errorf("%s: %d châteaux, want %d", k, perClass[k], v)
		}
	}
	// the 1855 Médoc classification by appellation
	for aocID, n := range map[string]int{"bx-margaux": 21, "bx-pauillac": 18, "bx-saint-julien": 11, "bx-saint-estephe": 5, "bx-haut-medoc": 5, "bx-pessac-leognan": 1} {
		if got := perAOC[[2]string{"medoc1855", aocID}]; got != n {
			t.Errorf("medoc1855 in %s: %d, want %d", aocID, got, n)
		}
	}
	if located < 160 {
		t.Errorf("only %d châteaux located", located)
	}
	for name, aocID := range map[string]string{
		"Château Lafite Rothschild": "bx-pauillac", "Château Margaux": "bx-margaux",
		"Château d'Yquem": "bx-sauternes", "Château Cheval Blanc": "bx-saint-emilion-grand-cru",
	} {
		ok := false
		for _, c := range f.Chateaux {
			ok = ok || (c.Name == name && c.AOC == aocID)
		}
		if !ok {
			t.Errorf("%s not in %s", name, aocID)
		}
	}
	t.Logf("%d of %d châteaux located", located, len(f.Chateaux))
}

func TestGeology(t *testing.T) {
	var f struct {
		Legend  []GeolUnit
		Climats map[string][]GeolShare
	}
	loadExtra(t, "geology.json", &f)
	lith := func(id string) string {
		g := f.Climats[id]
		if len(g) == 0 {
			return ""
		}
		return f.Legend[g[0].N].Lith
	}
	// Romanée-Conti: Bathonian limestone over Bajocian marls; Chablis grand
	// cru: Kimmeridgian marl-limestone.
	if l := lith("romanee-conti"); l != "limestone" {
		t.Errorf("romanee-conti %s", l)
	}
	if l := lith("chablis-grand-cru"); l != "marl-limestone" {
		t.Errorf("chablis grand cru %s", l)
	}
	for _, u := range f.Legend {
		if len(u.Color) != 7 || u.Ko == "" {
			t.Errorf("legend %+v", u)
		}
	}
	if len(f.Climats) < 700 {
		t.Errorf("geology for %d climats", len(f.Climats))
	}
}

func TestExtraTiles(t *testing.T) {
	for _, name := range []string{"lieuxdits", "hydro", "geology", "bordeaux", "rhone", "rhone-lieuxdits"} {
		path := filepath.Join(buildDir, name+".pmtiles")
		if _, err := os.Stat(path); err != nil {
			t.Logf("no %s.pmtiles", name)
			continue
		}
		r, err := tiles.OpenReader(path)
		if err != nil {
			t.Fatal(err)
		}
		maxPer := map[uint8]uint32{}
		r.Each(func(tl tiles.Tile, n uint32) {
			if n > maxPer[tl.Z] {
				maxPer[tl.Z] = n
			}
		})
		r.Close()
		t.Logf("%s largest tile per zoom (bytes): %v", name, maxPer)
		for z, n := range maxPer {
			// keep every tile well under a mobile-friendly size
			if n > 400<<10 {
				t.Errorf("%s z%d tile of %d KB", name, z, n>>10)
			}
		}
	}
}

func TestRhoneOverviewOutlines(t *testing.T) {
	path := filepath.Join(buildDir, "rhone.pmtiles")
	if _, err := os.Stat(path); err != nil {
		t.Skip("Rhône tiles not built")
	}
	r, err := tiles.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	x, y := tiles.LonLatToWorld(4.9, 44.2)
	for z := uint8(7); z <= 11; z++ {
		n := float64(uint32(1) << z)
		data, err := r.Get(z, uint32(x*n), uint32(y*n))
		if err != nil {
			t.Fatal(err)
		}
		layers, err := mvt.UnmarshalGzipped(data)
		if err != nil {
			t.Fatal(err)
		}
		found := false
		for _, layer := range layers {
			if layer.Name == "rh_line" && len(layer.Features) > 0 {
				found = true
			}
		}
		if !found {
			t.Errorf("Rhône overview has no boundaries at zoom %d", z)
		}
	}
}
