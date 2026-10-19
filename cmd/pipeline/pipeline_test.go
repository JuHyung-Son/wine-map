package main

import (
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"

	"winemap/internal/tiles"
)

// These tests check the real build output. Run the pipeline first:
//
//	go run ./cmd/pipeline dem && go run ./cmd/pipeline build
const buildDir = "../../.data/build"

func shoelace(r orb.Ring) float64 {
	s := 0.0
	for i := 0; i+1 < len(r); i++ {
		s += r[i][0]*r[i+1][1] - r[i+1][0]*r[i][1]
	}
	return s / 2
}

func loadIndex(t *testing.T) Index {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(buildDir, "climats.json"))
	if os.IsNotExist(err) {
		t.Skip("no build output; run the pipeline first")
	}
	if err != nil {
		t.Fatal(err)
	}
	var idx Index
	if err := json.Unmarshal(b, &idx); err != nil {
		t.Fatal(err)
	}
	return idx
}

func TestCounts(t *testing.T) {
	idx := loadIndex(t)
	grandApps, villageApps, premierNamed, premierAgg := 0, 0, 0, 0
	for _, e := range idx.Entries {
		switch {
		case e.GradeKey == "grand" && e.Kind == "app":
			grandApps++
		case e.GradeKey == "village" && e.Kind == "app":
			villageApps++
		case e.GradeKey == "premier" && e.Kind == "denom" && !e.Approx:
			premierNamed++
		case e.GradeKey == "premier" && e.Kind == "aggregate":
			premierAgg++
		}
		if e.Region == "" {
			t.Errorf("%s has no region", e.ID)
		}
	}
	// 32 Côte d'Or grands crus + Chablis Grand Cru; 44 village appellations;
	// 637 named premier cru climats in the 2026-10-12 INAO file (635 written
	// "premier cru" + 2 Mercurey climats written "Premier Cru").
	if grandApps != 33 {
		t.Errorf("grand cru appellations = %d, want 33", grandApps)
	}
	if villageApps != 44 {
		t.Errorf("village appellations = %d, want 44", villageApps)
	}
	if premierNamed != 637 {
		t.Errorf("named premier cru climats = %d, want 637", premierNamed)
	}
	// + Chablis premier cru climats reconstructed from content/
	approx := 0
	for _, e := range idx.Entries {
		if e.Approx {
			approx++
		}
	}
	if approx != 27 {
		t.Errorf("reconstructed Chablis premier cru climats = %d, want 27", approx)
	}
	t.Logf("entries %d, premier aggregates %d", len(idx.Entries), premierAgg)
}

func TestKnownClimats(t *testing.T) {
	idx := loadIndex(t)
	by := map[string]IndexEntry{}
	for _, e := range idx.Entries {
		by[e.ID] = e
	}
	cases := []struct {
		id         string
		area, tol  float64
		elevLo     float64
		elevHi     float64
		wantAspect []string
	}{
		// Published areas: Romanée-Conti 1.81 ha, Musigny 10.86 ha, Clos de
		// Vougeot 50.6 ha (INAO aire ≈ 51.1), Montrachet 8.0 ha.
		{"romanee-conti", 1.81, 0.05, 250, 300, []string{"동", "남동", "북동"}},
		{"musigny", 10.86, 0.3, 250, 320, []string{"동", "남동", "북동"}},
		{"clos-de-vougeot", 51.1, 1.0, 230, 280, []string{"동", "남동", "북동"}},
		{"montrachet", 8.0, 0.5, 230, 280, []string{"동", "남동", "남"}},
	}
	for _, c := range cases {
		e, ok := by[c.id]
		if !ok {
			t.Errorf("missing %s", c.id)
			continue
		}
		if math.Abs(e.AreaHa-c.area) > c.tol {
			t.Errorf("%s area %.2f ha, want %.2f±%.2f", c.id, e.AreaHa, c.area, c.tol)
		}
		if e.ElevMean < c.elevLo || e.ElevMean > c.elevHi {
			t.Errorf("%s mean elevation %.1f m outside %v-%v", c.id, e.ElevMean, c.elevLo, c.elevHi)
		}
		okA := false
		for _, a := range c.wantAspect {
			okA = okA || e.AspectLabel == a
		}
		if !okA {
			t.Errorf("%s aspect %q (%v°), want one of %v", c.id, e.AspectLabel, e.Aspect, c.wantAspect)
		}
		if e.GradeKey != "grand" {
			t.Errorf("%s grade %v", c.id, e.GradeKey)
		}
		t.Logf("%-16s %6.2f ha  elev %.0f-%.0f (mean %.0f)  slope %.1f°  %s %v°", c.id, e.AreaHa, e.ElevMin, e.ElevMax, e.ElevMean, e.SlopeMean, e.AspectLabel, e.Aspect)
	}
	if e := by["gevrey-chambertin-premier-cru-clos-saint-jacques"]; e.Climat != "Clos Saint-Jacques" || e.Village != "Gevrey-Chambertin" || e.Region != "cote-nuits" {
		t.Errorf("clos saint-jacques = %+v", e.Entry)
	}
	if e := by["clos-de-vougeot"]; len(e.Aliases) == 0 || e.Aliases[0] != "Clos Vougeot" {
		t.Errorf("clos de vougeot aliases = %v", e.Aliases)
	}
}

func TestVectorTiles(t *testing.T) {
	path := filepath.Join(buildDir, "climats.pmtiles")
	if _, err := os.Stat(path); err != nil {
		t.Skip("no climats.pmtiles")
	}
	r, err := tiles.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	perZoom := map[uint8]int{}
	r.Each(func(tl tiles.Tile, _ uint32) { perZoom[tl.Z]++ })
	t.Logf("tiles per zoom: %v", perZoom)
	// Romanée-Conti at z14 must contain its polygon, outline and label.
	var lon, lat float64
	for _, e := range loadIndex(t).Entries {
		if e.ID == "romanee-conti" {
			lon, lat = e.Center[0], e.Center[1]
		}
	}
	if math.Abs(lon-4.96) > 0.02 || math.Abs(lat-47.16) > 0.02 {
		t.Fatalf("romanee-conti centre %v,%v", lon, lat)
	}
	wx, wy := tiles.LonLatToWorld(lon, lat)
	x, y := uint32(wx*(1<<14)), uint32(wy*(1<<14))
	data, err := r.Get(14, x, y)
	if err != nil || data == nil {
		t.Fatalf("z14 tile %d/%d: %v (nil=%v)", x, y, err, data == nil)
	}
	layers, err := mvt.UnmarshalGzipped(data)
	if err != nil {
		t.Fatal(err)
	}
	found := map[string]bool{}
	for _, l := range layers {
		for _, f := range l.Features {
			if f.Properties["id"] == "romanee-conti" {
				found[l.Name] = true
			}
			if l.Name == "aoc" {
				var polys []orb.Polygon
				switch g := f.Geometry.(type) {
				case orb.Polygon:
					polys = []orb.Polygon{g}
				case orb.MultiPolygon:
					polys = g
				}
				for _, p := range polys {
					// MVT exterior rings are clockwise in tile space (positive shoelace).
					if a := shoelace(p[0]); a <= 0 {
						t.Errorf("%v exterior ring area %v", f.Properties["id"], a)
					}
				}
			}
		}
	}
	for _, l := range []string{"aoc", "outline", "label"} {
		if !found[l] {
			t.Errorf("romanee-conti missing from layer %s in z14 tile", l)
		}
	}
}

func TestTerrainTiles(t *testing.T) {
	path := filepath.Join(buildDir, "terrain.pmtiles")
	if _, err := os.Stat(path); err != nil {
		t.Skip("no terrain.pmtiles")
	}
	r, err := tiles.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	perZoom := map[uint8]int{}
	r.Each(func(tl tiles.Tile, _ uint32) { perZoom[tl.Z]++ })
	t.Logf("terrain tiles per zoom: %v", perZoom)
	if r.Header.MinZoom != 5 || r.Header.MaxZoom != 13 {
		t.Fatalf("zooms %d-%d", r.Header.MinZoom, r.Header.MaxZoom)
	}
	// Elevation under Romanée-Conti from the z13 and z11 tiles must agree
	// with the 5 m statistics (261-272 m).
	var lon, lat float64
	for _, e := range loadIndex(t).Entries {
		if e.ID == "romanee-conti" {
			lon, lat = e.Center[0], e.Center[1]
		}
	}
	for _, z := range []uint8{13, 11} {
		wx, wy := tiles.LonLatToWorld(lon, lat)
		n := float64(uint32(1) << z)
		x, y := uint32(wx*n), uint32(wy*n)
		data, err := r.Get(z, x, y)
		if err != nil || data == nil {
			t.Fatalf("z%d tile missing: %v", z, err)
		}
		v, w, err := tiles.DecodeTerrarium(data)
		if err != nil {
			t.Fatal(err)
		}
		px := int((wx*n - float64(x)) * float64(w))
		py := int((wy*n - float64(y)) * float64(w))
		h := v[py*w+px]
		t.Logf("z%d elevation at romanee-conti: %.1f m", z, h)
		if h < 250 || h > 285 {
			t.Errorf("z%d elevation %.1f m", z, h)
		}
	}
}
