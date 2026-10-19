package tiles

import (
	"math"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/clip"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/geojson"
	"github.com/paulmach/orb/simplify"
)

// Extent is the MVT tile extent.
const Extent = 4096

// Buffer is the clip buffer around a tile, in tile units.
const Buffer = 64

// PolyFeature is a polygon in world coordinates with MVT properties.
type PolyFeature struct {
	Geom    orb.MultiPolygon
	Props   map[string]interface{}
	MinZoom uint8
}

// LineFeature is a polyline set in world coordinates.
type LineFeature struct {
	Geom    orb.MultiLineString
	Props   map[string]interface{}
	MinZoom uint8
	MaxZoom uint8 // inclusive; zero means no upper limit
}

// PointFeature is a label point in world coordinates.
type PointFeature struct {
	Geom    orb.Point
	Props   map[string]interface{}
	MinZoom uint8
}

// VectorLayers is the content of a vector tileset.
type VectorLayers struct {
	Polys  []PolyFeature
	Lines  []LineFeature
	Points []PointFeature
	// Layer names
	PolyLayer, LineLayer, PointLayer string
}

type polyPiece struct {
	f *PolyFeature
	g orb.MultiPolygon
}

type linePiece struct {
	f *LineFeature
	g orb.MultiLineString
}

func tileBound(t Tile, buffer float64) orb.Bound {
	n := float64(uint32(1) << t.Z)
	pad := buffer / Extent / n
	return orb.Bound{
		Min: orb.Point{float64(t.X)/n - pad, float64(t.Y)/n - pad},
		Max: orb.Point{float64(t.X+1)/n + pad, float64(t.Y+1)/n + pad},
	}
}

func cloneMP(mp orb.MultiPolygon) orb.MultiPolygon {
	out := make(orb.MultiPolygon, len(mp))
	for i, p := range mp {
		out[i] = make(orb.Polygon, len(p))
		for j, r := range p {
			out[i][j] = append(orb.Ring(nil), r...)
		}
	}
	return out
}

func clipPolys(b orb.Bound, in []polyPiece) []polyPiece {
	var out []polyPiece
	for _, p := range in {
		if !p.g.Bound().Intersects(b) {
			continue
		}
		g := clip.MultiPolygon(b, cloneMP(p.g))
		if len(g) > 0 {
			out = append(out, polyPiece{p.f, g})
		}
	}
	return out
}

func clipLines(b orb.Bound, in []linePiece) []linePiece {
	var out []linePiece
	for _, p := range in {
		if !p.g.Bound().Intersects(b) {
			continue
		}
		g := clip.MultiLineString(b, p.g)
		if len(g) > 0 {
			out = append(out, linePiece{p.f, g})
		}
	}
	return out
}

func toTile(t Tile, p orb.Point) orb.Point {
	n := float64(uint32(1) << t.Z)
	return orb.Point{
		math.Round((p[0]*n - float64(t.X)) * Extent),
		math.Round((p[1]*n - float64(t.Y)) * Extent),
	}
}

func ringArea(r orb.Ring) float64 {
	s := 0.0
	for i := 0; i+1 < len(r); i++ {
		s += r[i][0]*r[i+1][1] - r[i+1][0]*r[i][1]
	}
	return s / 2
}

// projectPolys simplifies and projects polygons into tile coordinates,
// dropping parts smaller than minArea square tile units.
func projectPolys(t Tile, g orb.MultiPolygon, tol, minArea float64) orb.MultiPolygon {
	g = simplify.DouglasPeucker(tol).MultiPolygon(cloneMP(g))
	var out orb.MultiPolygon
	for _, poly := range g {
		var np orb.Polygon
		for i, r := range poly {
			tr := make(orb.Ring, 0, len(r))
			for _, p := range r {
				q := toTile(t, p)
				if len(tr) > 0 && tr[len(tr)-1] == q {
					continue
				}
				tr = append(tr, q)
			}
			if len(tr) < 4 || math.Abs(ringArea(tr)) < minArea {
				if i == 0 {
					break // exterior vanished: drop the whole polygon
				}
				continue
			}
			np = append(np, tr)
		}
		if len(np) > 0 {
			out = append(out, np)
		}
	}
	return out
}

func projectLines(t Tile, g orb.MultiLineString, tol, minLen float64) orb.MultiLineString {
	g = simplify.DouglasPeucker(tol).MultiLineString(g.Clone())
	var out orb.MultiLineString
	for _, l := range g {
		tl := make(orb.LineString, 0, len(l))
		length := 0.0
		for _, p := range l {
			q := toTile(t, p)
			if len(tl) > 0 {
				if tl[len(tl)-1] == q {
					continue
				}
				length += math.Hypot(q[0]-tl[len(tl)-1][0], q[1]-tl[len(tl)-1][1])
			}
			tl = append(tl, q)
		}
		if len(tl) >= 2 && length >= minLen {
			out = append(out, tl)
		}
	}
	return out
}

// BuildVector renders every tile from minZ to maxZ that contains data and
// passes it (gzipped MVT) to emit.
func BuildVector(v *VectorLayers, minZ, maxZ uint8, emit func(Tile, []byte) error) error {
	polys := make([]polyPiece, len(v.Polys))
	for i := range v.Polys {
		polys[i] = polyPiece{&v.Polys[i], v.Polys[i].Geom}
	}
	lines := make([]linePiece, len(v.Lines))
	for i := range v.Lines {
		lines[i] = linePiece{&v.Lines[i], v.Lines[i].Geom}
	}
	pts := make([]*PointFeature, len(v.Points))
	for i := range v.Points {
		pts[i] = &v.Points[i]
	}
	var rec func(t Tile, polys []polyPiece, lines []linePiece, pts []*PointFeature) error
	rec = func(t Tile, polys []polyPiece, lines []linePiece, pts []*PointFeature) error {
		if len(polys)+len(lines)+len(pts) == 0 {
			return nil
		}
		if t.Z >= minZ {
			if err := emitTile(v, t, polys, lines, pts, t.Z == maxZ, emit); err != nil {
				return err
			}
		}
		if t.Z == maxZ {
			return nil
		}
		for dy := uint32(0); dy < 2; dy++ {
			for dx := uint32(0); dx < 2; dx++ {
				c := Tile{t.Z + 1, t.X*2 + dx, t.Y*2 + dy}
				b := tileBound(c, Buffer)
				inner := tileBound(c, 0)
				var cp []*PointFeature
				for _, p := range pts {
					if inner.Contains(p.Geom) {
						cp = append(cp, p)
					}
				}
				if err := rec(c, clipPolys(b, polys), clipLines(b, lines), cp); err != nil {
					return err
				}
			}
		}
		return nil
	}
	return rec(Tile{0, 0, 0}, polys, lines, pts)
}

func emitTile(v *VectorLayers, t Tile, polys []polyPiece, lines []linePiece, pts []*PointFeature, last bool, emit func(Tile, []byte) error) error {
	tol := 0.6 / Extent / float64(uint32(1)<<t.Z) // ~0.6 tile unit, in world units
	minArea := 2.0                                // tile units², below one pixel
	if last {
		minArea = 0
	}
	var layers mvt.Layers
	if len(polys) > 0 {
		l := &mvt.Layer{Name: v.PolyLayer, Version: 2, Extent: Extent}
		for _, p := range polys {
			if t.Z < p.f.MinZoom {
				continue
			}
			g := projectPolys(t, p.g, tol, minArea)
			if len(g) == 0 {
				continue
			}
			f := geojson.NewFeature(g)
			f.Properties = p.f.Props
			l.Features = append(l.Features, f)
		}
		if len(l.Features) > 0 {
			layers = append(layers, l)
		}
	}
	if len(lines) > 0 {
		l := &mvt.Layer{Name: v.LineLayer, Version: 2, Extent: Extent}
		for _, p := range lines {
			if t.Z < p.f.MinZoom || (p.f.MaxZoom != 0 && t.Z > p.f.MaxZoom) {
				continue
			}
			g := projectLines(t, p.g, tol, 1)
			if len(g) == 0 {
				continue
			}
			f := geojson.NewFeature(g)
			f.Properties = p.f.Props
			l.Features = append(l.Features, f)
		}
		if len(l.Features) > 0 {
			layers = append(layers, l)
		}
	}
	if len(pts) > 0 {
		l := &mvt.Layer{Name: v.PointLayer, Version: 2, Extent: Extent}
		for _, p := range pts {
			if t.Z < p.MinZoom {
				continue
			}
			f := geojson.NewFeature(toTile(t, p.Geom))
			f.Properties = p.Props
			l.Features = append(l.Features, f)
		}
		if len(l.Features) > 0 {
			layers = append(layers, l)
		}
	}
	if len(layers) == 0 {
		return nil
	}
	data, err := mvt.MarshalGzipped(layers)
	if err != nil {
		return err
	}
	return emit(t, data)
}
