package tiles

import (
	"bytes"
	"image"
	"image/png"
	"math"
	"runtime"
	"sync"
)

// TerrainSize is the terrain tile size in pixels (MapLibre tileSize 512).
const TerrainSize = 512

// Elevation samples metres at a lon/lat; ok=false where there is no data.
type Elevation func(lon, lat float64) (float64, bool)

// Mosaic is a single-zoom elevation raster aligned to the tile grid.
type Mosaic struct {
	Z      uint8
	X0, Y0 uint32 // first tile
	TW, TH int    // tiles
	W, H   int    // pixels
	V      []float32
}

const noData = float32(-1e9)

// NewMosaic samples the tile range at zoom z with super sampling ss×ss per
// pixel, in parallel.
func NewMosaic(z uint8, x0, y0, x1, y1 uint32, ss int, el func(worker int) Elevation) *Mosaic {
	m := &Mosaic{Z: z, X0: x0, Y0: y0, TW: int(x1-x0) + 1, TH: int(y1-y0) + 1}
	m.W, m.H = m.TW*TerrainSize, m.TH*TerrainSize
	m.V = make([]float32, m.W*m.H)
	n := float64(uint32(1) << z)
	workers := runtime.NumCPU()
	var wg sync.WaitGroup
	rows := make(chan int, m.H)
	for r := 0; r < m.H; r++ {
		rows <- r
	}
	close(rows)
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func(w int) {
			defer wg.Done()
			sample := el(w)
			for r := range rows {
				for c := 0; c < m.W; c++ {
					sum, cnt := 0.0, 0
					for sy := 0; sy < ss; sy++ {
						for sx := 0; sx < ss; sx++ {
							wx := (float64(x0) + (float64(c)+(float64(sx)+0.5)/float64(ss))/TerrainSize) / n
							wy := (float64(y0) + (float64(r)+(float64(sy)+0.5)/float64(ss))/TerrainSize) / n
							lon, lat := WorldToLonLat(wx, wy)
							if v, ok := sample(lon, lat); ok {
								sum += v
								cnt++
							}
						}
					}
					if cnt > 0 {
						m.V[r*m.W+c] = float32(sum / float64(cnt))
					} else {
						m.V[r*m.W+c] = noData
					}
				}
			}
		}(w)
	}
	wg.Wait()
	return m
}

// NewMosaicSerial samples a single tile in the calling goroutine; pixels
// without data take the bilinear value of fallback.
func NewMosaicSerial(z uint8, x, y uint32, ss int, sample Elevation, fallback *Mosaic) *Mosaic {
	m := &Mosaic{Z: z, X0: x, Y0: y, TW: 1, TH: 1, W: TerrainSize, H: TerrainSize}
	m.V = make([]float32, TerrainSize*TerrainSize)
	n := float64(uint32(1) << z)
	for r := 0; r < TerrainSize; r++ {
		for c := 0; c < TerrainSize; c++ {
			sum, cnt := 0.0, 0
			for sy := 0; sy < ss; sy++ {
				for sx := 0; sx < ss; sx++ {
					wx := (float64(x) + (float64(c)+(float64(sx)+0.5)/float64(ss))/TerrainSize) / n
					wy := (float64(y) + (float64(r)+(float64(sy)+0.5)/float64(ss))/TerrainSize) / n
					lon, lat := WorldToLonLat(wx, wy)
					if v, ok := sample(lon, lat); ok {
						sum += v
						cnt++
					}
				}
			}
			if cnt > 0 {
				m.V[r*TerrainSize+c] = float32(sum / float64(cnt))
			} else {
				wx := (float64(x) + (float64(c)+0.5)/TerrainSize) / n
				wy := (float64(y) + (float64(r)+0.5)/TerrainSize) / n
				m.V[r*TerrainSize+c] = fallback.At(wx, wy)
			}
		}
	}
	return m
}

// Fill replaces missing pixels with a smooth push-pull interpolation so the
// terrain has no cliffs where the source DEM ends.
func (m *Mosaic) Fill() {
	m.V = pushPull(m.V, m.W, m.H)
}

func pushPull(v []float32, w, h int) []float32 {
	missing := false
	for _, x := range v {
		if x == noData {
			missing = true
			break
		}
	}
	if !missing || w <= 1 && h <= 1 {
		for i := range v {
			if v[i] == noData {
				v[i] = 0
			}
		}
		return v
	}
	cw, ch := (w+1)/2, (h+1)/2
	coarse := make([]float32, cw*ch)
	for y := 0; y < ch; y++ {
		for x := 0; x < cw; x++ {
			sum, cnt := float32(0), 0
			for dy := 0; dy < 2; dy++ {
				for dx := 0; dx < 2; dx++ {
					xx, yy := 2*x+dx, 2*y+dy
					if xx < w && yy < h && v[yy*w+xx] != noData {
						sum += v[yy*w+xx]
						cnt++
					}
				}
			}
			if cnt > 0 {
				coarse[y*cw+x] = sum / float32(cnt)
			} else {
				coarse[y*cw+x] = noData
			}
		}
	}
	coarse = pushPull(coarse, cw, ch)
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			if v[y*w+x] == noData {
				v[y*w+x] = bilinear(coarse, cw, ch, (float64(x)+0.5)/2-0.5, (float64(y)+0.5)/2-0.5)
			}
		}
	}
	return v
}

func bilinear(v []float32, w, h int, x, y float64) float32 {
	x = math.Max(0, math.Min(float64(w-1), x))
	y = math.Max(0, math.Min(float64(h-1), y))
	x0, y0 := int(x), int(y)
	x1, y1 := min(x0+1, w-1), min(y0+1, h-1)
	fx, fy := float32(x-float64(x0)), float32(y-float64(y0))
	a := v[y0*w+x0]*(1-fx) + v[y0*w+x1]*fx
	b := v[y1*w+x0]*(1-fx) + v[y1*w+x1]*fx
	return a*(1-fy) + b*fy
}

// Downsample halves the mosaic (one zoom level up), aligned to even tiles.
func (m *Mosaic) Downsample() *Mosaic {
	x0, y0 := m.X0/2, m.Y0/2
	x1, y1 := (m.X0+uint32(m.TW)-1)/2, (m.Y0+uint32(m.TH)-1)/2
	o := &Mosaic{Z: m.Z - 1, X0: x0, Y0: y0, TW: int(x1-x0) + 1, TH: int(y1-y0) + 1}
	o.W, o.H = o.TW*TerrainSize, o.TH*TerrainSize
	o.V = make([]float32, o.W*o.H)
	offX := int(m.X0-2*x0) * TerrainSize
	offY := int(m.Y0-2*y0) * TerrainSize
	for y := 0; y < o.H; y++ {
		for x := 0; x < o.W; x++ {
			sum, cnt := float32(0), 0
			for dy := 0; dy < 2; dy++ {
				for dx := 0; dx < 2; dx++ {
					sx, sy := 2*x+dx-offX, 2*y+dy-offY
					if sx >= 0 && sy >= 0 && sx < m.W && sy < m.H {
						sum += m.V[sy*m.W+sx]
						cnt++
					}
				}
			}
			if cnt > 0 {
				o.V[y*o.W+x] = sum / float32(cnt)
			} else {
				o.V[y*o.W+x] = noData
			}
		}
	}
	o.Fill()
	return o
}

// At returns the bilinear elevation at a world coordinate.
func (m *Mosaic) At(wx, wy float64) float32 {
	n := float64(uint32(1) << m.Z)
	x := (wx*n-float64(m.X0))*TerrainSize - 0.5
	y := (wy*n-float64(m.Y0))*TerrainSize - 0.5
	return bilinear(m.V, m.W, m.H, x, y)
}

// Tile extracts one tile's pixels.
func (m *Mosaic) Tile(x, y uint32) []float32 {
	out := make([]float32, TerrainSize*TerrainSize)
	ox := int(x-m.X0) * TerrainSize
	oy := int(y-m.Y0) * TerrainSize
	for r := 0; r < TerrainSize; r++ {
		copy(out[r*TerrainSize:(r+1)*TerrainSize], m.V[(oy+r)*m.W+ox:(oy+r)*m.W+ox+TerrainSize])
	}
	return out
}

// EncodeTerrarium encodes elevations (metres) as a Terrarium RGB PNG:
// h = R*256 + G + B/256 - 32768. Values are rounded to 0.1 m (the source
// precision), which keeps the blue channel compressible.
func EncodeTerrarium(v []float32) ([]byte, error) {
	return encodeTerrarium(v, TerrainSize, png.BestCompression)
}

// EncodeTerrariumFast trades size for speed (on-the-fly tiles).
func EncodeTerrariumFast(v []float32, size int) ([]byte, error) {
	return encodeTerrarium(v, size, png.BestSpeed)
}

func encodeTerrarium(v []float32, size int, level png.CompressionLevel) ([]byte, error) {
	img := image.NewNRGBA(image.Rect(0, 0, size, size))
	for i, h := range v {
		e := math.Round(float64(h)*10)/10 + 32768
		if e < 0 {
			e = 0
		}
		r := math.Floor(e / 256)
		g := math.Floor(e - r*256)
		b := math.Round((e - r*256 - g) * 256)
		if b > 255 {
			b = 255
		}
		img.Pix[4*i] = uint8(r)
		img.Pix[4*i+1] = uint8(g)
		img.Pix[4*i+2] = uint8(b)
		img.Pix[4*i+3] = 255
	}
	var buf bytes.Buffer
	enc := png.Encoder{CompressionLevel: level}
	if err := enc.Encode(&buf, img); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// DecodeTerrarium is the inverse of EncodeTerrarium (used by tests and the
// server's overzoom fallback).
func DecodeTerrarium(data []byte) ([]float32, int, error) {
	img, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, 0, err
	}
	b := img.Bounds()
	w := b.Dx()
	out := make([]float32, w*b.Dy())
	for y := 0; y < b.Dy(); y++ {
		for x := 0; x < w; x++ {
			r, g, bl, _ := img.At(b.Min.X+x, b.Min.Y+y).RGBA()
			out[y*w+x] = float32(float64(r>>8)*256 + float64(g>>8) + float64(bl>>8)/256 - 32768)
		}
	}
	return out, w, nil
}
