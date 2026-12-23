package ign

import (
	"bytes"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"image/png"
)

// clearOutside makes the white that basemap.at paints beyond the Austrian
// border transparent, so the overview imagery shows there. It returns the tile
// unchanged when it has none and nil when nothing else is left (checked 2026-12-23).
// Only white connected to the tile edge counts: roofs and snow stay.
func clearOutside(body []byte) []byte {
	src, err := jpeg.Decode(bytes.NewReader(body))
	if err != nil {
		return body
	}
	b := src.Bounds()
	w, h := b.Dx(), b.Dy()
	img := image.NewNRGBA(image.Rect(0, 0, w, h))
	draw.Draw(img, img.Bounds(), src, b.Min, draw.Src)
	white := func(x, y int, least uint8) bool {
		c := img.NRGBAAt(x, y)
		return c.A != 0 && min(c.R, c.G, c.B) >= least
	}
	var queue []image.Point
	clear := func(x, y int, least uint8) {
		if x >= 0 && y >= 0 && x < w && y < h && white(x, y, least) {
			img.SetNRGBA(x, y, color.NRGBA{})
			queue = append(queue, image.Pt(x, y))
		}
	}
	for i := range w {
		clear(i, 0, 253)
		clear(i, h-1, 253)
	}
	for i := range h {
		clear(0, i, 253)
		clear(w-1, i, 253)
	}
	// JPEG noise along the border is a little darker than the flat white.
	for i := 0; i < len(queue); i++ {
		p := queue[i]
		clear(p.X-1, p.Y, 235)
		clear(p.X+1, p.Y, 235)
		clear(p.X, p.Y-1, 235)
		clear(p.X, p.Y+1, 235)
	}
	// The last pixel before the border is half white.
	for _, p := range queue {
		clear(p.X-1, p.Y, 0)
		clear(p.X+1, p.Y, 0)
		clear(p.X, p.Y-1, 0)
		clear(p.X, p.Y+1, 0)
	}
	switch {
	case len(queue) < 64: // a bright field at the edge, not the outside
		return body
	case len(queue) >= w*h-64:
		return nil
	}
	var out bytes.Buffer
	if png.Encode(&out, img) != nil {
		return body
	}
	return out.Bytes()
}
