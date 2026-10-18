package geo

import (
	"math"
	"testing"
)

// square returns a clockwise square (shapefile outer ring orientation).
func square(x, y, s float64) Ring {
	return Ring{{X: x, Y: y}, {X: x, Y: y + s}, {X: x + s, Y: y + s}, {X: x + s, Y: y}, {X: x, Y: y}}
}

func TestAreaWithHole(t *testing.T) {
	outer := square(0, 0, 10)
	hole := Ring{{X: 2, Y: 2}, {X: 4, Y: 2}, {X: 4, Y: 4}, {X: 2, Y: 4}, {X: 2, Y: 2}} // counter-clockwise
	if a := Area([]Ring{outer, hole}); a != 96 {
		t.Fatalf("area = %v", a)
	}
}

func TestContainsAndSpans(t *testing.T) {
	rings := []Ring{square(0, 0, 10)}
	if !Contains(rings, Pt{X: 5, Y: 5}) || Contains(rings, Pt{X: 11, Y: 5}) {
		t.Fatal("contains")
	}
	s := Spans(rings, 5, nil)
	if len(s) != 2 || s[0] != 0 || s[1] != 10 {
		t.Fatalf("spans = %v", s)
	}
}

func TestPole(t *testing.T) {
	// An L shape: the pole must be inside, not at the bbox centre (which is
	// outside the L).
	l := Ring{{X: 0, Y: 0}, {X: 0, Y: 10}, {X: 2, Y: 10}, {X: 2, Y: 2}, {X: 10, Y: 2}, {X: 10, Y: 0}, {X: 0, Y: 0}}
	p, d := PoleOfInaccessibility([]Ring{l}, 0.01)
	if !Contains([]Ring{l}, p) || d < 0.9 {
		t.Fatalf("pole %v d=%v", p, d)
	}
}

func TestOutlineCancelsTJunction(t *testing.T) {
	// The right square has an extra vertex at (10,5) on the shared edge and
	// its coordinates differ by a few millimetres.
	left := square(0, 0, 10)
	right := Ring{{X: 10.004, Y: 0}, {X: 10, Y: 5}, {X: 10.003, Y: 10}, {X: 20, Y: 10}, {X: 20, Y: 0}, {X: 10.004, Y: 0}}
	lines := Outline([]Ring{left, right})
	total := 0.0
	for _, l := range lines {
		for i := 0; i+1 < len(l); i++ {
			total += math.Hypot(l[i+1].X-l[i].X, l[i+1].Y-l[i].Y)
		}
	}
	if math.Abs(total-60) > 0.05 {
		t.Fatalf("outline length = %v, lines %v", total, lines)
	}
}

func TestOutlineCancelsSharedEdge(t *testing.T) {
	// Two adjacent squares sharing the x=10 edge -> one outline of length 40.
	lines := Outline([]Ring{square(0, 0, 10), square(10, 0, 10)})
	total := 0.0
	for _, l := range lines {
		for i := 0; i+1 < len(l); i++ {
			total += math.Hypot(l[i+1].X-l[i].X, l[i+1].Y-l[i].Y)
		}
	}
	if total != 60 {
		t.Fatalf("outline length = %v, lines %v", total, lines)
	}
}
