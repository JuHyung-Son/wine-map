package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"sort"
	"sync"
	"time"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/simplify"
	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/dem"
	"winemap/internal/geo"
	"winemap/internal/l93"
	"winemap/internal/shp"
	"winemap/internal/tiles"
)

// Stats are the terrain figures of one entry.
type Stats = aoc.TerrainStats

// IndexEntry is one record of climats.json.
type IndexEntry struct {
	*aoc.Entry
	Stats
	Center [2]float64 `json:"center"`
	BBox   [4]float64 `json:"bbox"`
}

// Index is climats.json.
type Index struct {
	Source  string            `json:"source"`
	Built   string            `json:"built"`
	Regions map[string]string `json:"regions"`
	Entries []IndexEntry      `json:"entries"`
}

type entryGeom struct {
	rings   []shp.Ring
	records [][]shp.Ring
}

// Labelling variants can repeat the exact same geometry under one entry ID.
func addGeometry(g *entryGeom, rings []shp.Ring) {
	for _, rec := range g.records {
		if slices.EqualFunc(rec, rings, slices.Equal[shp.Ring]) {
			return
		}
	}
	g.rings = append(g.rings, rings...)
	g.records = append(g.records, rings)
}

func groupBurgundy(attrs []map[string]string, shapes [][]shp.Ring) ([]*aoc.Entry, []entryGeom, []int, error) {
	entries, recEntry := aoc.Group(attrs)
	geoms := make([]entryGeom, len(entries))
	ladoix := map[[2]string][]shp.Ring{}
	for i, rings := range shapes {
		entry := recEntry[i]
		if attrs[i]["app"] == "Ladoix" {
			id, commune := entries[entry].ID, aoc.BurgundyCommuneCode(attrs[i])
			key := [2]string{id, commune}
			// The November INAO export mixes conflicting contours for the same
			// Ladoix place and commune. Adding them would double-count land.
			if prev, ok := ladoix[key]; ok && !slices.EqualFunc(prev, rings, slices.Equal[shp.Ring]) {
				return nil, nil, nil, fmt.Errorf("ambiguous Ladoix geometries for %s in %s; verify INAO plans before replacing the verified Burgundy input", id, commune)
			}
			ladoix[key] = rings
		}
		addGeometry(&geoms[entry], rings)
	}
	return entries, geoms, recEntry, nil
}

// buildConfig holds the build command's inputs.
type buildConfig struct {
	inao, demDir, out string
	skipTerrain       bool
	chablis, cadastre string // content/chablis-premier-cru.json, cadastre dir
}

func build(c buildConfig) error {
	inaoBase, demDir, out, skipTerrain := c.inao, c.demDir, c.out, c.skipTerrain
	start := time.Now()
	idx, attrs, err := shp.ReadAttrs(inaoBase, aoc.Keep)
	if err != nil {
		return err
	}
	shapes, err := shp.ReadShapes(inaoBase, idx)
	if err != nil {
		return err
	}
	entries, geoms, _, err := groupBurgundy(attrs, shapes)
	if err != nil {
		return err
	}
	log.Printf("inao: %d records -> %d entries (%s)", len(attrs), len(entries), time.Since(start).Round(time.Millisecond))
	if entries, geoms, err = addChablisClimats(c.chablis, c.cadastre, entries, geoms); err != nil {
		return err
	}

	store, err := dem.Open(demDir)
	if err != nil {
		return err
	}
	if len(store.Keys()) == 0 {
		return fmt.Errorf("no DEM tiles in %s", demDir)
	}

	index := Index{
		Source:  "INAO délimitation parcellaire des AOC viticoles (" + filepath.Base(inaoBase) + "), IGN RGE ALTI 5 m",
		Built:   time.Now().UTC().Format(time.RFC3339),
		Regions: map[string]string{},
		Entries: make([]IndexEntry, len(entries)),
	}
	for k, v := range aoc.RegionNames {
		index.Regions[string(k)] = v
	}
	var wg sync.WaitGroup
	jobs := make(chan int)
	for w := 0; w < runtime.NumCPU(); w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			s, _ := dem.Open(demDir)
			s.Cap = 24
			for i := range jobs {
				index.Entries[i] = describe(entries[i], geoms[i].rings, s)
			}
		}()
	}
	for i := range entries {
		jobs <- i
	}
	close(jobs)
	wg.Wait()
	sort.Slice(index.Entries, func(i, j int) bool {
		a, b := index.Entries[i], index.Entries[j]
		if a.Grade != b.Grade {
			return a.Grade > b.Grade
		}
		return a.ID < b.ID
	})
	log.Printf("stats: done (%s)", time.Since(start).Round(time.Millisecond))

	if err := os.MkdirAll(out, 0o755); err != nil {
		return err
	}
	if err := writeJSON(filepath.Join(out, "climats.json"), index); err != nil {
		return err
	}
	byID := map[string]*IndexEntry{}
	for i := range index.Entries {
		byID[index.Entries[i].ID] = &index.Entries[i]
	}

	bounds, err := buildVector(entries, geoms, byID, out)
	if err != nil {
		return err
	}
	log.Printf("vector: done (%s)", time.Since(start).Round(time.Millisecond))
	if skipTerrain {
		return nil
	}
	var detail []geo.Bounds
	for i := range index.Entries {
		e := &index.Entries[i]
		if e.Grade >= aoc.Village && e.Drawn {
			// ~3 km of context around village-level appellations
			detail = append(detail, geo.Bounds{MinX: e.BBox[0] - 0.04, MinY: e.BBox[1] - 0.03, MaxX: e.BBox[2] + 0.04, MaxY: e.BBox[3] + 0.03})
		}
	}
	if err := buildTerrain(demDir, bounds, detail, filepath.Join(out, "terrain.pmtiles")); err != nil {
		return err
	}
	log.Printf("terrain: done (%s)", time.Since(start).Round(time.Millisecond))
	return nil
}

var aspectNames = []string{"북", "북동", "동", "남동", "남", "남서", "서", "북서"}

func describe(e *aoc.Entry, rings []shp.Ring, s *dem.Store) IndexEntry {
	b := geo.RingsBounds(rings)
	areaHa := groundAreaHa(rings, b)
	ie := IndexEntry{Entry: e, BBox: lonLatBox(b)}
	ie.Center = labelPoint(rings, areaHa)
	ie.Stats = measure(rings, b, areaHa, s)
	return ie
}

// measure samples the 5 m grid inside rings (Lambert-93) for elevation,
// slope and aspect statistics.
func measure(rings []shp.Ring, b geo.Bounds, areaHa float64, s *dem.Store) Stats {
	ie := Stats{AreaHa: round(areaHa, 2)}
	step := 1
	if areaHa > 3000 {
		step = 5 // 25 m sampling for large regional areas
	}
	var elev, slopes []float64
	var ax, ay float64
	buf := make([]float64, 0, 64)
	gj0 := int(math.Ceil(b.MinY / dem.Cell))
	gj1 := int(math.Floor(b.MaxY / dem.Cell))
	for gj := gj0; gj <= gj1; gj += step {
		xs := geo.Spans(rings, float64(gj)*dem.Cell, buf)
		buf = xs
		for i := 0; i+1 < len(xs); i += 2 {
			gi0 := int(math.Ceil(xs[i] / dem.Cell))
			gi1 := int(math.Floor(xs[i+1] / dem.Cell))
			if step > 1 {
				gi0 = (gi0 + step - 1) / step * step
			}
			for gi := gi0; gi <= gi1; gi += step {
				v := s.At(gi, gj)
				if v == dem.NoData {
					continue
				}
				elev = append(elev, float64(v)/10)
				if sl, asp, ok := s.SlopeAspect(gi, gj); ok {
					slopes = append(slopes, sl)
					if asp >= 0 {
						w := math.Sin(sl * math.Pi / 180)
						ax += w * math.Sin(asp*math.Pi/180)
						ay += w * math.Cos(asp*math.Pi/180)
					}
				}
			}
		}
	}
	ie.Samples = len(elev)
	ie.Aspect = -1
	if len(elev) > 0 {
		sort.Float64s(elev)
		sum := 0.0
		for _, v := range elev {
			sum += v
		}
		ie.ElevMin, ie.ElevMax = elev[0], elev[len(elev)-1]
		ie.ElevMean = round(sum/float64(len(elev)), 1)
	}
	if len(slopes) > 0 {
		sort.Float64s(slopes)
		sum := 0.0
		for _, v := range slopes {
			sum += v
		}
		ie.SlopeMean = round(sum/float64(len(slopes)), 1)
		ie.SlopeP90 = round(slopes[len(slopes)*9/10], 1)
		// mean direction only when the slope is consistent enough
		if strength := math.Hypot(ax, ay) / float64(len(slopes)); strength > 0.005 {
			a := math.Atan2(ax, ay) * 180 / math.Pi
			if a < 0 {
				a += 360
			}
			ie.Aspect = round(a, 0)
			ie.AspectLabel = aspectNames[int(math.Mod(a+22.5, 360)/45)]
		} else {
			ie.AspectLabel = "평지"
		}
	}
	return ie
}

// lonLatBox returns the lon/lat box of a Lambert-93 box.
func lonLatBox(b geo.Bounds) [4]float64 {
	minLon, minLat := l93.ToLonLat(b.MinX, b.MinY)
	maxLon, maxLat := l93.ToLonLat(b.MaxX, b.MaxY)
	lon2, lat2 := l93.ToLonLat(b.MinX, b.MaxY)
	lon3, lat3 := l93.ToLonLat(b.MaxX, b.MinY)
	minLon, maxLon = math.Min(minLon, lon2), math.Max(maxLon, lon3)
	minLat, maxLat = math.Min(minLat, lat3), math.Max(maxLat, lat2)
	return [4]float64{round(minLon, 6), round(minLat, 6), round(maxLon, 6), round(maxLat, 6)}
}

// groundAreaHa converts a Lambert-93 area to hectares on the ground.
func groundAreaHa(rings []shp.Ring, b geo.Bounds) float64 {
	_, cLat := l93.ToLonLat((b.MinX+b.MaxX)/2, (b.MinY+b.MaxY)/2)
	k := l93.Scale(cLat)
	return geo.Area(rings) / (k * k) / 1e4
}

// labelPoint returns the lon/lat of the pole of inaccessibility.
func labelPoint(rings []shp.Ring, areaHa float64) [2]float64 {
	tol := math.Max(1, math.Sqrt(areaHa*1e4)/400)
	var simp []shp.Ring
	for _, r := range rings {
		ls := make(orb.LineString, len(r))
		for i, p := range r {
			ls[i] = orb.Point{p.X, p.Y}
		}
		ls = simplify.DouglasPeucker(tol).LineString(ls)
		if len(ls) < 4 {
			continue
		}
		sr := make(shp.Ring, len(ls))
		for i, p := range ls {
			sr[i] = shp.Point{X: p[0], Y: p[1]}
		}
		simp = append(simp, sr)
	}
	if len(simp) == 0 {
		simp = rings
	}
	p, _ := geo.PoleOfInaccessibility(simp, math.Max(1, tol))
	if !geo.Contains(rings, p) {
		p, _ = geo.PoleOfInaccessibility(rings, 1)
	}
	lon, lat := l93.ToLonLat(p.X, p.Y)
	return [2]float64{round(lon, 6), round(lat, 6)}
}

func round(v float64, d int) float64 {
	p := math.Pow(10, float64(d))
	return math.Round(v*p) / p
}

func writeJSON(path string, v interface{}) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o644)
}

// toWorld converts rings to world coordinates, grouping outer rings
// (clockwise as drawn on a map, shapefile convention) with their holes.
// Flipping y keeps the on-screen orientation, so a clockwise outer ring has
// a positive shoelace area in tile space, as MVT requires.
func toWorld(rings []shp.Ring) orb.MultiPolygon {
	conv := func(r shp.Ring) orb.Ring {
		out := make(orb.Ring, len(r))
		for i, p := range r {
			lon, lat := l93.ToLonLat(p.X, p.Y)
			x, y := tiles.LonLatToWorld(lon, lat)
			out[i] = orb.Point{x, y}
		}
		return out
	}
	var outers []int
	var holes []int
	for i, r := range rings {
		if geo.SignedArea(r) < 0 {
			outers = append(outers, i)
		} else {
			holes = append(holes, i)
		}
	}
	mp := make(orb.MultiPolygon, len(outers))
	for k, i := range outers {
		mp[k] = orb.Polygon{conv(rings[i])}
	}
	for _, h := range holes {
		p := rings[h][0]
		for k, i := range outers {
			if geo.Contains([]shp.Ring{rings[i]}, p) {
				mp[k] = append(mp[k], conv(rings[h]))
				break
			}
		}
	}
	return mp
}

func gradeMinZoom(e *aoc.Entry) (poly, line, label uint8) {
	switch e.Grade {
	case aoc.Regional:
		return 5, 8, 9
	case aoc.Village:
		return 7, 9, 9
	case aoc.Grand:
		return 8, 10, 11
	default:
		return 9, 11, 13
	}
}

func buildVector(entries []*aoc.Entry, geoms []entryGeom, byID map[string]*IndexEntry, out string) (geo.Bounds, error) {
	layers := &tiles.VectorLayers{PolyLayer: "aoc", LineLayer: "outline", PointLayer: "label"}
	bounds := geo.Empty()
	for i, e := range entries {
		if !e.Drawn {
			continue
		}
		pz, lz, tz := gradeMinZoom(e)
		sort := int(e.Grade)*10 + e.Rank + 1
		props := map[string]interface{}{"id": e.ID, "g": int(e.Grade), "s": sort}
		for _, rec := range geoms[i].records {
			mp := toWorld(rec)
			if len(mp) == 0 {
				continue
			}
			layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: mp, Props: props, MinZoom: pz})
		}
		ie := byID[e.ID]
		bounds.Extend(geo.Pt{X: ie.BBox[0], Y: ie.BBox[1]})
		bounds.Extend(geo.Pt{X: ie.BBox[2], Y: ie.BBox[3]})
		// Outlines: the aggregate premier cru area is drawn by its climats.
		if e.Kind != "aggregate" {
			var mls orb.MultiLineString
			for _, l := range geo.Outline(geoms[i].rings) {
				ls := make(orb.LineString, len(l))
				for j, p := range l {
					lon, lat := l93.ToLonLat(p.X, p.Y)
					x, y := tiles.LonLatToWorld(lon, lat)
					ls[j] = orb.Point{x, y}
				}
				mls = append(mls, ls)
			}
			if len(mls) > 0 {
				layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: mls, Props: props, MinZoom: lz})
			}
		}
		// Labels: not for the bare regional appellations or the aggregates.
		if e.Kind == "aggregate" || (e.Grade == aoc.Regional && e.Kind == "app") {
			continue
		}
		x, y := tiles.LonLatToWorld(ie.Center[0], ie.Center[1])
		layers.Points = append(layers.Points, tiles.PointFeature{
			Geom:    orb.Point{x, y},
			Props:   map[string]interface{}{"id": e.ID, "g": int(e.Grade), "n": e.Name, "a": ie.AreaHa},
			MinZoom: tz,
		})
	}
	w, err := tiles.NewWriter(out, pmtiles.Mvt, pmtiles.Gzip)
	if err != nil {
		return bounds, err
	}
	w.Bounds = [4]float64{bounds.MinX, bounds.MinY, bounds.MaxX, bounds.MaxY}
	w.Center = [3]float64{4.86, 47.12, 10}
	w.Metadata = map[string]interface{}{
		"name":        "climats",
		"attribution": "INAO (Licence Ouverte)",
		"vector_layers": []map[string]interface{}{
			{"id": "aoc", "fields": map[string]string{"id": "String", "g": "Number", "s": "Number"}},
			{"id": "outline", "fields": map[string]string{"id": "String", "g": "Number", "s": "Number"}},
			{"id": "label", "fields": map[string]string{"id": "String", "g": "Number", "n": "String", "a": "Number"}},
		},
	}
	maxSize := 0
	err = tiles.BuildVector(layers, 5, 14, func(t tiles.Tile, data []byte) error {
		if len(data) > maxSize {
			maxSize = len(data)
		}
		return w.Add(t, data)
	})
	if err != nil {
		return bounds, err
	}
	log.Printf("vector: %d tiles, largest %d KB", w.Count(), maxSize/1024)
	return bounds, w.Finish(filepath.Join(out, "climats.pmtiles"))
}

func buildTerrain(demDir string, b geo.Bounds, detail []geo.Bounds, path string) error {
	return buildTerrainSea(demDir, b, detail, path, nil)
}

// buildTerrainSea is buildTerrain with an optional sea test: pixels without
// DEM where sea reports true are written at 0 m instead of being filled
// from the coast, so open water stays flat next to coastal cliffs.
func buildTerrainSea(demDir string, b geo.Bounds, detail []geo.Bounds, path string, sea func(lon, lat float64) bool) error {
	const baseZ, detailZ = 11, 13
	pad := 0.05
	x0, y0, x1, y1 := tiles.Range(baseZ, b.MinX-pad, b.MinY-pad, b.MaxX+pad, b.MaxY+pad)
	log.Printf("terrain: base z%d %dx%d tiles", baseZ, x1-x0+1, y1-y0+1)
	stores := make([]*dem.Store, runtime.NumCPU())
	sampler := func(w int) tiles.Elevation {
		if stores[w] == nil {
			stores[w], _ = dem.Open(demDir)
			stores[w].Cap = 24
		}
		s := stores[w]
		return func(lon, lat float64) (float64, bool) {
			x, y := l93.FromLonLat(lon, lat)
			if v, ok := s.Elevation(x, y); ok {
				return v, true
			}
			if sea != nil && sea(lon, lat) {
				return 0, true
			}
			return 0, false
		}
	}
	base := tiles.NewMosaic(baseZ, x0, y0, x1, y1, 3, sampler)
	base.Fill()
	log.Printf("terrain: base mosaic sampled")

	w, err := tiles.NewWriter(filepath.Dir(path), pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		return err
	}
	w.Bounds = [4]float64{b.MinX - pad, b.MinY - pad, b.MaxX + pad, b.MaxY + pad}
	w.Center = [3]float64{(b.MinX + b.MaxX) / 2, (b.MinY + b.MaxY) / 2, 10}
	w.Metadata = map[string]interface{}{
		"name":        "terrain",
		"encoding":    "terrarium",
		"tileSize":    tiles.TerrainSize,
		"attribution": "IGN RGE ALTI (Licence Ouverte)",
	}
	addMosaic := func(m *tiles.Mosaic) error {
		for ty := 0; ty < m.TH; ty++ {
			for tx := 0; tx < m.TW; tx++ {
				data, err := tiles.EncodeTerrarium(m.Tile(m.X0+uint32(tx), m.Y0+uint32(ty)))
				if err != nil {
					return err
				}
				if err := w.Add(tiles.Tile{Z: m.Z, X: m.X0 + uint32(tx), Y: m.Y0 + uint32(ty)}, data); err != nil {
					return err
				}
			}
		}
		return nil
	}
	m := base
	for {
		if err := addMosaic(m); err != nil {
			return err
		}
		if m.Z == 5 {
			break
		}
		m = m.Downsample()
	}
	log.Printf("terrain: z5-z%d written (%d tiles)", baseZ, w.Count())

	// Detail zooms from the 5 m grid near the vineyards.
	for z := uint8(baseZ + 1); z <= detailZ; z++ {
		want := map[tiles.Tile]bool{}
		for _, d := range detail {
			ax0, ay0, ax1, ay1 := tiles.Range(z, d.MinX, d.MinY, d.MaxX, d.MaxY)
			for y := ay0; y <= ay1; y++ {
				for x := ax0; x <= ax1; x++ {
					want[tiles.Tile{Z: z, X: x, Y: y}] = true
				}
			}
		}
		list := make([]tiles.Tile, 0, len(want))
		for t := range want {
			list = append(list, t)
		}
		sort.Slice(list, func(i, j int) bool {
			if list[i].Y != list[j].Y {
				return list[i].Y < list[j].Y
			}
			return list[i].X < list[j].X
		})
		ss := 1
		if z == baseZ+1 {
			ss = 2
		}
		type result struct {
			t    tiles.Tile
			data []byte
			err  error
		}
		jobs := make(chan tiles.Tile)
		results := make(chan result)
		var wg sync.WaitGroup
		for wk := 0; wk < runtime.NumCPU(); wk++ {
			wg.Add(1)
			go func(wk int) {
				defer wg.Done()
				sample := sampler(wk)
				for t := range jobs {
					mo := tiles.NewMosaicSerial(t.Z, t.X, t.Y, ss, sample, base)
					data, err := tiles.EncodeTerrarium(mo.V)
					results <- result{t, data, err}
				}
			}(wk)
		}
		go func() {
			for _, t := range list {
				jobs <- t
			}
			close(jobs)
			wg.Wait()
			close(results)
		}()
		for r := range results {
			if r.err != nil {
				return r.err
			}
			if err := w.Add(r.t, r.data); err != nil {
				return err
			}
		}
		log.Printf("terrain: z%d %d detail tiles", z, len(list))
	}
	return w.Finish(path)
}
