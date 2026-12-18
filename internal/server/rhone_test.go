package server

import (
	"math"
	"testing"
	"winemap/internal/aoc"
	"winemap/internal/l93"
	"winemap/internal/tiles"
)

func TestRhoneSearchAndPlaces(t *testing.T) {
	s := &Server{}
	s.ext.rh = &aoc.RhoneIndex{Entries: aoc.RhoneCatalog()}
	s.ext.rhByID = map[string]*aoc.RhoneEntry{}
	for i := range s.ext.rh.Entries {
		e := &s.ext.rh.Entries[i]
		s.ext.rhByID[e.ID] = e
	}
	s.ext.rhByID["rh-ld-test"] = &aoc.RhoneEntry{ID: "rh-ld-test", Name: "Chemin de Visan", Official: "CHEMIN DE VISAN", Category: "lieudit"}
	if hits := s.Search("Visan", 10); len(hits) == 0 || hits[0].ID != "rh-cotesdurhonevillagesvisan" {
		t.Fatalf("appellation obscured by cadastral name: %+v", hits)
	}
	for _, q := range []string{"코트 로티", "Côte-Rôtie", "Duché d'Uzès", "Visan", "Laudun"} {
		hits := s.Search(q, 10)
		if len(hits) == 0 || hits[0].Type != "rh" || hits[0].Region != "rhone" {
			t.Fatalf("search %q: %+v", q, hits)
		}
		p, err := s.placeIn("rh:"+hits[0].ID, "rhone")
		if err != nil || p.Region != "rhone" {
			t.Fatalf("resolve %q: %+v %v", q, p, err)
		}
		if p.BBox != nil {
			t.Fatal("missing geometry fabricated")
		}
		if _, err := s.placeIn(p.Ref, "burgundy"); err == nil {
			t.Fatal("cross-region accepted")
		}
	}
	if _, err := s.resolvePlace("rh:unknown"); err == nil {
		t.Fatal("unknown accepted")
	}
}

func TestRhoneAPI(t *testing.T) {
	s := openReal(t)
	if s.ext.rh == nil {
		t.Skip("build Rhône first")
	}
	h := s.Handler()
	r := get(t, h, "/api/rhone", true)
	if r.Code != 200 {
		t.Fatalf("catalog status %d", r.Code)
	}
	for _, e := range s.ext.rh.Entries {
		p, err := s.resolvePlace("rh:" + e.ID)
		if err != nil || p.Name != e.Name || p.Region != "rhone" {
			t.Errorf("place %s: %+v %v", e.ID, p, err)
		}
	}
}

func TestRhoneTerrainAndContent(t *testing.T) {
	s := openContent(t)
	if s.ext.rh == nil || len(s.ext.rh.LieuxDits) == 0 {
		t.Skip("run Rhône enrichment first")
	}
	for _, e := range s.ext.rh.Entries {
		if e.Center == nil {
			continue
		}
		x, y := l93.FromLonLat(e.Center[0], e.Center[1])
		if _, ok := s.dem.Elevation(x, y); !ok {
			t.Errorf("no DEM at %s", e.Name)
		}
		r := get(t, s.Handler(), "/api/rhone/"+e.ID, false)
		if r.Code != 200 {
			t.Errorf("detail %s: %d", e.ID, r.Code)
		}
	}
	p, ok := s.ProfileLine(4.827, 45.077, 4.857, 45.077, 200)
	if !ok || len(p.Points) < 150 {
		t.Fatalf("Hermitage profile: %d points", len(p.Points))
	}
	found := false
	for _, seg := range p.Segments {
		if seg.Kind == "rh" {
			found = true
			if seg.Category == "" || seg.Grade != "" {
				t.Errorf("Rhône misclassified: %+v", seg)
			}
		}
	}
	if !found {
		t.Fatal("profile has no Rhône AOC segments")
	}
	ld := s.ext.rh.LieuxDits[0]
	if _, err := s.resolvePlace("rh:" + ld.ID); err != nil {
		t.Fatal(err)
	}
	if r := get(t, s.Handler(), "/api/rhone/missing", false); r.Code != 404 {
		t.Fatal("unknown Rhône detail must be 404")
	}
	for _, q := range []string{"Guigal", "기갈", "Terrasses", "모니에"} {
		if len(s.Search(q, 10)) == 0 {
			t.Errorf("wine/producer search empty: %s", q)
		}
	}
}

func TestRhoneTerrainTiles(t *testing.T) {
	s := openReal(t)
	if s.ext.rh == nil || len(s.ext.rh.LieuxDits) == 0 {
		t.Skip("run Rhône enrichment first")
	}
	for _, e := range s.ext.rh.Entries {
		if e.Center == nil {
			continue
		}
		lon, lat := e.Center[0], e.Center[1]
		gx, gy := l93.FromLonLat(lon, lat)
		expected, ok := s.dem.Elevation(gx, gy)
		if !ok {
			t.Fatalf("missing DEM at %s", e.Name)
		}
		wx, wy := tiles.LonLatToWorld(lon, lat)
		const n = 8192
		x, y := uint32(wx*n), uint32(wy*n)
		data, err := s.terrainArchives["terrain"].tile(13, x, y)
		if err != nil || len(data) == 0 {
			t.Errorf("missing terrain tile %s: %v", e.Name, err)
			continue
		}
		values, width, err := tiles.DecodeTerrarium(data)
		if err != nil {
			t.Fatal(err)
		}
		px, py := int((wx*n-float64(x))*float64(width)), int((wy*n-float64(y))*float64(width))
		elevation := float64(values[py*width+px])
		// Overview-only regional coverage can be sampled from a z11 parent.
		if math.Abs(elevation-expected) > 60 {
			t.Errorf("%s tile %.1f m, DEM %.1f m", e.Name, elevation, expected)
		}
	}
}
