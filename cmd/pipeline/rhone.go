package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"
	"winemap/internal/dem"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/planar"
	"github.com/paulmach/orb/simplify"
	"winemap/internal/aoc"
	"winemap/internal/geo"
	"winemap/internal/l93"
	"winemap/internal/shp"
	"winemap/internal/tiles"
)

func loadRhoneGeometry(c extrasConfig) ([]aoc.RhoneEntry, []entryGeom, map[string]string, error) {
	wanted := map[string]bool{}
	for _, e := range aoc.RhoneCatalog() {
		if e.DenomID != "" {
			wanted[e.DenomID] = true
		}
	}
	idx, attrs, err := shp.ReadAttrs(c.inao, func(a map[string]string) bool { return a["type_prod"] == "Vins" && wanted[a["id_denom"]] })
	if err != nil {
		return nil, nil, nil, err
	}
	entries, recordEntry, err := aoc.GroupRhone(attrs)
	if err != nil {
		return nil, nil, nil, err
	}
	shapes, err := shp.ReadShapes(c.inao, idx)
	if err != nil {
		return nil, nil, nil, err
	}
	geoms := make([]entryGeom, len(entries))
	for i, rings := range shapes {
		k := recordEntry[i]
		if k < 0 {
			continue
		}
		geoms[k].rings = append(geoms[k].rings, rings...)
		geoms[k].records = append(geoms[k].records, rings)
	}
	communes := map[string]string{}
	for _, a := range attrs {
		communes[a["insee"]] = a["nomcom"]
	}
	return entries, geoms, communes, nil
}

func buildRhone(c extrasConfig) error {
	entries, geoms, _, err := loadRhoneGeometry(c)
	if err != nil {
		return err
	}
	store, err := dem.Open(c.demDir)
	if err != nil {
		return err
	}
	layers := &tiles.VectorLayers{PolyLayer: "rh", LineLayer: "rh_line", PointLayer: "rh_label"}
	bounds := geo.Empty()
	for i := range entries {
		e := &entries[i]
		g := geoms[i]
		if len(g.rings) == 0 {
			if e.DenomID != "" {
				return fmt.Errorf("missing expected Rhône boundary: %s", e.Name)
			}
			continue
		}
		b := geo.RingsBounds(g.rings)
		bb := lonLatBox(b)
		area := groundAreaHa(g.rings, b)
		center := labelPoint(g.rings, area)
		e.BBox = &bb
		e.Center = &center
		ha := round(area, 1)
		e.AreaHa = &ha
		stats := measure(g.rings, b, area, store)
		if stats.Samples > 0 {
			e.Terrain = &stats
		}
		order := map[string]int{"regional": 0, "villages": 1, "other": 2, "named-villages": 3, "cru": 4, "sweet": 5}[e.Category]
		props := map[string]interface{}{"id": e.ID, "c": e.Category, "s": order}
		for _, rec := range g.records {
			if mp := toWorld(rec); len(mp) > 0 {
				layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: mp, Props: props, MinZoom: 5})
			}
		}
		// Overview lines are simplified (~40 m here) to retain the 400 KiB tile budget.
		// Detailed geometry takes over at z11; never simplify the source polygons.
		lines := worldLines(geo.Outline(g.rings))
		coarse := make(orb.MultiLineString, 0, len(lines))
		for _, line := range lines {
			// Tiny enclaves remain filled, but their detailed outlines wait until z11.
			if planar.Length(line) < 0.0001 {
				continue
			}
			coarse = append(coarse, simplify.DouglasPeucker(0.0000014).LineString(append(orb.LineString(nil), line...)))
		}
		layers.Lines = append(layers.Lines,
			tiles.LineFeature{Geom: coarse, Props: props, MinZoom: 7, MaxZoom: 10},
			tiles.LineFeature{Geom: lines, Props: props, MinZoom: 11})
		x, y := tiles.LonLatToWorld(center[0], center[1])
		layers.Points = append(layers.Points, tiles.PointFeature{Geom: orb.Point{x, y}, Props: map[string]interface{}{"id": e.ID, "n": e.Name, "ko": e.Ko}, MinZoom: 8})
		lonLatBounds(bb, &bounds)
	}
	if err := writeVector(c.out, "rhone", "INAO (Licence Ouverte; reference boundaries)", layers, []map[string]interface{}{
		{"id": "rh", "fields": map[string]string{"id": "String", "c": "String", "s": "Number"}},
		{"id": "rh_line", "fields": map[string]string{"id": "String", "c": "String"}},
		{"id": "rh_label", "fields": map[string]string{"id": "String", "n": "String", "ko": "String"}},
	}, 5, 14, bounds); err != nil {
		return err
	}
	return writeJSON(filepath.Join(c.out, "rhone.json"), aoc.RhoneIndex{Source: "https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao", Built: time.Now().UTC().Format(time.RFC3339), Entries: entries})
}

func rhoneBoundsL93() geo.Bounds {
	b := geo.Empty()
	for _, lon := range []float64{3.8, 6.1} {
		for _, lat := range []float64{43.3, 45.7} {
			x, y := l93.FromLonLat(lon, lat)
			b.Extend(geo.Pt{X: x, Y: y})
		}
	}
	return b
}

// Rebuild a single terrain archive across all DEM-backed regions. The input
// indices define detail extents, so existing Burgundy resolution is preserved.
func buildRegionTerrain(c extrasConfig) error {
	var bg Index
	raw, err := os.ReadFile(filepath.Join(c.out, "climats.json"))
	if err != nil {
		return err
	}
	if err = json.Unmarshal(raw, &bg); err != nil {
		return err
	}
	var rh aoc.RhoneIndex
	raw, err = os.ReadFile(filepath.Join(c.out, "rhone.json"))
	if err != nil {
		return err
	}
	if err = json.Unmarshal(raw, &rh); err != nil {
		return err
	}
	bounds := geo.Empty()
	var detail []geo.Bounds
	add := func(bb [4]float64, detailed bool) {
		lonLatBounds(bb, &bounds)
		if detailed {
			detail = append(detail, geo.Bounds{MinX: bb[0] - .04, MinY: bb[1] - .03, MaxX: bb[2] + .04, MaxY: bb[3] + .03})
		}
	}
	for _, e := range bg.Entries {
		if e.Drawn {
			// Grade is transient (json:"-"); persisted indices carry GradeKey.
			add(e.BBox, e.GradeKey == "village" || e.GradeKey == "premier" || e.GradeKey == "grand")
		}
	}
	for _, e := range rh.Entries {
		if e.BBox != nil {
			if e.Terrain == nil {
				return fmt.Errorf("missing DEM: %s", e.Name)
			}
			add(*e.BBox, e.Category != "regional" && e.Category != "villages")
		}
	}
	return buildTerrain(c.demDir, bounds, detail, filepath.Join(c.out, "terrain.pmtiles"))
}
