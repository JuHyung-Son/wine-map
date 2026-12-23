package main

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"log"
	"math"
	"path/filepath"
	"runtime"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/dem"
	"winemap/internal/l93"
	"winemap/internal/tiles"
)

// analysisBounds is ANALYSIS_BOUNDS in web/src/map/style.ts: the map asks for no slope or aspect tile outside it.
var analysisBounds = [4]float64{3.25, 43.3, 6.1, 48.04}

const (
	analysisTile = 256
	// Coarser tiles than z10 would only show sampling noise; the map overzooms beyond z16.
	analysisMinZoom, analysisMaxZoom = 10, 16
)

// Slope classes in degrees (upper limit, exclusive). Flat ground stays clear so the imagery shows; steep slopes go warm.
var slopeLimits = []float64{2, 5, 10, 15, 25}

var slopePalette = color.Palette{
	color.NRGBA{},
	color.NRGBA{255, 237, 160, 170},
	color.NRGBA{254, 178, 76, 190},
	color.NRGBA{240, 59, 32, 200},
	color.NRGBA{165, 15, 21, 210},
	color.NRGBA{84, 39, 143, 215},
}

// Clear, then eight sectors clockwise from north. East and south-east (the Côte's exposure) are gold and orange.
var aspectPalette = color.Palette{
	color.NRGBA{},
	color.NRGBA{59, 111, 182, 190}, // N
	color.NRGBA{79, 163, 199, 190}, // NE
	color.NRGBA{242, 193, 78, 200}, // E
	color.NRGBA{240, 138, 60, 200}, // SE
	color.NRGBA{217, 83, 79, 190},  // S
	color.NRGBA{176, 90, 167, 190}, // SW
	color.NRGBA{106, 90, 205, 190}, // W
	color.NRGBA{74, 111, 165, 190}, // NW
}

func slopeClass(slope float64) uint8 {
	for i, limit := range slopeLimits {
		if slope < limit {
			return uint8(i)
		}
	}
	return uint8(len(slopeLimits))
}

func aspectClass(slope, aspect float64) uint8 {
	if slope < slopeLimits[0] || aspect < 0 {
		return 0
	}
	return 1 + uint8(math.Mod(aspect+22.5, 360)/45)
}

// renderAnalysis draws the slope and aspect PNGs of one web-mercator tile from the DEM cell under each pixel centre.
// Both are nil when the tile has no data. A few flat colours fit a palette, which is far smaller than RGBA.
func renderAnalysis(store *dem.Store, t tiles.Tile) (slopePNG, aspectPNG []byte, err error) {
	r := image.Rect(0, 0, analysisTile, analysisTile)
	slopes, aspects := image.NewPaletted(r, slopePalette), image.NewPaletted(r, aspectPalette)
	n := float64(uint32(1) << t.Z)
	found := false
	// The samples of the last row: from z14 on, neighbouring pixels share cells.
	type sample struct {
		gi, gj        int
		ok            bool
		slope, aspect uint8
	}
	var row [analysisTile]sample
	for py := 0; py < analysisTile; py++ {
		for px := 0; px < analysisTile; px++ {
			lon, lat := tiles.WorldToLonLat((float64(t.X)+(float64(px)+0.5)/analysisTile)/n, (float64(t.Y)+(float64(py)+0.5)/analysisTile)/n)
			x, y := l93.FromLonLat(lon, lat)
			gi, gj := int(math.Round(x/dem.Cell)), int(math.Round(y/dem.Cell))
			c := &row[px]
			if px > 0 && row[px-1].gi == gi && row[px-1].gj == gj {
				*c = row[px-1]
			} else if py == 0 || c.gi != gi || c.gj != gj {
				slope, aspect, ok := store.SlopeAspect(gi, gj)
				*c = sample{gi, gj, ok, slopeClass(slope), aspectClass(slope, aspect)}
			}
			if c.ok {
				found = true
				slopes.SetColorIndex(px, py, c.slope)
				aspects.SetColorIndex(px, py, c.aspect)
			}
		}
	}
	if !found {
		return nil, nil, nil
	}
	if slopePNG, err = encodeAnalysis(slopes); err != nil {
		return nil, nil, err
	}
	aspectPNG, err = encodeAnalysis(aspects)
	return slopePNG, aspectPNG, err
}

func encodeAnalysis(img image.Image) ([]byte, error) {
	var buf bytes.Buffer
	err := png.Encode(&buf, img) // BestCompression saves 2% and takes eight times as long
	return buf.Bytes(), err
}

// nearDEM reports whether a DEM file lies in the tile's Lambert-93 box, widened by one file (5 km), which is far more
// than the bend of a tile's edges.
func nearDEM(files map[dem.Key]bool, t tiles.Tile) bool {
	const side = dem.Cell * dem.Size
	n := float64(uint32(1) << t.Z)
	x0, y0, x1, y1 := math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for _, c := range [4][2]float64{{0, 0}, {1, 0}, {0, 1}, {1, 1}} {
		x, y := l93.FromLonLat(tiles.WorldToLonLat((float64(t.X)+c[0])/n, (float64(t.Y)+c[1])/n))
		x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x), max(y1, y)
	}
	for tx := int(math.Floor(x0/side)) - 1; tx <= int(math.Floor(x1/side))+1; tx++ {
		for ty := int(math.Ceil(y0/side)) - 1; ty <= int(math.Ceil(y1/side))+1; ty++ {
			if files[dem.Key{TX: tx, TY: ty}] {
				return true
			}
		}
	}
	return false
}

// buildAnalysis writes slope.pmtiles and aspect.pmtiles for the part of bounds the DEM covers.
func buildAnalysis(demDir, out string, bounds [4]float64) error {
	store, err := dem.Open(demDir)
	if err != nil {
		return err
	}
	files := map[dem.Key]bool{}
	for _, k := range store.Keys() {
		files[k] = true
	}
	if len(files) == 0 {
		return fmt.Errorf("no DEM tiles in %s", demDir)
	}
	var ids []uint64
	for z := uint8(analysisMinZoom); z <= analysisMaxZoom; z++ {
		x0, y0, x1, y1 := tiles.Range(z, bounds[0], bounds[1], bounds[2], bounds[3])
		for x := x0; x <= x1; x++ {
			for y := y0; y <= y1; y++ {
				if nearDEM(files, tiles.Tile{Z: z, X: x, Y: y}) {
					ids = append(ids, pmtiles.ZxyToID(z, x, y))
				}
			}
		}
	}
	// PMTiles order: neighbours share DEM files, and end up next to each other in the archive.
	slices.Sort(ids)

	names := [2]string{"slope", "aspect"}
	var writers [2]*tiles.Writer
	for i, name := range names {
		w, err := tiles.NewWriter(out, pmtiles.Png, pmtiles.NoCompression)
		if err != nil {
			return err
		}
		w.Bounds = bounds
		w.Center = [3]float64{(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2, analysisMinZoom}
		w.Metadata = map[string]interface{}{"name": name, "type": "overlay", "format": "png", "attribution": "IGN RGE ALTI"}
		writers[i] = w
	}

	stores := make([]*dem.Store, runtime.NumCPU())
	for i := range stores {
		if stores[i], err = dem.Open(demDir); err != nil {
			return err
		}
		stores[i].Cap = 24
	}
	const batch, run = 8192, 32
	start := time.Now()
	for from := 0; from < len(ids); from += batch {
		part := ids[from:min(from+batch, len(ids))]
		rendered := make([][2][]byte, len(part))
		errs := make([]error, len(stores))
		var next atomic.Int64
		var wg sync.WaitGroup
		for w := range stores {
			wg.Add(1)
			go func() {
				defer wg.Done()
				for {
					first := int(next.Add(run)) - run
					if first >= len(part) {
						return
					}
					for i := first; i < min(first+run, len(part)); i++ {
						z, x, y := pmtiles.IDToZxy(part[i])
						if rendered[i][0], rendered[i][1], errs[w] = renderAnalysis(stores[w], tiles.Tile{Z: z, X: x, Y: y}); errs[w] != nil {
							return
						}
					}
				}
			}()
		}
		wg.Wait()
		for _, err := range errs {
			if err != nil {
				return err
			}
		}
		for i, id := range part {
			z, x, y := pmtiles.IDToZxy(id)
			for k, w := range writers {
				if err := w.Add(tiles.Tile{Z: z, X: x, Y: y}, rendered[i][k]); err != nil {
					return err
				}
			}
		}
		log.Printf("analysis %d/%d candidates, %d tiles, %s", from+len(part), len(ids), writers[0].Count(), time.Since(start).Round(time.Second))
	}
	for i, w := range writers {
		path := filepath.Join(out, names[i]+".pmtiles")
		if err := w.Finish(path); err != nil {
			return err
		}
		log.Printf("%s: %d tiles", path, w.Count())
	}
	return nil
}
