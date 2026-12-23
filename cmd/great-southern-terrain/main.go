// Command great-southern-terrain packs Mapzen Terrarium PNGs for Australian GIs.
// Run from the repository root with go run ./cmd/great-southern-terrain.
// Append barossa adelaide-hills hunter to build those archives instead.
// Rerunning resumes from the validated PNGs in .data/great-southern-terrarium.
package main

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"io"
	"log"
	"math"
	"net/http"
	"os"
	"slices"
	"sync"
	"time"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

const (
	cache  = ".data/great-southern-terrarium"
	source = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"
)

// maxZooms stops wide extents early (the whole of Germany at z13 would be about 40,000 tiles) and
// Portugal and Madeira at the detail of the 25 m EU-DEM. web/src/regions/*.ts sets the same maxzoom.
var maxZooms = map[string]uint8{"germany": 11, "portugal": 12, "madeira": 12, "mendoza": 12, "chile-wine": 11, "argentina-wine": 10, "south-africa": 11, "france-base": 12}

func main() {
	regions := os.Args[1:]
	if len(regions) == 0 {
		regions = []string{"great-southern"}
	}
	// Wine Australia's GI extent plus roughly half a degree on each side.
	extents := map[string][4]float64{
		"great-southern": {116, -35.7, 119.5, -33.6},
		"rhineland":      {6.3, 49.0, 8.5, 50.65},
		"germany":        {6.2, 47.4, 15.1, 52.6},
		"austria":        {14.7, 46.5, 17.3, 49.0},
		"portugal":       {-9.8, 36.7, -5.9, 42.4},
		"madeira":        {-17.5, 32.4, -16.0, 33.3},
		"maipo":          {-72.2, -34.7, -69.3, -32.5},
		"colchagua":      {-72.5, -35.4, -69.8, -33.5},
		"uco-valley":     {-70.4, -35.1, -67.9, -32.6},
		"mendoza":        {-71, -38, -66, -31.5},
		"chile-wine":     {-75.2, -44, -68, -26.2},
		"argentina-wine": {-72.4, -42.4, -61.4, -21.4},
		"barossa":        {138.3, -35.2, 139.7, -33.9},
		"adelaide-hills": {138.2, -35.8, 139.5, -34.3},
		"hunter":         {149.2, -33.6, 152.3, -31.2},
		"mclaren-vale":   {137.9, -35.9, 139.2, -34.5},
		"margaret-river": {114.4, -34.9, 115.9, -33.0},
		"yarra-valley":   {144.6, -38.5, 146.7, -36.9},
		"tasmania":       {143.3, -44.3, 149, -38.7},
		"stellenbosch":   {18.2, -34.6, 19.5, -33.4},
		"swartland":      {17.6, -34.2, 19.5, -32.5},
		"walker-bay":     {18.6, -35.1, 20.1, -33.8},
		"south-africa":   {16, -35.3, 33.4, -21.7},
		"france-base":    {-2.07, 41.40, 9.60, 49.42}, // Input of cmd/france-terrain-unified, not served.
	}
	for _, region := range regions {
		bounds, ok := extents[region]
		if !ok {
			log.Fatalf("unknown region %q", region)
		}
		if err := build(region, bounds); err != nil {
			log.Fatal(err)
		}
	}
}

func build(region string, bounds [4]float64) error {
	output := ".data/build/" + region + "-terrain.pmtiles"
	for _, dir := range []string{cache, ".data/build"} {
		if err := os.MkdirAll(dir, 0755); err != nil {
			return err
		}
	}
	var addresses []tiles.Tile
	maxzoom, ok := maxZooms[region]
	if !ok {
		maxzoom = 13
	}
	for z := uint8(5); z <= maxzoom; z++ {
		x0, y0, x1, y1 := tiles.Range(z, bounds[0], bounds[1], bounds[2], bounds[3])
		if region == "france-base" && z > 5 {
			// Four of these make one 512 px tile of the zoom below, so cover those whole.
			x0, y0, x1, y1 = tiles.Range(z-1, bounds[0], bounds[1], bounds[2], bounds[3])
			x0, y0, x1, y1 = 2*x0, 2*y0, 2*x1+1, 2*y1+1
		}
		for x := x0; x <= x1; x++ {
			for y := y0; y <= y1; y++ {
				addresses = append(addresses, tiles.Tile{Z: z, X: x, Y: y})
			}
		}
	}
	log.Printf("Checking %d tiles", len(addresses))
	client := &http.Client{Timeout: 30 * time.Second}
	jobs := make(chan tiles.Tile)
	var workers sync.WaitGroup
	var failures []error
	var mu sync.Mutex
	for range 16 {
		workers.Go(func() {
			for t := range jobs {
				if err := ensureTile(client, t); err != nil {
					mu.Lock()
					failures = append(failures, err)
					mu.Unlock()
				}
			}
		})
	}
	for _, t := range addresses {
		jobs <- t
	}
	close(jobs)
	workers.Wait()
	if len(failures) > 0 {
		return fmt.Errorf("%d tiles failed, first: %w", len(failures), failures[0])
	}

	// Pack in stable XYZ order, independent of network completion order.
	w, err := tiles.NewWriter(cache, pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		return err
	}
	w.Bounds = bounds
	w.Center = [3]float64{(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2, 8}
	name := region
	if region == "great-southern" {
		name = "Great Southern"
	}
	w.Metadata = map[string]any{"name": name + " terrain", "encoding": "terrarium", "attribution": "Mapzen Terrain Tiles · USGS SRTM/GMTED2010 · NOAA ETOPO1"}
	for chunk := range slices.Chunk(addresses, 256) {
		data, errs := make([][]byte, len(chunk)), make([]error, len(chunk))
		var wg sync.WaitGroup
		for i, t := range chunk {
			wg.Go(func() {
				if data[i], errs[i] = os.ReadFile(filename(t)); errs[i] == nil {
					data[i], errs[i] = despike(data[i], t)
				}
			})
		}
		wg.Wait()
		for i, t := range chunk {
			if errs[i] != nil {
				return errs[i]
			}
			if err := w.Add(t, data[i]); err != nil {
				return err
			}
		}
	}
	if err := w.Finish(output + ".tmp"); err != nil {
		return err
	}
	if err := os.Rename(output+".tmp", output); err != nil {
		return err
	}
	log.Printf("%s: %d tiles, z%d–%d, bounds %v", output, w.Count(), w.MinZoom, w.MaxZoom, bounds)
	return nil
}

// despike replaces cells more than four cell widths above or below the median of their 9×9
// neighbourhood with that median. Mapzen's z8–12 tiles hold such errors: a 5,867 m needle by
// Somerset West at z12, a 10,680 m trench along 30°S at z11 (checked 2026-12-23). z13 has
// real cliffs that steep and no such errors, so it stays as it is, like every clean tile.
func despike(data []byte, t tiles.Tile) ([]byte, error) {
	if t.Z > 12 {
		return data, nil
	}
	im, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	const size, reach = 256, 4
	var heights [size][size]float64
	for y := range size {
		for x := range size {
			c := color.NRGBAModel.Convert(im.At(x, y)).(color.NRGBA)
			heights[y][x] = float64(c.R)*256 + float64(c.G) + float64(c.B)/256 - 32768
		}
	}
	n := float64(uint32(1) << t.Z)
	limit := 4 * 40075016.7 / n / size / math.Cosh(math.Pi*(1-2*(float64(t.Y)+.5)/n))
	var out *image.NRGBA
	for y := range size {
		for x := range size {
			above, below := 0, 0
			y0, y1, x0, x1 := max(y-reach, 0), min(y+reach, size-1), max(x-reach, 0), min(x+reach, size-1)
			for _, row := range heights[y0 : y1+1] {
				for _, h := range row[x0 : x1+1] {
					if h < heights[y][x]-limit {
						above++
					} else if h > heights[y][x]+limit {
						below++
					}
				}
			}
			if cells := (y1 - y0 + 1) * (x1 - x0 + 1); 2*max(above, below) <= cells {
				continue // the median is within the limit
			}
			var near []float64
			for _, row := range heights[y0 : y1+1] {
				near = append(near, row[x0:x1+1]...)
			}
			slices.Sort(near)
			if out == nil {
				out = image.NewNRGBA(im.Bounds())
				draw.Draw(out, out.Bounds(), im, im.Bounds().Min, draw.Src)
			}
			v := uint32(math.Round((near[len(near)/2] + 32768) * 256))
			out.SetNRGBA(x, y, color.NRGBA{R: uint8(v >> 16), G: uint8(v >> 8), B: uint8(v), A: 255})
		}
	}
	if out == nil {
		return data, nil
	}
	var b bytes.Buffer
	err = png.Encode(&b, out)
	return b.Bytes(), err
}

func filename(t tiles.Tile) string {
	return fmt.Sprintf("%s/%d-%d-%d.png", cache, t.Z, t.X, t.Y)
}

func validPNG(data []byte) bool {
	im, err := png.Decode(bytes.NewReader(data))
	return err == nil && im.Bounds().Dx() == 256 && im.Bounds().Dy() == 256
}

func ensureTile(client *http.Client, t tiles.Tile) error {
	path := filename(t)
	if data, err := os.ReadFile(path); err == nil && validPNG(data) {
		return nil
	}
	url := fmt.Sprintf("%s%d/%d/%d.png", source, t.Z, t.X, t.Y)
	var err error
	for attempt := 0; attempt < 5; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Second << (attempt - 1))
		}
		var data []byte
		data, err = fetch(client, url)
		if err == nil {
			return os.WriteFile(path, data, 0644)
		}
	}
	return fmt.Errorf("%s: %w", url, err)
}

func fetch(client *http.Client, url string) ([]byte, error) {
	res, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %s", res.Status)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	if !validPNG(data) {
		return nil, fmt.Errorf("expected a 256x256 PNG")
	}
	return data, nil
}
