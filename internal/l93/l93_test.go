package l93

import (
	"math"
	"testing"
)

func TestOrigin(t *testing.T) {
	lo, la := ToLonLat(700000, 6600000)
	if math.Abs(lo-3) > 1e-9 || math.Abs(la-46.5) > 1e-9 {
		t.Fatalf("origin = %v,%v", lo, la)
	}
}

func TestRoundTrip(t *testing.T) {
	for _, p := range [][2]float64{{848532, 6680641}, {700000, 6600000}, {760000, 6870000}, {830000, 6580000}} {
		lo, la := ToLonLat(p[0], p[1])
		x, y := FromLonLat(lo, la)
		if math.Hypot(x-p[0], y-p[1]) > 1e-4 {
			t.Fatalf("round trip %v -> %v,%v -> %v,%v", p, lo, la, x, y)
		}
	}
}

func TestChambertinLocation(t *testing.T) {
	// The Chambertin bbox from the INAO file must land on the Côte de Nuits
	// (about 4.96E, 47.21N).
	lo, la := ToLonLat(848700, 6681200)
	if math.Abs(lo-4.96) > 0.02 || math.Abs(la-47.21) > 0.02 {
		t.Fatalf("chambertin at %v,%v", lo, la)
	}
}

func TestScale(t *testing.T) {
	// Scale is exactly 1 on the standard parallels and below 1 between them.
	for _, lat := range []float64{44, 49} {
		if k := Scale(lat); math.Abs(k-1) > 1e-6 {
			t.Fatalf("scale at %v = %v", lat, k)
		}
	}
	if k := Scale(46.5); k >= 1 {
		t.Fatalf("scale at 46.5 = %v", k)
	}
}
