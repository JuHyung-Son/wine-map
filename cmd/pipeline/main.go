// Command pipeline builds the Burgundy map data:
//
//	pipeline dem   -src <asc dir> -out <bin dir>      convert RGE ALTI 5 m tiles
//	pipeline build -inao <shp base> -dem <bin dir> -out <dir>
//	pipeline france-terrain -region <id> -dem <bin dir> [-land ne_10m_land.geojson] -out <dir>
//	pipeline analysis -dem <bin dir> -out <dir>       slope.pmtiles and aspect.pmtiles
//	pipeline vineyards -data <build dir> -content <content dir> [-out <file>]
//
// build writes climats.pmtiles (vector), terrain.pmtiles (Terrarium PNG)
// and climats.json (search index with terrain statistics).
package main

import (
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"winemap/internal/dem"
	"winemap/internal/geography"
)

func main() {
	log.SetFlags(log.Ltime)
	// Keep the heap near 2 GiB; the build is allocation-heavy and the host
	// is shared.
	debug.SetMemoryLimit(2 << 30)
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: pipeline dem|build|analysis|extras|geography|france|france-terrain|vineyards [flags]")
		os.Exit(2)
	}
	var err error
	switch os.Args[1] {
	case "france":
		fs := flag.NewFlagSet("france", flag.ExitOnError)
		input := fs.String("inao", "", "INAO shapefile base path (without the extension)")
		output := fs.String("out", "", "output directory for the French region preview")
		_ = fs.Parse(os.Args[2:])
		err = buildFrance(*input, *output)
	case "france-terrain":
		fs := flag.NewFlagSet("france-terrain", flag.ExitOnError)
		region := fs.String("region", "", "French region id (champagne, alsace, beaujolais, loire, jura, savoie, languedoc, roussillon, provence, sud-ouest, corse)")
		demDir := fs.String("dem", "", "converted DEM directory of the region's departments")
		franceIndex := fs.String("france", ".data/build/france.json", "france.json (appellation bounds)")
		champagneIndex := fs.String("champagne", ".data/build/champagne/index.json", "Champagne commune index (bounds)")
		land := fs.String("land", "", "Natural Earth land GeoJSON (ne_10m_land); pins sea without DEM to 0 m on coastal regions")
		out := fs.String("out", ".data/build", "output directory (writes france-terrain/<region>.pmtiles)")
		_ = fs.Parse(os.Args[2:])
		err = buildFranceTerrain(*region, *demDir, *franceIndex, *champagneIndex, *land, *out)
	case "analysis":
		fs := flag.NewFlagSet("analysis", flag.ExitOnError)
		demDir := fs.String("dem", ".data/build/dem", "converted DEM directory")
		out := fs.String("out", ".data/build", "output directory (writes slope.pmtiles and aspect.pmtiles)")
		_ = fs.Parse(os.Args[2:])
		err = buildAnalysis(*demDir, *out, analysisBounds)
	case "vineyards":
		fs := flag.NewFlagSet("vineyards", flag.ExitOnError)
		data := fs.String("data", ".data/build", "build directory with us-vineyards/<region>.geojson")
		contentDir := fs.String("content", "content", "content directory (us-vineyards.json, us-vineyard-geography.geojson)")
		out := fs.String("out", "", "output PMTiles path (default <data>/vineyards.pmtiles)")
		_ = fs.Parse(os.Args[2:])
		if *out == "" {
			*out = filepath.Join(*data, "vineyards.pmtiles")
		}
		err = buildVineyards(*data, *contentDir, *out)
	case "geography":
		fs := flag.NewFlagSet("geography", flag.ExitOnError)
		input := fs.String("src", "", "source geographical GeoJSON")
		output := fs.String("out", "", "output PMTiles path")
		minZoom := fs.Uint("minzoom", 7, "first zoom, at most 14")
		_ = fs.Parse(os.Args[2:])
		if *minZoom > 14 {
			log.Fatalf("bad -minzoom %d", *minZoom)
		}
		err = geography.Build(*input, *output, uint8(*minZoom))
	case "dem":
		fs := flag.NewFlagSet("dem", flag.ExitOnError)
		src := fs.String("src", ".data/raw/dem/asc", "directory of per-department ASC folders")
		out := fs.String("out", ".data/build/dem", "output directory")
		_ = fs.Parse(os.Args[2:])
		err = convertDEM(*src, *out)
	case "build":
		fs := flag.NewFlagSet("build", flag.ExitOnError)
		inao := fs.String("inao", ".data/raw/aoc/2026-10-12_delim-parcellaire-aoc-shp", "INAO shapefile base path")
		demDir := fs.String("dem", ".data/build/dem", "converted DEM directory")
		out := fs.String("out", ".data/build", "output directory")
		skipTerrain := fs.Bool("skip-terrain", false, "do not build terrain tiles")
		chablis := fs.String("chablis", "content/chablis-premier-cru.json", "Chablis 1er Cru climats (cahier des charges -> lieux-dits)")
		cadastre := fs.String("cadastre", ".data/raw/cadastre", "cadastre lieux_dits-<dept>.json.gz directory")
		_ = fs.Parse(os.Args[2:])
		err = build(buildConfig{inao: *inao, demDir: *demDir, out: *out, skipTerrain: *skipTerrain, chablis: *chablis, cadastre: *cadastre})
	case "extras":
		fs := flag.NewFlagSet("extras", flag.ExitOnError)
		c := extrasConfig{}
		fs.StringVar(&c.inao, "inao", ".data/raw/aoc/2026-10-12_delim-parcellaire-aoc-shp", "INAO shapefile base path")
		fs.StringVar(&c.demDir, "dem", ".data/build/dem", "converted DEM directory")
		fs.StringVar(&c.bordeauxDEM, "bordeaux-dem", ".data/raw/dem/bordeaux-bin", "converted Gironde DEM directory")
		fs.StringVar(&c.out, "out", ".data/build", "output directory")
		fs.StringVar(&c.cadastre, "cadastre", ".data/raw/cadastre", "cadastre lieux_dits-<dept>.json.gz directory")
		fs.StringVar(&c.chablis, "chablis", "content/chablis-premier-cru.json", "Chablis 1er Cru climats (cahier des charges -> lieux-dits)")
		fs.StringVar(&c.hydro, "hydro", ".data/raw/hydro", "BD TOPO hydrography GeoJSON directory")
		fs.StringVar(&c.geology, "geology", ".data/raw/geol", "BD Charm-50 directory")
		fs.StringVar(&c.bordeaux, "bordeaux", ".data/raw/bordeaux", "Bordeaux raw directory (chateaux.json)")
		fs.StringVar(&c.chateauCoords, "chateau-coords", "content/bordeaux-chateau-coords.json", "classified château coordinates that replace chateaux.json (address-geocoded)")
		only := fs.String("only", "", "comma-separated steps: geology,lieuxdits,hydro,bordeaux,bordeaux-terrain,rhone,rhone-lieuxdits,terrain (default all)")
		_ = fs.Parse(os.Args[2:])
		c.only = map[string]bool{}
		for _, s := range strings.Split(*only, ",") {
			if s = strings.TrimSpace(s); s != "" {
				c.only[s] = true
			}
		}
		err = extras(c)
	default:
		err = fmt.Errorf("unknown command %q", os.Args[1])
	}
	if err != nil {
		log.Fatal(err)
	}
}

// convertDEM merges the per-department ASC tiles (border tiles appear in
// several departments, each with NoData outside its own area) into binary
// tiles.
func convertDEM(src, out string) error {
	files, err := filepath.Glob(filepath.Join(src, "*", "*.asc"))
	if err != nil {
		return err
	}
	if len(files) == 0 {
		return fmt.Errorf("no ASC files under %s", src)
	}
	byKey := map[dem.Key][]string{}
	for _, f := range files {
		k, ok := dem.KeyFromName(filepath.Base(f))
		if !ok {
			return fmt.Errorf("unexpected name %s", f)
		}
		byKey[k] = append(byKey[k], f)
	}
	if err := os.MkdirAll(out, 0o755); err != nil {
		return err
	}
	keys := make([]dem.Key, 0, len(byKey))
	for k := range byKey {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i].TY != keys[j].TY {
			return keys[i].TY > keys[j].TY
		}
		return keys[i].TX < keys[j].TX
	})
	start := time.Now()
	jobs := make(chan dem.Key)
	var done int64
	var firstErr error
	var mu sync.Mutex
	var wg sync.WaitGroup
	for w := 0; w < runtime.NumCPU(); w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for k := range jobs {
				var tile []int16
				for _, f := range byKey[k] {
					v, err := dem.ParseASC(f)
					if err != nil {
						mu.Lock()
						if firstErr == nil {
							firstErr = err
						}
						mu.Unlock()
						continue
					}
					if tile == nil {
						tile = v
					} else {
						dem.Merge(tile, v)
					}
				}
				if tile != nil {
					if err := dem.WriteTile(out, k, tile); err != nil {
						mu.Lock()
						if firstErr == nil {
							firstErr = err
						}
						mu.Unlock()
					}
				}
				if n := atomic.AddInt64(&done, 1); n%100 == 0 {
					log.Printf("dem: %d/%d tiles", n, len(keys))
				}
			}
		}()
	}
	for _, k := range keys {
		jobs <- k
	}
	close(jobs)
	wg.Wait()
	log.Printf("dem: %d tiles from %d files in %s", len(keys), len(files), time.Since(start).Round(time.Second))
	return firstErr
}
