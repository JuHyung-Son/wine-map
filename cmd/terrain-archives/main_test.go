package main

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"math"
	"os"
	"path/filepath"
	"testing"

	"winemap/internal/tiles"
)

func TestPrioratPNG(t *testing.T) {
	for _, tc := range []struct {
		size   int
		rgb    color.RGBA
		metres float64
	}{
		{512, color.RGBA{1, 144, 100, 255}, 250}, // 102500 decimetres above -10000 m
		{512, color.RGBA{1, 134, 159, 255}, -0.1},
		{256, color.RGBA{129, 44, 128, 255}, 300.5},
	} {
		im := image.NewRGBA(image.Rect(0, 0, tc.size, tc.size))
		im.SetRGBA(tc.size-1, tc.size-1, tc.rgb)
		data, err := prioratPNG(im)
		if err != nil {
			t.Fatal(err)
		}
		values, size, err := tiles.DecodeTerrarium(data)
		if err != nil || size != 512 {
			t.Fatalf("size %d: %v", size, err)
		}
		for i := 0; i < 512/tc.size; i++ {
			got := values[len(values)-1-i]
			if math.Abs(float64(got)-tc.metres) > .004 {
				t.Errorf("got %.3f m, want %.3f", got, tc.metres)
			}
		}
	}
}

func TestItalyWindows(t *testing.T) {
	a := archives["italy"]
	detail := box{7.63, 44.29, 8.33, 44.94}
	list := addresses(a, []box{detail, detail})
	counts := map[uint8]int{}
	for _, tile := range list {
		counts[tile.Z]++
	}
	for z := uint8(5); z <= 14; z++ {
		b := a.bounds
		if z > 10 {
			b = detail
		}
		x0, y0, x1, y1 := tiles.Range(z, b[0], b[1], b[2], b[3])
		if counts[z] != int((x1-x0+1)*(y1-y0+1)) {
			t.Errorf("incomplete or repeated tiles at z%d", z)
		}
	}
}

func TestRepackAVA(t *testing.T) {
	t.Chdir(t.TempDir())
	for _, dir := range []string{cache, ".data/build"} {
		if err := os.MkdirAll(dir, 0755); err != nil {
			t.Fatal(err)
		}
	}
	const meta = `{"regions":{"napa":{"bounds":[-122.4,38.5,-122.39999,38.50001],"tiles":9}}}`
	if err := os.WriteFile(".data/build/ava-elevation.json", []byte(meta), 0644); err != nil {
		t.Fatal(err)
	}
	_, list, err := plan("napa")
	if err != nil {
		t.Fatal(err)
	}
	data, err := tiles.EncodeTerrariumFast(make([]float32, 512*512), 512)
	if err != nil {
		t.Fatal(err)
	}
	var path string
	for _, tile := range list {
		path = fmt.Sprintf(".data/build/ava-terrain/napa/%d/%d/%d.png", tile.Z, tile.X, tile.Y)
		if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, data, 0644); err != nil {
			t.Fatal(err)
		}
	}
	if err := build("napa"); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(path); err != nil {
		t.Fatal(err)
	}
	if err := build("napa"); err == nil {
		t.Fatal("accepted incomplete AVA input")
	}
	r, err := tiles.OpenReader(".data/build/ava-terrain-napa.pmtiles")
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	for _, tile := range list {
		got, err := r.Get(tile.Z, tile.X, tile.Y)
		if err != nil || !bytes.Equal(got, data) {
			t.Fatalf("lost original %v: %v", tile, err)
		}
	}
}
