// Command terrain-archives builds local Terrarium PMTiles for US, Italian and Spanish wine regions.
package main

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"image"
	"image/png"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/tiles"
)

type box = [4]float64

type archive struct {
	bounds      box
	maxZoom     uint8
	tileSize    int
	attribution string
}

var archives = map[string]archive{
	"ribera":  {box{-4.6, 41.3, -2.9, 42}, 15, 256, "Mapzen Terrain Tiles"},
	"rioja":   {box{-3.3, 41.8, -1.5, 42.9}, 15, 256, "Mapzen Terrain Tiles"},
	"galicia": {box{-9.27, 41.56, -6.4, 43.18}, 14, 256, "Mapzen Terrain Tiles"},
	"priorat": {box{0.5, 40.98, 1.13, 41.44}, 14, 512, "ICGC CC BY 4.0 · Mapzen Terrain Tiles"},
	"italy":   {box{6.6, 35.4, 18.6, 47.2}, 14, 256, "INGV TINITALY 1.1 CC BY 4.0 · Mapzen Terrain Tiles"},
}

const cache = ".data/terrain-cache"

var input = flag.String("input", ".data/build", "directory containing ava-elevation.json, ava-terrain and italy-terrain")
var workers = flag.Int("workers", 20, "parallel tile checks/downloads")

func main() {
	flag.Parse()
	if flag.NArg() == 0 || *workers < 1 {
		log.Fatal("usage: terrain-archives [-input dir] ribera rioja galicia priorat italy napa sonoma willamette paso-robles santa-barbara walla-walla finger-lakes")
	}
	for _, dir := range []string{cache, ".data/build"} {
		if err := os.MkdirAll(dir, 0755); err != nil {
			log.Fatal(err)
		}
	}
	for _, name := range flag.Args() {
		if err := build(name); err != nil {
			log.Fatal(err)
		}
	}
}

func addresses(a archive, detail []box) []tiles.Tile {
	var list []tiles.Tile
	seen := map[tiles.Tile]bool{}
	for z := uint8(5); z <= a.maxZoom; z++ {
		boxes := []box{a.bounds}
		if z > 10 && len(detail) > 0 {
			boxes = detail
		}
		for _, b := range boxes {
			x0, y0, x1, y1 := tiles.Range(z, b[0], b[1], b[2], b[3])
			for x := x0; x <= x1; x++ {
				for y := y0; y <= y1; y++ {
					t := tiles.Tile{Z: z, X: x, Y: y}
					if !seen[t] {
						list = append(list, t)
						seen[t] = true
					}
				}
			}
		}
	}
	return list
}

func isAVA(name string) bool {
	switch name {
	case "napa", "sonoma", "willamette", "paso-robles", "santa-barbara", "walla-walla", "finger-lakes":
		return true
	}
	return false
}

func plan(name string) (archive, []tiles.Tile, error) {
	a, ok := archives[name]
	var detail []box
	expected := 0

	switch {
	case isAVA(name):
		var meta struct {
			Regions map[string]struct {
				Bounds box
				Tiles  int
			}
		}
		if err := readJSON("ava-elevation.json", &meta); err != nil {
			return a, nil, err
		}
		r := meta.Regions[name]
		a = archive{r.Bounds, 13, 512, "USGS 3DEP"}
		expected = r.Tiles
		if expected <= 0 {
			return a, nil, fmt.Errorf("%s: missing AVA metadata", name)
		}
	case name == "italy":
		var manifest struct {
			Tiles  int
			Inputs []struct {
				Bounds box `json:"requested_geographic_box"`
			}
		}
		if err := readJSON("italy-terrain/manifest.json", &manifest); err != nil {
			return a, nil, err
		}
		if len(manifest.Inputs) != 4 || manifest.Tiles <= 0 {
			return a, nil, fmt.Errorf("expected four TINITALY areas")
		}
		// Retain a quarter-degree context around each 10 m source window.
		for _, i := range manifest.Inputs {
			b := i.Bounds
			detail = append(detail, box{b[0] - .25, b[1] - .25, b[2] + .25, b[3] + .25})
		}
		paths, err := filepath.Glob(filepath.Join(*input, "italy-terrain", "*", "*", "*.png"))
		if err != nil {
			return a, nil, err
		}
		if len(paths) != manifest.Tiles {
			return a, nil, fmt.Errorf("found %d of %d TINITALY tiles", len(paths), manifest.Tiles)
		}
	default:
		if !ok {
			return a, nil, fmt.Errorf("unknown region %q", name)
		}
	}
	list := addresses(a, detail)
	if expected > 0 && len(list) != expected {
		return a, nil, fmt.Errorf("%s: inconsistent AVA tile count", name)
	}
	return a, list, nil
}

func build(name string) error {
	a, list, err := plan(name)
	if err != nil {
		return err
	}
	out := name + "-terrain"
	parallel := *workers
	if isAVA(name) {
		out = "ava-terrain-" + name
	} else if name == "priorat" {
		parallel = min(parallel, 5)
	}
	log.Printf("%s: checking %d tiles", name, len(list))
	paths := make([]string, len(list))
	jobs := make(chan int)
	var wg sync.WaitGroup
	errs := make([]error, len(list))
	for range parallel {
		wg.Go(func() {
			for i := range jobs {
				paths[i], errs[i] = ensure(name, list[i], a.tileSize)
			}
		})
	}
	for i := range list {
		jobs <- i
		if i%1000 == 999 {
			log.Printf("%s: %d/%d", name, i+1, len(list))
		}
	}
	close(jobs)
	wg.Wait()
	for i, err := range errs {
		if err != nil {
			return fmt.Errorf("%s %v: %w", name, list[i], err)
		}
	}
	w, err := tiles.NewWriter(cache, pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		return err
	}
	b := a.bounds
	w.Bounds = b
	w.Center = [3]float64{(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 8}
	w.Metadata = map[string]any{"name": name + " terrain", "encoding": "terrarium", "attribution": a.attribution}
	for i, t := range list {
		data, err := os.ReadFile(paths[i])
		if err != nil {
			return err
		}
		if err := w.Add(t, data); err != nil {
			return err
		}
	}
	file := ".data/build/" + out + ".pmtiles"
	if err := w.Finish(file + ".tmp"); err != nil {
		return err
	}
	if err := os.Rename(file+".tmp", file); err != nil {
		return err
	}
	log.Printf("%s: %d tiles", file, w.Count())
	return nil
}

func readJSON(path string, v any) error {
	data, err := os.ReadFile(filepath.Join(*input, path))
	if err != nil {
		return err
	}
	return json.Unmarshal(data, v)
}

func valid(path string, size int) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	im, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return err
	}
	if im.Bounds().Dx() != size || im.Bounds().Dy() != size {
		return fmt.Errorf("wrong size: %s", path)
	}
	return nil
}

func ensure(name string, t tiles.Tile, size int) (string, error) {
	xyz := fmt.Sprintf("%d/%d/%d.png", t.Z, t.X, t.Y)
	switch {
	case isAVA(name):
		path := filepath.Join(*input, "ava-terrain", name, xyz)
		return path, valid(path, size)
	case name == "italy":
		path := filepath.Join(*input, "italy-terrain", xyz)
		if err := valid(path, size); !os.IsNotExist(err) {
			return path, err
		}
	}
	base := "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/"
	prefix := "mapzen"
	if name == "priorat" {
		prefix = name
		// ICGC returns 404 at z5. Use the Mapzen overview at that zoom only.
		if t.Z > 5 {
			base = "https://geoserveis.icgc.cat/servei/catalunya/contextmaps-terreny-5m-rgb/wmts/"
		}
	}
	path := fmt.Sprintf("%s/%s-%d-%d-%d.png", cache, prefix, t.Z, t.X, t.Y)
	if valid(path, size) == nil {
		return path, nil
	}
	var err error
	for attempt := 0; attempt < 6; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Second << (attempt - 1))
		}
		var data []byte
		data, err = fetch(base+xyz, name == "priorat", t.Z)
		if err == nil {
			return path, os.WriteFile(path, data, 0644)
		}
	}
	return "", fmt.Errorf("%s: %w", base+xyz, err)
}

var client = &http.Client{
	Timeout:   30 * time.Second,
	Transport: &http.Transport{MaxIdleConnsPerHost: 20, IdleConnTimeout: 90 * time.Second, ForceAttemptHTTP2: true},
}

func fetch(url string, priorat bool, z uint8) ([]byte, error) {
	res, err := client.Get(url)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %s", res.Status)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, 2<<20))
	if err != nil {
		return nil, err
	}
	im, err := png.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	size := 256
	if priorat && z > 5 {
		size = 512
	}
	if im.Bounds().Dx() != size || im.Bounds().Dy() != size {
		return nil, fmt.Errorf("unexpected dimensions %v", im.Bounds())
	}
	if !priorat {
		return data, nil
	}
	return prioratPNG(im)
}

// Convert ICGC Mapbox RGB decimetres, or double the 256 px Terrarium overview.
func prioratPNG(im image.Image) ([]byte, error) {
	size := im.Bounds().Dx()
	v := make([]float32, 512*512)
	for i := range v {
		r, g, b, _ := im.At(i%512*size/512, i/512*size/512).RGBA()
		rgb := (r>>8)<<16 | (g>>8)<<8 | (b >> 8)
		if size == 256 {
			v[i] = float32(rgb)/256 - 32768
		} else {
			v[i] = float32(rgb)/10 - 10000
		}
	}
	return tiles.EncodeTerrarium(v)
}
