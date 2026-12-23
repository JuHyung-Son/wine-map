// Command france-terrain-unified builds the one elevation archive behind every French region.
//
//	go run ./cmd/great-southern-terrain france-base
//	go run ./cmd/france-terrain-unified -detail <archive holding the IGN z12-13 tiles>
//
// Overview zooms (z5-11) come from one continuous grid, Mapzen. They must not be taken from the
// regional IGN archives: each of those invents smooth heights beyond its own departments, so two
// neighbouring tiles of different regions disagreed by up to 760 m and the relief showed the tile grid.
// IGN RGE ALTI 5 m stays as the detail near the vineyards (z12-13) and fades into the overview
// where the detail ends.
package main

import (
	"flag"
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"sync"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

const (
	size        = tiles.TerrainSize
	overviewMax = 11
	fade        = 96 // px over which detail turns into the overview at its outer edge

	// Interpolated heights are smooth where the overview has relief. Measured on 40,000 blocks
	// (2026-12-23): hilly blocks more than 12 m off the overview had either under 0.2 of its relief or
	// over 0.8. IGN's elevation API sided with the archive in 4 of 34 samples under 0.4 and 46 of 76 over 0.8,
	// so distance alone would throw away real gorges that Mapzen flattens.
	block         = 32   // z11 px, about 860 m
	maxDeviation  = 12.0 // m
	flatDeviation = 5.0  // m, within what the two sources differ by on open ground
	hilly         = 0.5
	minRelief     = 0.3
)

var bounds = [4]float64{-2.07, 41.40, 9.60, 49.42}

type grid []float32

type builder struct {
	base, ign *tiles.Reader
	detail    map[tiles.Tile]bool // IGN tiles that are kept
}

func main() {
	base := flag.String("base", ".data/build/france-base-terrain.pmtiles", "Mapzen overview, 256 px, z6-12")
	detail := flag.String("detail", ".data/build/france-terrain-unified.pmtiles", "archive with the IGN z12-13 tiles")
	out := flag.String("out", ".data/build/france-terrain-unified.next.pmtiles", "archive to write")
	flag.Parse()
	if err := run(*base, *detail, *out); err != nil {
		log.Fatal(err)
	}
}

func run(basePath, detailPath, out string) error {
	if same(detailPath, out) {
		return fmt.Errorf("-out must differ from -detail")
	}
	b := &builder{detail: map[tiles.Tile]bool{}}
	var err error
	if b.base, err = tiles.OpenReader(basePath); err != nil {
		return err
	}
	defer b.base.Close()
	if b.ign, err = tiles.OpenReader(detailPath); err != nil {
		return err
	}
	defer b.ign.Close()

	var overview, detail []tiles.Tile
	for z := uint8(5); z <= overviewMax; z++ {
		x0, y0, x1, y1 := tiles.Range(z, bounds[0], bounds[1], bounds[2], bounds[3])
		for y := y0; y <= y1; y++ {
			for x := x0; x <= x1; x++ {
				overview = append(overview, tiles.Tile{Z: z, X: x, Y: y})
			}
		}
	}
	b.ign.Each(func(t tiles.Tile, _ uint32) {
		if t.Z > overviewMax {
			detail = append(detail, t)
		}
	})

	var mu sync.Mutex
	if err := parallel(detail, func(t tiles.Tile) error {
		v, err := b.readIGN(t)
		if err != nil {
			return err
		}
		dz := t.Z - overviewMax
		under, err := b.overview(tiles.Tile{Z: overviewMax, X: t.X >> dz, Y: t.Y >> dz})
		if err != nil {
			return err
		}
		if invented(v, under, t) {
			return nil
		}
		mu.Lock()
		b.detail[t] = true
		mu.Unlock()
		return nil
	}); err != nil {
		return err
	}
	kept := slices.DeleteFunc(slices.Clone(detail), func(t tiles.Tile) bool { return !b.detail[t] })
	log.Printf("%d overview tiles, %d of %d detail tiles kept", len(overview), len(kept), len(detail))

	w, err := tiles.NewWriter(filepath.Dir(out), pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		return err
	}
	w.Bounds = bounds
	w.Center = [3]float64{(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2, 8}
	w.Metadata = map[string]any{"name": "france-terrain-unified", "encoding": "terrarium", "tileSize": size,
		"attribution": "IGN RGE ALTI (Licence Ouverte) · Mapzen Terrain Tiles"}
	// Chunks keep the archive in a stable order without holding it in memory.
	for chunk := range slices.Chunk(append(overview, kept...), 512) {
		pngs := make([][]byte, len(chunk))
		index := map[tiles.Tile]int{}
		for i, t := range chunk {
			index[t] = i
		}
		if err := parallel(chunk, func(t tiles.Tile) error {
			v, err := b.tile(t)
			if err != nil {
				return err
			}
			pngs[index[t]], err = tiles.EncodeTerrarium(v)
			return err
		}); err != nil {
			return err
		}
		for i, t := range chunk {
			if err := w.Add(t, pngs[i]); err != nil {
				return err
			}
		}
	}
	if err := w.Finish(out + ".tmp"); err != nil {
		return err
	}
	if err := checkSeams(out + ".tmp"); err != nil {
		return err
	}
	log.Printf("%s: %d tiles", out, w.Count())
	return os.Rename(out+".tmp", out)
}

// checkSeams fails when heights jump between two neighbouring tiles by clearly more than they change just inside them.
func checkSeams(path string) error {
	r, err := tiles.OpenReader(path)
	if err != nil {
		return err
	}
	defer r.Close()
	type border struct{ edge, inner [4]grid } // left, right, top, bottom
	var list []tiles.Tile
	r.Each(func(t tiles.Tile, _ uint32) { list = append(list, t) })
	borders := make(map[tiles.Tile]border, len(list))
	var mu sync.Mutex
	if err := parallel(list, func(t tiles.Tile) error {
		v, err := read(r, t, size)
		if err != nil {
			return err
		}
		var b border
		for i := range size {
			for side, at := range [4][2]int{{i * size, i*size + 1}, {i*size + size - 1, i*size + size - 2}, {i, size + i}, {(size-1)*size + i, (size-2)*size + i}} {
				b.edge[side] = append(b.edge[side], v[at[0]])
				b.inner[side] = append(b.inner[side], v[at[1]])
			}
		}
		mu.Lock()
		borders[t] = b
		mu.Unlock()
		return nil
	}); err != nil {
		return err
	}
	pairs := 0
	var broken []string
	for t, a := range borders {
		for _, n := range []struct {
			next       tiles.Tile
			side, back int
		}{{tiles.Tile{Z: t.Z, X: t.X + 1, Y: t.Y}, 1, 0}, {tiles.Tile{Z: t.Z, X: t.X, Y: t.Y + 1}, 3, 2}} {
			b, ok := borders[n.next]
			if !ok {
				continue
			}
			pairs++
			step := distance(a.edge[n.side], b.edge[n.back])
			inside := (distance(a.edge[n.side], a.inner[n.side]) + distance(b.edge[n.back], b.inner[n.back])) / 2
			if step > 2*inside+2 {
				broken = append(broken, fmt.Sprintf("%d/%d/%d-%d/%d: %.0f m, %.1f m inside", t.Z, t.X, t.Y, n.next.X, n.next.Y, step, inside))
			}
		}
	}
	if len(broken) > 0 {
		slices.Sort(broken)
		return fmt.Errorf("%s: %d of %d tile edges are broken: %v", path, len(broken), pairs, broken[:min(20, len(broken))])
	}
	log.Printf("%d tile edges, none broken", pairs)
	return nil
}

// distance is the mean height difference along a tile edge.
func distance(a, b grid) float64 {
	sum := 0.0
	for i := range a {
		sum += math.Abs(float64(a[i] - b[i]))
	}
	return sum / float64(len(a))
}

func same(a, b string) bool {
	a, _ = filepath.Abs(a)
	b, _ = filepath.Abs(b)
	return a == b
}

func parallel(list []tiles.Tile, do func(tiles.Tile) error) error {
	jobs := make(chan tiles.Tile)
	errs := make([]error, max(1, runtime.NumCPU()-2))
	var wg sync.WaitGroup
	for i := range errs {
		wg.Go(func() {
			for t := range jobs {
				if errs[i] == nil {
					errs[i] = do(t)
				}
			}
		})
	}
	for _, t := range list {
		jobs <- t
	}
	close(jobs)
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			return err
		}
	}
	return nil
}

func (b *builder) tile(t tiles.Tile) (grid, error) {
	if !b.detail[t] {
		return b.overview(t)
	}
	v, err := b.readIGN(t)
	if err != nil {
		return nil, err
	}
	var weights grid
	if weights = b.fade(t); weights == nil {
		return v, nil
	}
	// What the server shows beside this tile: its parent, enlarged.
	parent, err := b.tile(tiles.Tile{Z: t.Z - 1, X: t.X / 2, Y: t.Y / 2})
	if err != nil {
		return nil, err
	}
	under := enlarge(parent, t.X&1, t.Y&1)
	for i, w := range weights {
		v[i] = under[i] + w*(v[i]-under[i])
	}
	return v, nil
}

// fade is 1 inside the detail and falls to 0 at the edges and corners where it ends; nil when it goes on all around.
func (b *builder) fade(t tiles.Tile) grid {
	type side struct{ dx, dy int }
	var open []side
	for dy := -1; dy <= 1; dy++ {
		for dx := -1; dx <= 1; dx++ {
			if n := (tiles.Tile{Z: t.Z, X: uint32(int(t.X) + dx), Y: uint32(int(t.Y) + dy)}); n != t && !b.detail[n] {
				open = append(open, side{dx, dy})
			}
		}
	}
	if len(open) == 0 {
		return nil
	}
	away := func(d, i int) float64 {
		switch d {
		case -1:
			return float64(i)
		case 1:
			return float64(size - 1 - i)
		}
		return 0
	}
	out := make(grid, size*size)
	for y := range size {
		for x := range size {
			near := float64(fade)
			for _, s := range open {
				near = min(near, math.Hypot(away(s.dx, x), away(s.dy, y)))
			}
			u := near / fade
			out[y*size+x] = float32(u * u * (3 - 2*u))
		}
	}
	return out
}

func (b *builder) readIGN(t tiles.Tile) (grid, error) { return read(b.ign, t, size) }

func read(r *tiles.Reader, t tiles.Tile, want int) (grid, error) {
	data, err := r.Get(t.Z, t.X, t.Y)
	if err != nil {
		return nil, err
	}
	if data == nil {
		return nil, fmt.Errorf("missing tile %d/%d/%d", t.Z, t.X, t.Y)
	}
	v, n, err := tiles.DecodeTerrarium(data)
	if err == nil && n != want {
		err = fmt.Errorf("tile %d/%d/%d is %d px, want %d", t.Z, t.X, t.Y, n, want)
	}
	return v, err
}

// overview is the Mapzen height of a tile; past z11 its ancestor, enlarged.
func (b *builder) overview(t tiles.Tile) (grid, error) {
	if t.Z > overviewMax {
		parent, err := b.overview(tiles.Tile{Z: t.Z - 1, X: t.X / 2, Y: t.Y / 2})
		if err != nil {
			return nil, err
		}
		return enlarge(parent, t.X&1, t.Y&1), nil
	}
	const half = size / 2
	out := make(grid, size*size)
	for dy := range uint32(2) {
		for dx := range uint32(2) {
			v, err := read(b.base, tiles.Tile{Z: t.Z + 1, X: 2*t.X + dx, Y: 2*t.Y + dy}, half)
			if err != nil {
				return nil, err
			}
			for y := range half {
				for x := range half {
					// Mapzen includes the sea floor.
					out[(int(dy)*half+y)*size+int(dx)*half+x] = max(0, v[y*half+x])
				}
			}
		}
	}
	return out, b.mendMeridian(t, out)
}

// mendMeridian redraws the pixel column on either side of 0°. Mapzen shifts both towards their own
// side, which leaves a line of 1.5 times the slope through the Pyrenees at every zoom.
func (b *builder) mendMeridian(t tiles.Tile, v grid) error {
	const half = size / 2
	east := uint32(1) << (t.Z - 1)
	if t.X != east && t.X+1 != east {
		return nil
	}
	column, inner, across, far := size-1, size-2, tiles.Tile{Z: t.Z + 1, X: 2 * east}, 1
	if t.X == east {
		column, inner, across.X, far = 0, 1, 2*east-1, half-2
	}
	for dy := range uint32(2) {
		across.Y = 2*t.Y + dy
		other, err := read(b.base, across, half)
		if err != nil {
			return err
		}
		for y := range half {
			row := (int(dy)*half + y) * size
			v[row+column] = v[row+inner] + (max(0, other[y*half+far])-v[row+inner])/3
		}
	}
	return nil
}

// enlarge doubles one quarter of a tile the way the server fills zooms it does not store.
func enlarge(v grid, qx, qy uint32) grid {
	out := make(grid, size*size)
	at := func(o uint32, i int) (int, int, float32) {
		p := min(max(float64(o)*size/2+(float64(i)+.5)/2-.5, 0), size-1)
		return int(p), min(int(p)+1, size-1), float32(p - math.Floor(p))
	}
	for y := range size {
		y0, y1, fy := at(qy, y)
		for x := range size {
			x0, x1, fx := at(qx, x)
			top := v[y0*size+x0]*(1-fx) + v[y0*size+x1]*fx
			bottom := v[y1*size+x0]*(1-fx) + v[y1*size+x1]*fx
			out[y*size+x] = top*(1-fy) + bottom*fy
		}
	}
	return out
}

// invented tells whether part of a detail tile was interpolated beyond its source: off the z11 overview, and smooth.
func invented(v, under grid, t tiles.Tile) bool {
	scale := 1 << (t.Z - overviewMax)
	n := size / scale
	ox, oy := int(t.X)%scale*n, int(t.Y)%scale*n
	detail, overview := make(grid, n*n), make(grid, n*n)
	for y := range size {
		for x := range size {
			detail[y/scale*n+x/scale] += v[y*size+x] / float32(scale*scale)
		}
	}
	for y := range n {
		copy(overview[y*n:(y+1)*n], under[(oy+y)*size+ox:])
	}
	for by := 0; by < n; by += block {
		for bx := 0; bx < n; bx += block {
			off := 0.0
			for y := by; y < by+block; y++ {
				for x := bx; x < bx+block; x++ {
					off += float64(detail[y*n+x] - overview[y*n+x])
				}
			}
			off = math.Abs(off) / block / block
			if off <= flatDeviation {
				continue
			}
			ground := relief(overview, n, bx, by)
			if relief(detail, n, bx, by) < minRelief*ground || off > maxDeviation && ground < hilly {
				return true
			}
		}
	}
	return false
}

// relief is the mean bend between neighbouring pixels of a block, in metres.
func relief(v grid, n, bx, by int) float64 {
	sum := 0.0
	for y := by + 1; y < by+block-1; y++ {
		for x := bx + 1; x < bx+block-1; x++ {
			i := y*n + x
			sum += math.Abs(float64(v[i-1]+v[i+1]-2*v[i])) + math.Abs(float64(v[i-n]+v[i+n]-2*v[i]))
		}
	}
	return sum / ((block - 2) * (block - 2) * 2)
}
