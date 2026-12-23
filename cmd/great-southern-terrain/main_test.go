package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"winemap/internal/tiles"
)

func TestDespike(t *testing.T) {
	// A 30° slope at z12, 33 m cells, by Somerset West.
	tile := tiles.Tile{Z: 12, X: 2262, Y: 2460}
	slope := func(x int) int { return 200 + 18*x }
	render := func(at func(x, y int) int) []byte {
		img := image.NewNRGBA(image.Rect(0, 0, 256, 256))
		for y := range 256 {
			for x := range 256 {
				v := at(x, y) + 32768
				img.SetNRGBA(x, y, color.NRGBA{R: uint8(v >> 8), G: uint8(v), A: 255})
			}
		}
		var b bytes.Buffer
		if err := png.Encode(&b, img); err != nil {
			t.Fatal(err)
		}
		return b.Bytes()
	}
	clean := render(func(x, _ int) int { return slope(x) })
	broken := render(func(x, y int) int {
		switch {
		case x == 100 && y == 100: // needle
			return 15867
		case y == 200 || y == 201: // trench
			return -10680
		}
		return slope(x)
	})

	if got, err := despike(clean, tile); err != nil || !bytes.Equal(got, clean) {
		t.Fatalf("clean tile changed: %v", err)
	}
	if got, err := despike(broken, tiles.Tile{Z: 13, X: 4524, Y: 4920}); err != nil || !bytes.Equal(got, broken) {
		t.Fatalf("z13 changed: %v", err)
	}
	got, err := despike(broken, tile)
	if err != nil {
		t.Fatal(err)
	}
	img, err := png.Decode(bytes.NewReader(got))
	if err != nil {
		t.Fatal(err)
	}
	for y := range 256 {
		for x := range 256 {
			r, g, _, _ := img.At(x, y).RGBA()
			h := int(r>>8)*256 + int(g>>8) - 32768
			if h < slope(x)-100 || h > slope(x)+100 {
				t.Fatalf("(%d,%d): %d m, want about %d", x, y, h, slope(x))
			}
		}
	}
}

func TestDetailWindows(t *testing.T) {
	path := filepath.Join(t.TempDir(), "areas.geojson")
	const areas = `{"type":"FeatureCollection","features":[
		{"type":"Feature","properties":{},"geometry":{"type":"MultiPolygon","coordinates":[[[[-100,40],[-99.9,40],[-99.9,40.1],[-100,40]]],[[[-80,30],[-79.9,30],[-79.9,30.1],[-80,30]]]]}},
		{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-156,20],[-155.9,20],[-155.9,20.1],[-156,20]]]}}]}`
	if err := os.WriteFile(path, []byte(areas), 0644); err != nil {
		t.Fatal(err)
	}
	conus := [4]float64{-125, 24.5, -66.9, 49.4}
	windows, err := polygonBoxes(path, conus)
	if err != nil {
		t.Fatal(err)
	}
	if len(windows) != 2 { // Hawaii is outside the archive
		t.Fatalf("windows %v", windows)
	}
	list := addressList(conus, 10, windows, false)
	counts, seen := map[uint8]int{}, map[tiles.Tile]bool{}
	for _, tile := range list {
		if seen[tile] {
			t.Fatalf("%v listed twice", tile)
		}
		seen[tile] = true
		counts[tile.Z]++
	}
	x0, y0, x1, y1 := tiles.Range(9, conus[0], conus[1], conus[2], conus[3])
	if want := int((x1 - x0 + 1) * (y1 - y0 + 1)); counts[9] != want || counts[10] == 0 || counts[10] > 18 {
		t.Fatalf("z9 %d (want %d), z10 %d", counts[9], want, counts[10])
	}
	x, y, _, _ := tiles.Range(10, -99.95, 40.05, -99.95, 40.05)
	if !seen[tiles.Tile{Z: 10, X: x, Y: y}] {
		t.Fatal("z10 tile over the first area is missing")
	}
}

func TestWholeParents(t *testing.T) {
	listed := map[tiles.Tile]bool{}
	list := addressList([4]float64{-2.07, 41.40, 9.60, 49.42}, 8, nil, true)
	for _, tile := range list {
		listed[tile] = true
	}
	for _, tile := range list {
		if tile.Z == 5 {
			continue
		}
		for i := range uint32(4) {
			if sibling := (tiles.Tile{Z: tile.Z, X: tile.X&^1 + i%2, Y: tile.Y&^1 + i/2}); !listed[sibling] {
				t.Fatalf("%v lacks sibling %v", tile, sibling)
			}
		}
	}
}
