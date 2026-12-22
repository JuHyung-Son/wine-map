package tiles

import (
	"fmt"
	"math"
	"os"
	"path/filepath"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/geojson"
	"github.com/protomaps/go-pmtiles/pmtiles"
)

// Vineyard archive layout. Polygons and points share one source layer, so the
// map keeps the geometry-type filters it uses on the GeoJSON source.
const (
	VineyardLayer       = "vineyards"
	VineyardMinZoom     = 9  // candidate areas (location_method "area-estimate")
	VineyardPolygonZoom = 12 // fields and every other named point
	VineyardMaxZoom     = 14 // about 0.4 m per tile unit; the map overzooms from here
)

// vineyardProps are the properties map layers, labels, hover and click read.
// Everything else stays in /api/us-vineyard/{id}.
var vineyardProps = []string{
	"id", "name", "region", "source", "producer", "area_ha", "catalog_id", "catalog_name",
	"location_kind", "location_method", "location_label", "min_display_zoom",
}

// WriteVineyards writes the vineyard features (lon/lat) as a vector PMTiles
// archive and returns the number of tiles.
func WriteVineyards(path string, features []*geojson.Feature, metadata map[string]interface{}) (int, error) {
	var polys []polyPiece
	var points []*PointFeature
	var bounds orb.Bound
	for i, f := range features {
		if f == nil || f.Geometry == nil {
			return 0, fmt.Errorf("vineyard %d has no geometry", i)
		}
		if i == 0 {
			bounds = f.Geometry.Bound()
		} else {
			bounds = bounds.Union(f.Geometry.Bound())
		}
		props := map[string]interface{}{}
		for _, k := range vineyardProps {
			if v, ok := f.Properties[k]; ok && v != nil && v != "" {
				props[k] = v
			}
		}
		minZoom := vineyardMinZoom(f)
		switch g := f.Geometry.(type) {
		case orb.Point:
			x, y := LonLatToWorld(g[0], g[1])
			points = append(points, &PointFeature{Geom: orb.Point{x, y}, Props: props, MinZoom: minZoom})
		case orb.Polygon:
			polys = append(polys, vineyardPoly(orb.MultiPolygon{g}, props, minZoom))
		case orb.MultiPolygon:
			polys = append(polys, vineyardPoly(g, props, minZoom))
		default:
			return 0, fmt.Errorf("vineyard %v: unsupported geometry %T", f.Properties["id"], g)
		}
	}
	w, err := NewWriter(filepath.Dir(path), pmtiles.Mvt, pmtiles.Gzip)
	if err != nil {
		return 0, err
	}
	w.Bounds = [4]float64{bounds.Min[0], bounds.Min[1], bounds.Max[0], bounds.Max[1]}
	c := bounds.Center()
	w.Center = [3]float64{c[0], c[1], VineyardMinZoom}
	w.Metadata = map[string]interface{}{"name": VineyardLayer, "vector_layers": []map[string]interface{}{{
		"id": VineyardLayer, "minzoom": VineyardMinZoom, "maxzoom": VineyardMaxZoom,
		"fields": map[string]string{
			"id": "String", "name": "String", "region": "String", "source": "String", "producer": "String", "area_ha": "Number",
			"catalog_id": "String", "catalog_name": "String", "location_kind": "String", "location_method": "String",
			"location_label": "String", "min_display_zoom": "Number",
		},
	}}}
	for k, v := range metadata {
		w.Metadata[k] = v
	}
	tmp := path + ".tmp"
	defer os.Remove(tmp)
	// Finish also removes the writer's spool file, so call it on every path.
	buildErr := vineyardTiles(Tile{}, polys, points, w.Add)
	if err := w.Finish(tmp); buildErr != nil || err != nil {
		if buildErr != nil {
			err = buildErr
		}
		return 0, err
	}
	return w.Count(), os.Rename(tmp, path)
}

// vineyardMinZoom mirrors the zoom rules of GET /api/us-vineyards. A feature
// that appears after the last tile zoom is stored there and hidden by the map
// style until its min_display_zoom.
func vineyardMinZoom(f *geojson.Feature) uint8 {
	z := float64(VineyardPolygonZoom)
	if _, point := f.Geometry.(orb.Point); point && f.Properties["location_method"] == "area-estimate" {
		z = VineyardMinZoom
	}
	if v, ok := f.Properties["min_display_zoom"].(float64); ok {
		z = max(z, v)
	}
	return uint8(min(math.Ceil(z), VineyardMaxZoom))
}

func vineyardPoly(mp orb.MultiPolygon, props map[string]interface{}, minZoom uint8) polyPiece {
	g := cloneMP(mp)
	for _, p := range g {
		for _, r := range p {
			for i := range r {
				r[i][0], r[i][1] = LonLatToWorld(r[i][0], r[i][1])
			}
		}
	}
	return polyPiece{&PolyFeature{Geom: g, Props: props, MinZoom: minZoom}, g}
}

func vineyardTiles(t Tile, polys []polyPiece, points []*PointFeature, emit func(Tile, []byte) error) error {
	if len(polys)+len(points) == 0 {
		return nil
	}
	if t.Z >= VineyardMinZoom {
		if err := emitVineyardTile(t, polys, points, emit); err != nil {
			return err
		}
	}
	if t.Z == VineyardMaxZoom {
		return nil
	}
	for i := uint32(0); i < 4; i++ {
		c := Tile{t.Z + 1, t.X*2 + i%2, t.Y*2 + i/2}
		inner := tileBound(c, 0)
		var cp []*PointFeature
		for _, p := range points {
			// Half-open, so a point on a tile edge is drawn once.
			if p.Geom[0] >= inner.Min[0] && p.Geom[0] < inner.Max[0] && p.Geom[1] >= inner.Min[1] && p.Geom[1] < inner.Max[1] {
				cp = append(cp, p)
			}
		}
		if err := vineyardTiles(c, clipPolys(tileBound(c, Buffer), polys), cp, emit); err != nil {
			return err
		}
	}
	return nil
}

func emitVineyardTile(t Tile, polys []polyPiece, points []*PointFeature, emit func(Tile, []byte) error) error {
	// Below the last zoom a tile unit is at most 1/8 CSS px: drop detail under
	// a quarter pixel. The last zoom is overzoomed and keeps full detail.
	units, minArea := 2.0, 2.0
	if t.Z == VineyardMaxZoom {
		units, minArea = 0.6, 0.5 // area under 0.1 m²: digitising slivers
	}
	tol := units / Extent / float64(uint32(1)<<t.Z)
	l := &mvt.Layer{Name: VineyardLayer, Version: 2, Extent: Extent}
	add := func(g orb.Geometry, props map[string]interface{}) {
		f := geojson.NewFeature(g)
		f.Properties = props
		l.Features = append(l.Features, f)
	}
	for _, p := range polys {
		if t.Z < p.f.MinZoom {
			continue
		}
		if g := orientRings(projectPolys(t, p.g, tol, minArea)); len(g) > 0 {
			add(g, p.f.Props)
		}
	}
	for _, p := range points {
		if t.Z < p.MinZoom {
			continue
		}
		q := toTile(t, p.Geom)
		// MapLibre skips points at the extent itself, and no other tile has this one.
		add(orb.Point{min(q[0], Extent-1), min(q[1], Extent-1)}, p.Props)
	}
	if len(l.Features) == 0 {
		return nil
	}
	data, err := mvt.MarshalGzipped(mvt.Layers{l})
	if err != nil {
		return err
	}
	return emit(t, data)
}

// orientRings applies the MVT winding rule (exterior positive, holes negative
// in y-down tile units). Renderers use it to split a multipolygon, and the
// sources mix both directions.
func orientRings(mp orb.MultiPolygon) orb.MultiPolygon {
	for _, p := range mp {
		for i, r := range p {
			if (ringArea(r) > 0) != (i == 0) {
				r.Reverse()
			}
		}
	}
	return mp
}
