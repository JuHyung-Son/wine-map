// Package geography builds viewport-loaded geographical references with the
// same MVT clipping and zoom-dependent simplification as the existing pipeline.
package geography

import (
	"crypto/sha256"
	"fmt"
	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
	"github.com/paulmach/orb/project"
	"github.com/protomaps/go-pmtiles/pmtiles"
	"os"
	"path/filepath"
	"winemap/internal/tiles"
)

// Build preserves source geometry in GeoJSON; tiles are only display derivatives.
func Build(input, output string) error {
	raw, err := os.ReadFile(input)
	if err != nil {
		return err
	}
	fc, err := geojson.UnmarshalFeatureCollection(raw)
	if err != nil {
		return err
	}
	v := tiles.VectorLayers{PolyLayer: "areas", LineLayer: "outlines", PointLayer: "labels"}
	var bounds orb.Bound
	first := true
	for _, f := range fc.Features {
		if f.Geometry == nil {
			return fmt.Errorf("missing geometry")
		}
		b := f.Geometry.Bound()
		if first {
			bounds = b
			first = false
		} else {
			bounds = bounds.Union(b)
		}
		if b.Min[0] < 6 || b.Max[0] > 19 || b.Min[1] < 35 || b.Max[1] > 48 {
			return fmt.Errorf("outside Italy: %v", b)
		}
		props := map[string]interface{}{}
		// Keep display/selection properties, not repeated full source reports per tile.
		for _, k := range []string{"id", "name", "origin_id", "kind", "color", "approx", "min_display_zoom", "label_min_zoom", "max_display_zoom"} {
			if x, ok := f.Properties[k]; ok {
				props[k] = x
			}
		}
		if props["id"] == nil || props["name"] == nil {
			return fmt.Errorf("missing identity")
		}
		world := project.Geometry(f.Geometry, func(p orb.Point) orb.Point { x, y := tiles.LonLatToWorld(p[0], p[1]); return orb.Point{x, y} })
		var mp orb.MultiPolygon
		switch g := world.(type) {
		case orb.Polygon:
			mp = orb.MultiPolygon{g}
		case orb.MultiPolygon:
			mp = g
		case orb.Point:
			v.Points = append(v.Points, tiles.PointFeature{Geom: g, Props: props})
			continue
		default:
			return fmt.Errorf("unsupported geometry %T", g)
		}
		v.Polys = append(v.Polys, tiles.PolyFeature{Geom: mp, Props: props})
		var rings orb.MultiLineString
		for _, p := range mp {
			for _, r := range p {
				rings = append(rings, orb.LineString(r))
			}
		}
		// Clip the original rings separately: never stroke artificial tile edges.
		v.Lines = append(v.Lines, tiles.LineFeature{Geom: rings, Props: props})
	}
	if first {
		return fmt.Errorf("empty collection")
	}
	if err = os.MkdirAll(filepath.Dir(output), 0755); err != nil {
		return err
	}
	w, err := tiles.NewWriter(filepath.Dir(output), pmtiles.Mvt, pmtiles.Gzip)
	if err != nil {
		return err
	}
	w.Bounds = [4]float64{bounds.Min[0], bounds.Min[1], bounds.Max[0], bounds.Max[1]}
	w.Metadata = map[string]interface{}{"name": filepath.Base(input), "source_sha256": fmt.Sprintf("%x", sha256.Sum256(raw)), "description": "Display reference only; original GeoJSON retains provenance", "vector_layers": []map[string]interface{}{{"id": "areas"}, {"id": "outlines"}, {"id": "labels"}}}
	if err = tiles.BuildVector(&v, 7, 14, w.Add); err != nil {
		return err
	}
	tmp := output + ".tmp"
	defer os.Remove(tmp)
	if err := w.Finish(tmp); err != nil {
		return err
	}
	return os.Rename(tmp, output)
}
