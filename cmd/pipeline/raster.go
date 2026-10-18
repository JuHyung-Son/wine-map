package main

import (
	"math"

	"winemap/internal/geo"
	"winemap/internal/shp"
)

// rasterCell is the cell size (m) of the overlap rasters.
const rasterCell = 10.0

const chunkBits = 8
const chunkSize = 1 << chunkBits

// raster is a sparse grid of int16 values (0 = empty) in Lambert-93 cells
// of rasterCell metres, stored in 256x256 chunks.
type raster struct {
	chunks map[[2]int32]*[chunkSize * chunkSize]int16
}

func newRaster() *raster {
	return &raster{chunks: map[[2]int32]*[chunkSize * chunkSize]int16{}}
}

func chunkOf(i, j int) ([2]int32, int) {
	ci, cj := i>>chunkBits, j>>chunkBits
	return [2]int32{int32(ci), int32(cj)}, (j-cj<<chunkBits)<<chunkBits | (i - ci<<chunkBits)
}

func (r *raster) set(i, j int, v int16) {
	k, o := chunkOf(i, j)
	c := r.chunks[k]
	if c == nil {
		c = new([chunkSize * chunkSize]int16)
		r.chunks[k] = c
	}
	c[o] = v
}

func (r *raster) get(i, j int) int16 {
	k, o := chunkOf(i, j)
	if c := r.chunks[k]; c != nil {
		return c[o]
	}
	return 0
}

// hasChunk reports whether any value was written in the cell's chunk.
func (r *raster) hasChunk(i, j int) bool {
	k, _ := chunkOf(i, j)
	return r.chunks[k] != nil
}

// eachCell calls fn for every raster cell whose centre is inside rings
// (even-odd), limited to rows [j0, j1] when lim is true.
func eachCell(rings []shp.Ring, fn func(i, j int)) {
	b := geo.RingsBounds(rings)
	j0 := int(math.Ceil(b.MinY/rasterCell - 0.5))
	j1 := int(math.Floor(b.MaxY/rasterCell - 0.5))
	buf := make([]float64, 0, 64)
	for j := j0; j <= j1; j++ {
		y := (float64(j) + 0.5) * rasterCell
		xs := geo.Spans(rings, y, buf)
		buf = xs
		for k := 0; k+1 < len(xs); k += 2 {
			i0 := int(math.Ceil(xs[k]/rasterCell - 0.5))
			i1 := int(math.Floor(xs[k+1]/rasterCell - 0.5))
			for i := i0; i <= i1; i++ {
				fn(i, j)
			}
		}
	}
}
