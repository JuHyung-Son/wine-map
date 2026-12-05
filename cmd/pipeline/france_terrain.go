package main

import (
	"encoding/json"
	"fmt"
	"math"
	"os"
	"path/filepath"

	"winemap/internal/dem"
	"winemap/internal/geo"
	"winemap/internal/l93"
)

// franceTerrainProbes are points that must have IGN elevation in the
// region's converted DEM, so a missing or misplaced department archive
// fails the build instead of being smoothed over by the gap fill.
var franceTerrainProbes = map[string][][2]float64{
	"beaujolais": {{4.70, 46.19}},                                                // Fleurie / Moulin-à-Vent
	"champagne":  {{4.03, 49.15}, {4.38, 48.15}},                                 // Montagne de Reims, Côte des Bar
	"alsace":     {{7.30, 48.10}, {7.18, 47.90}},                                 // Kaefferkopf, Rangen side
	"jura":       {{5.77, 46.90}, {5.62, 46.76}},                                 // Arbois, Château-Chalon
	"savoie":     {{5.96, 45.51}, {5.80, 45.74}},                                 // Apremont, Jongieux
	"languedoc":  {{3.85, 43.78}, {3.51, 43.70}},                                 // Pic Saint-Loup, Montpeyroux
	"roussillon": {{2.60, 42.81}, {3.12, 42.48}},                                 // Maury, Banyuls
	"provence":   {{5.65, 43.48}, {5.76, 43.17}},                                 // Sainte-Victoire, Bandol
	"loire":      {{2.83, 47.33}, {0.80, 47.42}, {-0.66, 47.38}, {-1.30, 47.11}}, // Sancerre, Vouvray, Savennières, Muscadet
	"sud-ouest":  {{1.25, 44.47}, {-0.12, 43.55}, {-0.42, 43.27}},                // Cahors, Madiran, Jurançon
	"corse":      {{9.36, 42.70}, {8.80, 41.95}, {8.98, 41.62}},                  // Patrimonio, Ajaccio, Sartène
}

// regionTerrainBoxes lists the lon/lat boxes that receive z12–13 detail:
// INAO appellations of france.json, or the Champagne cadastral communes.
func regionTerrainBoxes(region, franceIndex, champagneIndex string) ([][4]float64, error) {
	var boxes [][4]float64
	if region == "champagne" {
		raw, err := os.ReadFile(champagneIndex)
		if err != nil {
			return nil, err
		}
		var idx struct {
			Communes []struct {
				BBox *[4]float64 `json:"bbox"`
			} `json:"communes"`
		}
		if err := json.Unmarshal(raw, &idx); err != nil {
			return nil, fmt.Errorf("%s: %w", champagneIndex, err)
		}
		for _, c := range idx.Communes {
			if c.BBox != nil {
				boxes = append(boxes, *c.BBox)
			}
		}
		return boxes, nil
	}
	raw, err := os.ReadFile(franceIndex)
	if err != nil {
		return nil, err
	}
	var idx struct {
		Regions []struct {
			ID      string `json:"id"`
			Entries []struct {
				BBox *[4]float64 `json:"bbox"`
			} `json:"entries"`
		} `json:"regions"`
	}
	if err := json.Unmarshal(raw, &idx); err != nil {
		return nil, fmt.Errorf("%s: %w", franceIndex, err)
	}
	for _, r := range idx.Regions {
		if r.ID != region {
			continue
		}
		for _, e := range r.Entries {
			if e.BBox != nil {
				boxes = append(boxes, *e.BBox)
			}
		}
	}
	return boxes, nil
}

// buildFranceTerrain writes <out>/france-terrain/<region>.pmtiles from a
// separately converted IGN RGE ALTI 5 m directory, leaving terrain.pmtiles
// and bordeaux-terrain.pmtiles untouched. Like Bordeaux it is display
// terrain only: no statistics, slope/aspect tiles or profiles.
func buildFranceTerrain(region, demDir, franceIndex, champagneIndex, landPath, out string) error {
	probes, ok := franceTerrainProbes[region]
	if !ok {
		return fmt.Errorf("france-terrain: unsupported region %q", region)
	}
	store, err := dem.Open(demDir)
	if err != nil {
		return err
	}
	for _, p := range probes {
		x, y := l93.FromLonLat(p[0], p[1])
		if _, ok := store.Elevation(x, y); !ok {
			return fmt.Errorf("france-terrain %s: no DEM at %.3f,%.3f in %s", region, p[0], p[1], demDir)
		}
	}
	boxes, err := regionTerrainBoxes(region, franceIndex, champagneIndex)
	if err != nil {
		return err
	}
	if len(boxes) == 0 {
		return fmt.Errorf("france-terrain %s: no appellation bounds", region)
	}
	bounds := geo.Empty()
	var detail []geo.Bounds
	for _, bb := range boxes {
		lonLatBounds(bb, &bounds)
		detail = append(detail, geo.Bounds{MinX: bb[0] - .04, MinY: bb[1] - .03, MaxX: bb[2] + .04, MaxY: bb[3] + .03})
	}
	var sea func(lon, lat float64) bool
	if landPath != "" {
		pad := 0.1
		mask, err := loadLandMask(landPath, geo.Bounds{MinX: bounds.MinX - pad, MinY: bounds.MinY - pad, MaxX: bounds.MaxX + pad, MaxY: bounds.MaxY + pad}, 0.001)
		if err != nil {
			return err
		}
		sea = mask.Sea
	}
	dir := filepath.Join(out, "france-terrain")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	return buildTerrainSea(demDir, bounds, detail, filepath.Join(dir, region+".pmtiles"), sea)
}

// landMask is a lon/lat raster of coastline polygons (Natural Earth land).
// IGN RGE ALTI leaves most open sea without data; the gap fill would raise
// it towards the coast (to ~130 m off Cap Corse), so sea pixels are pinned
// to 0 m. Land without DEM (Spain, Switzerland, Germany) is still filled.
type landMask struct {
	b    geo.Bounds
	step float64
	w, h int
	land []bool
}

func loadLandMask(path string, b geo.Bounds, step float64) (*landMask, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var fc struct {
		Features []struct {
			Geometry struct {
				Type        string          `json:"type"`
				Coordinates json.RawMessage `json:"coordinates"`
			} `json:"geometry"`
		} `json:"features"`
	}
	if err := json.Unmarshal(raw, &fc); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	var rings []geo.Ring
	add := func(poly [][][2]float64) {
		for _, r := range poly {
			ring := make(geo.Ring, len(r))
			for i, p := range r {
				ring[i] = geo.Pt{X: p[0], Y: p[1]}
			}
			if geo.RingsBounds([]geo.Ring{ring}).Intersects(b) {
				rings = append(rings, ring)
			}
		}
	}
	for _, f := range fc.Features {
		switch f.Geometry.Type {
		case "Polygon":
			var poly [][][2]float64
			if err := json.Unmarshal(f.Geometry.Coordinates, &poly); err != nil {
				return nil, err
			}
			add(poly)
		case "MultiPolygon":
			var polys [][][][2]float64
			if err := json.Unmarshal(f.Geometry.Coordinates, &polys); err != nil {
				return nil, err
			}
			for _, poly := range polys {
				add(poly)
			}
		}
	}
	if len(rings) == 0 {
		return nil, fmt.Errorf("%s: no land polygons near %v", path, b)
	}
	m := &landMask{b: b, step: step}
	m.w = int(math.Ceil((b.MaxX - b.MinX) / step))
	m.h = int(math.Ceil((b.MaxY - b.MinY) / step))
	m.land = make([]bool, m.w*m.h)
	var buf []float64
	for r := 0; r < m.h; r++ {
		y := b.MinY + (float64(r)+0.5)*step
		buf = geo.Spans(rings, y, buf)
		for i := 0; i+1 < len(buf); i += 2 {
			c0 := int(math.Ceil((buf[i]-b.MinX)/step - 0.5))
			c1 := int(math.Floor((buf[i+1]-b.MinX)/step - 0.5))
			for c := max(c0, 0); c <= min(c1, m.w-1); c++ {
				m.land[r*m.w+c] = true
			}
		}
	}
	return m, nil
}

// Sea reports whether lon/lat is open water; outside the raster it is land.
func (m *landMask) Sea(lon, lat float64) bool {
	c := int((lon - m.b.MinX) / m.step)
	r := int((lat - m.b.MinY) / m.step)
	if c < 0 || r < 0 || c >= m.w || r >= m.h {
		return false
	}
	return !m.land[r*m.w+c]
}
