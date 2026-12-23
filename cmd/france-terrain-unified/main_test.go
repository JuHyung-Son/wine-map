package main

import (
	"math"
	"path/filepath"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

func write(t *testing.T, path string, px int, list []tiles.Tile, height func(t tiles.Tile, x, y int) float32) {
	t.Helper()
	w, err := tiles.NewWriter(t.TempDir(), pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		t.Fatal(err)
	}
	for _, tile := range list {
		v := make([]float32, px*px)
		for i := range v {
			v[i] = height(tile, i%px, i/px)
		}
		data, err := tiles.EncodeTerrariumFast(v, px)
		if err != nil {
			t.Fatal(err)
		}
		if err := w.Add(tile, data); err != nil {
			t.Fatal(err)
		}
	}
	if err := w.Finish(path); err != nil {
		t.Fatal(err)
	}
}

// One z11 tile of overview at 100 m (sea floor in one corner), a real and an invented detail tile.
func TestDetailJoinsTheOverviewWithoutASeam(t *testing.T) {
	old := bounds
	t.Cleanup(func() { bounds = old })
	bounds = [4]float64{1.10, 44.95, 1.11, 44.96}

	var base []tiles.Tile
	for z := uint8(5); z <= overviewMax; z++ {
		x0, y0, x1, y1 := tiles.Range(z, -.01, bounds[1], bounds[2], bounds[3]) // both sides of 0°, which the low zooms touch
		for x := 2 * x0; x <= 2*x1+1; x++ {
			for y := 2 * y0; y <= 2*y1+1; y++ {
				base = append(base, tiles.Tile{Z: z + 1, X: x, Y: y})
			}
		}
	}
	x, y, _, _ := tiles.Range(12, bounds[0], bounds[1], bounds[2], bounds[3])
	x, y = x&^1, y&^1
	real, invented := tiles.Tile{Z: 12, X: x, Y: y}, tiles.Tile{Z: 12, X: x + 1, Y: y}
	dir := t.TempDir()
	basePath, detailPath, out := filepath.Join(dir, "base.pmtiles"), filepath.Join(dir, "detail.pmtiles"), filepath.Join(dir, "out.pmtiles")
	write(t, basePath, 256, base, func(tile tiles.Tile, px, py int) float32 {
		if tile.Z == 12 && tile.X == x+1 && tile.Y == y+1 {
			return -50
		}
		return 100
	})
	write(t, detailPath, size, []tiles.Tile{real, invented}, func(tile tiles.Tile, _, _ int) float32 {
		if tile == invented {
			return 700
		}
		return 110
	})
	if err := run(basePath, detailPath, detailPath); err == nil {
		t.Fatal("overwrote its own input")
	}
	if err := run(basePath, detailPath, out); err != nil {
		t.Fatal(err)
	}
	if err := checkSeams(detailPath); err == nil {
		t.Error("missed the 590 m step between the two detail tiles")
	}
	r, err := tiles.OpenReader(out)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	if data, _ := r.Get(invented.Z, invented.X, invented.Y); data != nil {
		t.Error("kept a detail tile 600 m off the overview")
	}
	near := func(what string, got, want float32) {
		if math.Abs(float64(got-want)) > .06 {
			t.Errorf("%s = %.2f m, want %.2f", what, got, want)
		}
	}
	v, err := read(r, real, size)
	if err != nil {
		t.Fatal(err)
	}
	near("detail inside", v[size/2*size+size/2], 110)
	for i := range size - 8 { // the last rows blend with the sea corner
		near("left edge", v[i*size], 100)
		near("right edge", v[i*size+size-1], 100)
		near("top edge", v[i], 100)
	}
	o, err := read(r, tiles.Tile{Z: 11, X: x / 2, Y: y / 2}, size)
	if err != nil {
		t.Fatal(err)
	}
	near("overview", o[0], 100)
	near("sea", o[size*size-1], 0)
}

// A slope of 6 m per pixel whose two columns at 0° are pulled apart, as in Mapzen.
func TestMeridianKeepsItsSlope(t *testing.T) {
	west, east := tiles.Tile{Z: 11, X: 1023, Y: 750}, tiles.Tile{Z: 11, X: 1024, Y: 750}
	var base []tiles.Tile
	for x := 2 * west.X; x <= 2*east.X+1; x++ {
		base = append(base, tiles.Tile{Z: 12, X: x, Y: 1500}, tiles.Tile{Z: 12, X: x, Y: 1501})
	}
	path := filepath.Join(t.TempDir(), "base.pmtiles")
	write(t, path, 256, base, func(tile tiles.Tile, x, _ int) float32 {
		column := (int(tile.X)-2048)*256 + x
		h := 5000 + 6*float32(column)
		switch column {
		case -1:
			return h - 2
		case 0:
			return h + 2
		}
		return h
	})
	r, err := tiles.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	b := &builder{base: r}
	l, err := b.overview(west)
	if err != nil {
		t.Fatal(err)
	}
	e, err := b.overview(east)
	if err != nil {
		t.Fatal(err)
	}
	for _, y := range []int{0, 300, size - 1} {
		row := y * size
		for i, got := range []float32{l[row+size-1] - l[row+size-2], e[row] - l[row+size-1], e[row+1] - e[row]} {
			if math.Abs(float64(got-6)) > .1 {
				t.Errorf("row %d step %d = %.2f m, want 6", y, i, got)
			}
		}
	}
}
