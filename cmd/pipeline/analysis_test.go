package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/dem"
	"winemap/internal/tiles"
)

// goldenGrid is the elevation testdata/analysis-golden.json was rendered from by the live /tiles/slope and
// /tiles/aspect endpoints this command replaced. {170, 1335} is missing on purpose.
var goldenGrid = map[dem.Key]func(gi, gj int) int{
	{TX: 169, TY: 1336}: goldenBowls, // Côte de Nuits
	{TX: 170, TY: 1336}: goldenBowls,
	{TX: 169, TY: 1335}: goldenBowls,
	{TX: 168, TY: 1289}: func(_, _ int) int { return 1234 },                                 // northern Rhône, flat
	{TX: 154, TY: 1379}: func(gi, gj int) int { return 40*(gi%1000) - 13*(gj%1000) - 9000 }, // Champagne, steep plane below and above sea level
}

// goldenBowls has every slope class and direction, cliffs between bowls,
// roughness, level squares and missing cells.
func goldenBowls(gi, gj int) int {
	if gi%97 == 0 && gj%89 < 3 {
		return int(dem.NoData)
	}
	if (gi/400+gj/400)%5 == 0 {
		return 2500
	}
	u, v := gi%400-200, gj%400-200
	return (u*u+v*v)/14 + (gi*7+gj*13)%5 - 3000
}

func writeGoldenGrid(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for k, elevation := range goldenGrid {
		v := make([]int16, dem.Size*dem.Size)
		for i := range v {
			v[i] = int16(elevation(k.TX*dem.Size+i%dem.Size, k.TY*dem.Size-i/dem.Size))
		}
		if err := dem.WriteTile(dir, k, v); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func TestAnalysisMatchesTheLiveTiles(t *testing.T) {
	raw, err := os.ReadFile("testdata/analysis-golden.json")
	if err != nil {
		t.Fatal(err)
	}
	var golden []struct {
		Path string `json:"path"`
		PNG  []byte `json:"png"` // nil: no data there
	}
	if err := json.Unmarshal(raw, &golden); err != nil {
		t.Fatal(err)
	}
	store, err := dem.Open(writeGoldenGrid(t))
	if err != nil {
		t.Fatal(err)
	}
	for _, g := range golden {
		kind, address, _ := strings.Cut(strings.TrimPrefix(g.Path, "/tiles/"), "/")
		var tile tiles.Tile
		if _, err := fmt.Sscanf(address, "%d/%d/%d", &tile.Z, &tile.X, &tile.Y); err != nil {
			t.Fatalf("%s: %v", g.Path, err)
		}
		slope, aspect, err := renderAnalysis(store, tile)
		if err != nil {
			t.Fatal(err)
		}
		got := slope
		if kind == "aspect" {
			got = aspect
		}
		if (got == nil) != (g.PNG == nil) {
			t.Errorf("%s: %d bytes, the live tile had %d", g.Path, len(got), len(g.PNG))
		} else if got != nil && !bytes.Equal(rgba(t, got), rgba(t, g.PNG)) {
			t.Errorf("%s: pixels differ from the live tile", g.Path)
		}
	}
}

func TestBuildAnalysis(t *testing.T) {
	out := t.TempDir()
	grid := writeGoldenGrid(t)
	// A little of the Côte de Nuits, so that z16 stays small, with an empty margin in the east.
	bounds := [4]float64{4.95, 47.13, 4.99, 47.15}
	if err := buildAnalysis(grid, out, bounds); err != nil {
		t.Fatal(err)
	}
	store, err := dem.Open(grid)
	if err != nil {
		t.Fatal(err)
	}
	for k, name := range []string{"slope", "aspect"} {
		r, err := tiles.OpenReader(filepath.Join(out, name+".pmtiles"))
		if err != nil {
			t.Fatal(err)
		}
		defer r.Close()
		h := r.Header
		if h.TileType != pmtiles.Png || h.TileCompression != pmtiles.NoCompression || h.MinZoom != 10 || h.MaxZoom != 16 {
			t.Errorf("%s header: %+v", name, h)
		}
		stored := 0
		for z := uint8(10); z <= 16; z++ {
			x0, y0, x1, y1 := tiles.Range(z, bounds[0], bounds[1], bounds[2], bounds[3])
			for x := x0; x <= x1; x++ {
				for y := y0; y <= y1; y++ {
					var want [2][]byte
					if want[0], want[1], err = renderAnalysis(store, tiles.Tile{Z: z, X: x, Y: y}); err != nil {
						t.Fatal(err)
					}
					got, err := r.Get(z, x, y)
					if err != nil || !bytes.Equal(got, want[k]) {
						t.Fatalf("%s %d/%d/%d: %d bytes, want %d (%v)", name, z, x, y, len(got), len(want[k]), err)
					}
					if got != nil {
						stored++
					}
				}
			}
		}
		if stored == 0 || uint64(stored) != h.AddressedTilesCount {
			t.Errorf("%s: %d tiles found, header says %d", name, stored, h.AddressedTilesCount)
		}
	}
	if left, _ := filepath.Glob(filepath.Join(out, "tiles-*.bin")); len(left) > 0 {
		t.Errorf("spool files left: %v", left)
	}
}

func rgba(t *testing.T, data []byte) []byte {
	t.Helper()
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	b := img.Bounds()
	out := image.NewNRGBA(b)
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			out.SetNRGBA(x, y, color.NRGBAModel.Convert(img.At(x, y)).(color.NRGBA))
		}
	}
	return out.Pix
}
