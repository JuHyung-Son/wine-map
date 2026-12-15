package main

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/paulmach/orb"

	"winemap/internal/aoc"
	"winemap/internal/geo"
	"winemap/internal/shp"
	"winemap/internal/tiles"
)

type franceEntry struct {
	aoc.FranceEntry
	Region       string      `json:"region"`
	BoundaryRows int         `json:"boundary_rows"`
	BBox         *[4]float64 `json:"bbox,omitempty"`
	Center       *[2]float64 `json:"center,omitempty"`
}

type franceIndex struct {
	Source     string         `json:"source"`
	SourceFile string         `json:"source_file"`
	License    string         `json:"license"`
	Regions    []franceRegion `json:"regions"`
}

type franceRegion struct {
	ID        string         `json:"id"`
	Name      aoc.FranceText `json:"name"`
	SourceURL string         `json:"source_url"`
	Entries   []franceEntry  `json:"entries"`
}

// At z6–11 the fills and labels are sufficient for discovery. Sending true
// parcel outlines as well nearly doubled the largest z10/z11 tiles.
const franceOutlineMinZoom = 12

// Match by INAO denomination, not department: departments can include other wine regions.
func franceMatches(entry aoc.FranceEntry, row map[string]string) bool {
	return row["type_prod"] == "Vins" && (entry.INAODenom == "" || entry.INAODenom == row["denom"])
}

func buildFrance(inao, out string) error {
	if inao == "" || out == "" {
		return fmt.Errorf("france: -inao and -out are required")
	}
	catalog, err := aoc.FranceCatalog()
	if err != nil {
		return err
	}
	byDenom := map[string][]*franceEntry{}
	index := franceIndex{Source: aoc.FranceBoundarySource, SourceFile: filepath.Base(inao), License: "Licence Ouverte"}
	for _, region := range catalog {
		r := franceRegion{ID: region.ID, Name: region.Name, SourceURL: region.SourceURL, Entries: make([]franceEntry, len(region.Entries))}
		for i, entry := range region.Entries {
			e := &r.Entries[i]
			*e = franceEntry{FranceEntry: entry, Region: r.ID}
			for _, id := range entry.INAOIDs {
				byDenom[id] = append(byDenom[id], e)
			}
		}
		index.Regions = append(index.Regions, r)
	}
	var matched []*franceEntry
	rows, attrs, err := shp.ReadAttrs(inao, func(row map[string]string) bool {
		for _, e := range byDenom[row["id_denom"]] {
			if franceMatches(e.FranceEntry, row) {
				matched = append(matched, e)
				return true
			}
		}
		return false
	})
	if err != nil {
		return err
	}
	shapes, err := shp.ReadShapes(inao, rows)
	if err != nil {
		return err
	}

	layers := &tiles.VectorLayers{PolyLayer: "areas", LineLayer: "outlines", PointLayer: "labels"}
	extent := geo.Empty()
	biggest := map[*franceEntry][]shp.Ring{}
	biggestArea := map[*franceEntry]float64{}
	seen := map[*franceEntry]map[string]bool{}
	propsByEntry := map[*franceEntry]map[string]interface{}{}
	// Several denominations share parcel geometry. Keep each commune's
	// features adjacent so gzip can reuse coordinates within its window.
	order := make([]int, len(rows))
	for i := range order {
		order[i] = i
	}
	sort.SliceStable(order, func(i, j int) bool {
		return attrs[order[i]]["insee"] < attrs[order[j]]["insee"]
	})
	for _, i := range order {
		rings := shapes[i]
		e := matched[i]
		box := lonLatBox(geo.RingsBounds(rings))
		polys := toWorld(rings)
		// An index-only match or a null shape is not a usable boundary.
		if len(polys) == 0 || !(box[0] >= -6 && box[1] >= 41 && box[2] <= 10 && box[3] <= 52 && box[0] < box[2] && box[1] < box[3]) {
			return fmt.Errorf("%s: unusable geometry at INAO row %d", e.ID, rows[i])
		}
		if seen[e] == nil {
			seen[e] = map[string]bool{}
		}
		seen[e][attrs[i]["id_denom"]] = true
		e.BoundaryRows++
		boxBounds := geo.Empty()
		if e.BBox != nil {
			lonLatBounds(*e.BBox, &boxBounds)
		}
		lonLatBounds(box, &boxBounds)
		bb := [4]float64{boxBounds.MinX, boxBounds.MinY, boxBounds.MaxX, boxBounds.MaxY}
		e.BBox = &bb
		lonLatBounds(box, &extent)
		if area := geo.Area(rings); area > biggestArea[e] {
			biggestArea[e], biggest[e] = area, rings
		}
		props := propsByEntry[e]
		if props == nil {
			props = franceTileProps(e)
			propsByEntry[e] = props
		}
		layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: polys, Props: props, MinZoom: 6})
		lines := worldLines(geo.Outline(rings))
		layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: lines, Props: props, MinZoom: franceOutlineMinZoom})
	}
	for _, r := range index.Regions {
		for i := range r.Entries {
			e := &r.Entries[i]
			for _, id := range e.INAOIDs {
				if !seen[e][id] {
					return fmt.Errorf("%s: missing expected INAO geometry %s", e.ID, id)
				}
			}
			if e.BBox == nil {
				continue
			}
			if biggest[e] == nil {
				return fmt.Errorf("%s: no polygon area for label", e.ID)
			}
			center := labelPoint(biggest[e], biggestArea[e]/1e4)
			e.Center = &center
			props := propsByEntry[e]
			// Angular bbox area is a picking tie-breaker, not a surface measurement.
			b := *e.BBox
			props["area"] = (b[2] - b[0]) * (b[3] - b[1])
			x, y := tiles.LonLatToWorld(center[0], center[1])
			layers.Points = append(layers.Points, tiles.PointFeature{Geom: orb.Point{x, y}, Props: props, MinZoom: 9})
		}
	}
	if err := os.MkdirAll(out, 0o755); err != nil {
		return err
	}
	stage, err := os.MkdirTemp(out, "france-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(stage)
	fields := map[string]string{"id": "String", "name": "String", "region": "String", "kind": "String", "grand_cru": "Boolean", "area": "Number"}
	if err := writeVector(stage, "france", "INAO (Licence Ouverte; reference boundaries) – "+index.SourceFile, layers, []map[string]interface{}{
		{"id": "areas", "fields": fields},
		{"id": "outlines", "fields": fields},
		{"id": "labels", "fields": fields},
	}, 6, 14, extent); err != nil {
		return err
	}
	if err := writeJSON(filepath.Join(stage, "france.json"), index); err != nil {
		return err
	}
	for _, name := range []string{"france.pmtiles", "france.json"} {
		if err := os.Rename(filepath.Join(stage, name), filepath.Join(out, name)); err != nil {
			return err
		}
	}
	return nil
}

func franceTileProps(e *franceEntry) map[string]interface{} {
	return map[string]interface{}{
		"id": e.ID, "region": e.Region, "name": e.Name, "kind": e.Kind,
		"grand_cru": e.Region == "alsace" && strings.HasPrefix(e.Name, "Alsace Grand Cru "),
	}
}
