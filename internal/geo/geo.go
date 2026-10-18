// Package geo holds the planar geometry the pipeline needs: ring area,
// pole of inaccessibility, scanline coverage and shared-edge removal.
package geo

import (
	"container/heap"
	"math"
	"sort"

	"winemap/internal/shp"
)

// Pt aliases the shapefile point type.
type Pt = shp.Point

// Ring is a closed ring (first == last).
type Ring = shp.Ring

// SignedArea returns the shoelace area (positive for counter-clockwise).
func SignedArea(r Ring) float64 {
	s := 0.0
	for i := 0; i+1 < len(r); i++ {
		s += r[i].X*r[i+1].Y - r[i+1].X*r[i].Y
	}
	return s / 2
}

// Area returns the even-odd area of a set of rings, assuming the shapefile
// convention (outer rings clockwise, holes counter-clockwise).
func Area(rings []Ring) float64 {
	a := 0.0
	for _, r := range rings {
		a -= SignedArea(r)
	}
	return math.Abs(a)
}

// Bounds is an axis-aligned box.
type Bounds struct{ MinX, MinY, MaxX, MaxY float64 }

// Empty returns an inverted box ready for Extend.
func Empty() Bounds {
	return Bounds{math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)}
}

// Extend grows b to contain p.
func (b *Bounds) Extend(p Pt) {
	b.MinX = math.Min(b.MinX, p.X)
	b.MinY = math.Min(b.MinY, p.Y)
	b.MaxX = math.Max(b.MaxX, p.X)
	b.MaxY = math.Max(b.MaxY, p.Y)
}

// Union grows b to contain o.
func (b *Bounds) Union(o Bounds) {
	b.Extend(Pt{X: o.MinX, Y: o.MinY})
	b.Extend(Pt{X: o.MaxX, Y: o.MaxY})
}

// Intersects reports overlap.
func (b Bounds) Intersects(o Bounds) bool {
	return b.MinX <= o.MaxX && o.MinX <= b.MaxX && b.MinY <= o.MaxY && o.MinY <= b.MaxY
}

// RingsBounds returns the bounds of rings.
func RingsBounds(rings []Ring) Bounds {
	b := Empty()
	for _, r := range rings {
		for _, p := range r {
			b.Extend(p)
		}
	}
	return b
}

// Spans returns the x intervals at height y that are inside the rings
// (even-odd rule), sorted.
func Spans(rings []Ring, y float64, buf []float64) []float64 {
	xs := buf[:0]
	for _, r := range rings {
		for i := 0; i+1 < len(r); i++ {
			a, b := r[i], r[i+1]
			if (a.Y > y) != (b.Y > y) {
				xs = append(xs, a.X+(y-a.Y)*(b.X-a.X)/(b.Y-a.Y))
			}
		}
	}
	sort.Float64s(xs)
	return xs
}

// Contains reports whether p is inside the rings (even-odd).
func Contains(rings []Ring, p Pt) bool {
	in := false
	for _, r := range rings {
		for i := 0; i+1 < len(r); i++ {
			a, b := r[i], r[i+1]
			if (a.Y > p.Y) != (b.Y > p.Y) && p.X < a.X+(p.Y-a.Y)*(b.X-a.X)/(b.Y-a.Y) {
				in = !in
			}
		}
	}
	return in
}

func segDist2(p, a, b Pt) float64 {
	dx, dy := b.X-a.X, b.Y-a.Y
	x, y := a.X, a.Y
	if dx != 0 || dy != 0 {
		t := ((p.X-a.X)*dx + (p.Y-a.Y)*dy) / (dx*dx + dy*dy)
		if t > 1 {
			x, y = b.X, b.Y
		} else if t > 0 {
			x += dx * t
			y += dy * t
		}
	}
	dx, dy = p.X-x, p.Y-y
	return dx*dx + dy*dy
}

// signedDist is positive inside, negative outside.
func signedDist(rings []Ring, p Pt) float64 {
	min := math.Inf(1)
	for _, r := range rings {
		for i := 0; i+1 < len(r); i++ {
			if d := segDist2(p, r[i], r[i+1]); d < min {
				min = d
			}
		}
	}
	d := math.Sqrt(min)
	if !Contains(rings, p) {
		d = -d
	}
	return d
}

type cell struct {
	x, y, h, d, max float64
}

type cellQueue []cell

func (q cellQueue) Len() int            { return len(q) }
func (q cellQueue) Less(i, j int) bool  { return q[i].max > q[j].max }
func (q cellQueue) Swap(i, j int)       { q[i], q[j] = q[j], q[i] }
func (q *cellQueue) Push(x interface{}) { *q = append(*q, x.(cell)) }
func (q *cellQueue) Pop() interface{} {
	old := *q
	c := old[len(old)-1]
	*q = old[:len(old)-1]
	return c
}

func newCell(rings []Ring, x, y, h float64) cell {
	d := signedDist(rings, Pt{X: x, Y: y})
	return cell{x, y, h, d, d + h*math.Sqrt2}
}

// PoleOfInaccessibility returns the interior point farthest from the
// boundary (mapbox/polylabel), within precision.
func PoleOfInaccessibility(rings []Ring, precision float64) (Pt, float64) {
	b := RingsBounds(rings)
	w, hgt := b.MaxX-b.MinX, b.MaxY-b.MinY
	size := math.Min(w, hgt)
	if size == 0 {
		return Pt{X: b.MinX, Y: b.MinY}, 0
	}
	h := size / 2
	q := &cellQueue{}
	for x := b.MinX; x < b.MaxX; x += size {
		for y := b.MinY; y < b.MaxY; y += size {
			heap.Push(q, newCell(rings, x+h, y+h, h))
		}
	}
	best := newCell(rings, (b.MinX+b.MaxX)/2, (b.MinY+b.MaxY)/2, 0)
	for q.Len() > 0 {
		c := heap.Pop(q).(cell)
		if c.d > best.d {
			best = c
		}
		if c.max-best.d <= precision {
			continue
		}
		h := c.h / 2
		heap.Push(q, newCell(rings, c.x-h, c.y-h, h))
		heap.Push(q, newCell(rings, c.x+h, c.y-h, h))
		heap.Push(q, newCell(rings, c.x-h, c.y+h, h))
		heap.Push(q, newCell(rings, c.x+h, c.y+h, h))
	}
	return Pt{X: best.x, Y: best.y}, best.d
}

// Outline returns the boundary of the union of rings as polylines: edges
// shared by two rings (cadastral parcels of the same climat in different
// communes, touching parts) cancel out, so the outline shows only the
// external boundary. Vertices are snapped to 1 cm and edges are split where
// another ring's vertex lies on them (T-junctions), so neighbouring
// communes digitised with different vertex density still cancel.
func Outline(rings []Ring) [][]Pt {
	const snap = 100.0 // 1 cm
	q := func(p Pt) Pt { return Pt{X: math.Round(p.X*snap) / snap, Y: math.Round(p.Y*snap) / snap} }
	type edge struct{ a, b Pt }
	var raw []edge
	verts := map[Pt]bool{}
	for _, r := range rings {
		for i := 0; i+1 < len(r); i++ {
			a, b := q(r[i]), q(r[i+1])
			if a == b {
				continue
			}
			raw = append(raw, edge{a, b})
			verts[a] = true
			verts[b] = true
		}
	}
	// grid index of vertices for the T-junction search
	const cellSize = 25.0
	type cellKey struct{ x, y int }
	grid := map[cellKey][]Pt{}
	for v := range verts {
		k := cellKey{int(math.Floor(v.X / cellSize)), int(math.Floor(v.Y / cellSize))}
		grid[k] = append(grid[k], v)
	}
	const tol = 0.02
	var edges []edge
	type hit struct {
		t float64
		p Pt
	}
	for _, e := range raw {
		x0, x1 := math.Min(e.a.X, e.b.X)-tol, math.Max(e.a.X, e.b.X)+tol
		y0, y1 := math.Min(e.a.Y, e.b.Y)-tol, math.Max(e.a.Y, e.b.Y)+tol
		dx, dy := e.b.X-e.a.X, e.b.Y-e.a.Y
		l2 := dx*dx + dy*dy
		var hits []hit
		for cx := int(math.Floor(x0 / cellSize)); cx <= int(math.Floor(x1/cellSize)); cx++ {
			for cy := int(math.Floor(y0 / cellSize)); cy <= int(math.Floor(y1/cellSize)); cy++ {
				for _, v := range grid[cellKey{cx, cy}] {
					if v == e.a || v == e.b || v.X < x0 || v.X > x1 || v.Y < y0 || v.Y > y1 {
						continue
					}
					t := ((v.X-e.a.X)*dx + (v.Y-e.a.Y)*dy) / l2
					if t <= 0 || t >= 1 {
						continue
					}
					if segDist2(v, e.a, e.b) <= tol*tol {
						hits = append(hits, hit{t, v})
					}
				}
			}
		}
		if len(hits) == 0 {
			edges = append(edges, e)
			continue
		}
		sort.Slice(hits, func(i, j int) bool { return hits[i].t < hits[j].t })
		prev := e.a
		for _, h := range hits {
			if h.p != prev {
				edges = append(edges, edge{prev, h.p})
				prev = h.p
			}
		}
		if prev != e.b {
			edges = append(edges, edge{prev, e.b})
		}
	}
	count := map[edge]int{}
	var order []edge
	for _, e := range edges {
		rev := edge{e.b, e.a}
		if count[rev] > 0 {
			count[rev]--
			continue
		}
		if count[e] == 0 {
			order = append(order, e)
		}
		count[e]++
	}
	next := map[Pt][]Pt{}
	for _, e := range order {
		for i := 0; i < count[e]; i++ {
			next[e.a] = append(next[e.a], e.b)
		}
	}
	var lines [][]Pt
	for _, e := range order {
		start := e.a
		for len(next[start]) > 0 {
			line := []Pt{start}
			cur := start
			for {
				ns := next[cur]
				if len(ns) == 0 {
					break
				}
				n := ns[len(ns)-1]
				next[cur] = ns[:len(ns)-1]
				line = append(line, n)
				cur = n
				if cur == start {
					break
				}
			}
			if len(line) >= 2 {
				lines = append(lines, line)
			}
		}
	}
	return lines
}
