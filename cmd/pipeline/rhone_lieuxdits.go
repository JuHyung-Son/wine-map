package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/paulmach/orb"
	"winemap/internal/aoc"
	"winemap/internal/dem"
	"winemap/internal/geo"
	"winemap/internal/tiles"
)

// Cadastral names are not crus or producer ownership. Keep only names with
// at least 20% of their surface inside the official appellation geometry.
func buildRhoneLieuxDits(c extrasConfig) error {
	entries, geoms, communes, err := loadRhoneGeometry(c)
	if err != nil {
		return err
	}
	r := newRaster()
	order := make([]int, len(entries))
	for i := range order {
		order[i] = i
	}
	priority := map[string]int{"regional": 0, "villages": 1, "other": 2, "named-villages": 3, "cru": 4, "sweet": 5}
	sort.SliceStable(order, func(i, j int) bool {
		return priority[entries[order[i]].Category] < priority[entries[order[j]].Category]
	})
	for _, i := range order {
		for _, rec := range geoms[i].records {
			eachCell(rec, func(x, y int) { r.set(x, y, int16(i+1)) })
		}
	}
	groups := map[string]*ldGroup{}
	for _, d := range []string{"07", "26", "30", "42", "69", "84"} {
		feats, err := readFeatures(filepath.Join(c.cadastre, "lieux_dits-"+d+".json.gz"))
		if err != nil {
			return err
		}
		for _, f := range feats {
			insee, _ := f.Properties["commune"].(string)
			name, _ := f.Properties["nom"].(string)
			if communes[insee] == "" || strings.TrimSpace(name) == "" {
				continue
			}
			polys, err := polygons(f)
			if err != nil {
				return err
			}
			key := insee + "|" + nameKey(name)
			if groups[key] == nil {
				groups[key] = &ldGroup{name: strings.TrimSpace(name), insee: insee}
			}
			groups[key].polys = append(groups[key].polys, polys...)
		}
	}
	keys := make([]string, 0, len(groups))
	for k := range groups {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	log.Printf("rhone lieux-dits: %d candidates", len(keys))
	store, err := dem.Open(c.demDir)
	if err != nil {
		return err
	}
	layers := &tiles.VectorLayers{PolyLayer: "rh_ld", LineLayer: "rh_ld_line", PointLayer: "rh_ld_label"}
	bounds := geo.Empty()
	lieux := []aoc.RhoneEntry{}
	ids := map[string]bool{}
	for _, key := range keys {
		g := groups[key]
		rings := toL93Rings(g.polys)
		if len(rings) == 0 {
			continue
		}
		counts := map[int16]int{}
		total, vin := 0, 0
		eachCell(rings, func(x, y int) {
			total++
			if n := r.get(x, y); n > 0 {
				vin++
				counts[n]++
			}
		})
		if total == 0 || float64(vin)/float64(total) < .2 {
			continue
		}
		best := int16(0)
		for n, count := range counts {
			if count > counts[best] || (count == counts[best] && n < best) {
				best = n
			}
		}
		b := geo.RingsBounds(rings)
		area := groundAreaHa(rings, b)
		bb := lonLatBox(b)
		center := labelPoint(rings, area)
		name := prettyName(g.name)
		id := "rh-ld-" + g.insee + "-" + aoc.Slug(name)
		// Tain-l'Hermitage's cadastral BESSAR is known in wine as Les Bessards.
		if id == "rh-ld-26347-bessar" {
			name = "Les Bessards"
		}
		if ids[id] {
			return fmt.Errorf("duplicate cadastral id %s", id)
		}
		ids[id] = true
		e := aoc.RhoneEntry{ID: id, Name: name, Official: g.name, Category: "lieudit", Parent: entries[best-1].ID, Communes: []string{communes[g.insee]}, BBox: &bb, Center: &center, AreaHa: &area, Vineyard: round(float64(vin)/float64(total), 2), SourceURL: "https://cadastre.data.gouv.fr/datasets/cadastre-etalab", Accessed: time.Now().UTC().Format("2006-01-02")}
		stats := measure(rings, b, area, store)
		if stats.Samples > 0 {
			e.Terrain = &stats
		}
		lieux = append(lieux, e)
		lonLatBounds(bb, &bounds)
		props := map[string]interface{}{"id": id, "n": name}
		layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: toWorld(rings), Props: props, MinZoom: 12})
		layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: worldLines(geo.Outline(rings)), Props: props, MinZoom: 12})
		x, y := tiles.LonLatToWorld(center[0], center[1])
		layers.Points = append(layers.Points, tiles.PointFeature{Geom: orb.Point{x, y}, Props: props, MinZoom: 14})
	}
	if len(lieux) == 0 {
		return fmt.Errorf("no Rhône cadastral overlaps")
	}
	if err := writeVector(c.out, "rhone-lieuxdits", "cadastre Etalab (Licence Ouverte)", layers, []map[string]interface{}{{"id": "rh_ld"}, {"id": "rh_ld_line"}, {"id": "rh_ld_label"}}, 12, 14, bounds); err != nil {
		return err
	}
	var idx aoc.RhoneIndex
	raw, err := os.ReadFile(filepath.Join(c.out, "rhone.json"))
	if err != nil {
		return err
	}
	if err = json.Unmarshal(raw, &idx); err != nil {
		return err
	}
	idx.LieuxDits = lieux
	log.Printf("rhone lieux-dits: %d / %d cadastral names", len(lieux), len(groups))
	return writeJSON(filepath.Join(c.out, "rhone.json"), idx)
}
