package main

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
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
