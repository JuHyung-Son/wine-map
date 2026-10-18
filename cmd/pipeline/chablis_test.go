package main

import (
	"math"
	"testing"

	"winemap/internal/geo"
	"winemap/internal/shp"
)

func sq(x0, y0, x1, y1 float64) shp.Ring {
	return shp.Ring{{X: x0, Y: y0}, {X: x0, Y: y1}, {X: x1, Y: y1}, {X: x1, Y: y0}, {X: x0, Y: y0}}
}

// Clipping a lieu-dit to the premier cru area keeps only the overlap, as
// clockwise outer rectangles whose outline is one closed boundary.
func TestChablisClip(t *testing.T) {
	area := cellSet{}
	fillCells(area, []shp.Ring{sq(0, 0, 100, 100)}, nil) // the 1er area
	got := cellSet{}
	fillCells(got, []shp.Ring{sq(50, 50, 200, 200)}, func(i, j int) bool { return area[[2]int{i, j}] })
	if want := (50 / chablisCell) * (50 / chablisCell); float64(len(got)) != want {
		t.Fatalf("%d cells, want %v", len(got), want)
	}
	rings := cellRings(got)
	if a := geo.Area(rings); math.Abs(a-2500) > 1e-6 {
		t.Errorf("area %v", a)
	}
	for _, r := range rings {
		if geo.SignedArea(r) >= 0 {
			t.Fatalf("ring not clockwise: %v", r)
		}
	}
	if o := geo.Outline(rings); len(o) != 1 {
		t.Errorf("outline has %d parts", len(o))
	}
}
