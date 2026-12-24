// Package geography builds vector tiles of the boundary files in
// web/public/data with the same MVT clipping and zoom-dependent
// simplification as the rest of the pipeline.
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

// Build writes the tiles of a GeoJSON file from minZoom to z14: polygons to
// "areas", their rings and all lines to "outlines", points to "labels". The
// GeoJSON keeps the source geometry; tiles are only display derivatives.
func Build(input, output string, minZoom uint8) error {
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
		if b.Min[0] < -180 || b.Max[0] > 180 || b.Min[1] < -85 || b.Max[1] > 85 {
			return fmt.Errorf("not longitude and latitude: %v", b)
		}
		props := map[string]interface{}{}
		// Keep display/selection properties, not repeated full source reports per tile.
		for _, k := range []string{"id", "name", "origin_id", "kind", "color", "approx", "min_display_zoom", "label_min_zoom", "max_display_zoom", "role", "r", "t", "s", "group"} {
			if x, ok := f.Properties[k]; ok {
				props[k] = x
			}
		}
		// Rock units have a group in place of an id; they cannot be selected.
		if props["name"] == nil || props["id"] == nil && props["group"] == nil {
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
		case orb.LineString:
			v.Lines = append(v.Lines, tiles.LineFeature{Geom: orb.MultiLineString{g}, Props: props})
			continue
		case orb.MultiLineString:
			v.Lines = append(v.Lines, tiles.LineFeature{Geom: g, Props: props})
			continue
		default:
			return fmt.Errorf("unsupported geometry %T", g)
		}
		v.Polys = append(v.Polys, tiles.PolyFeature{Geom: mp, Props: props})
		if props["role"] != nil || props["group"] != nil {
			continue // Bordeaux outlines are lines of their own, and rock units are drawn without one.
		}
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
	if err = tiles.BuildVector(&v, minZoom, 14, w.Add); err != nil {
		return err
	}
	tmp := output + ".tmp"
	defer os.Remove(tmp)
	if err := w.Finish(tmp); err != nil {
		return err
	}
	return os.Rename(tmp, output)
}
