package main

// extras builds the layers added after the first release: cadastral
// lieux-dits linked to the appellations, rivers and water bodies, BRGM
// geology, and Bordeaux appellations with the classified châteaux.

import (
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/paulmach/orb"
	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/dem"
	"winemap/internal/geo"
	"winemap/internal/geol"
	"winemap/internal/l93"
	"winemap/internal/shp"
	"winemap/internal/tiles"
)

type extrasConfig struct {
	inao, demDir, out                  string
	cadastre, hydro, geology, bordeaux string
	bordeauxDEM                        string
	chablis                            string // content/chablis-premier-cru.json
	chateauCoords                      string // content/bordeaux-chateau-coords.json
	only                               map[string]bool
}

// burgundy is the loaded Burgundy appellation geometry shared by the steps.
type burgundy struct {
	entries  []*aoc.Entry
	geoms    []entryGeom
	grades   *raster           // entry index + 1 of the top drawn village-or-better entry
	communes map[string]string // INSEE -> commune name, for communes with village-or-better ground
	bounds   geo.Bounds        // Lambert-93 box of the drawn village-or-better ground
}

func extras(c extrasConfig) error {
	start := time.Now()
	if err := os.MkdirAll(c.out, 0o755); err != nil {
		return err
	}
	want := func(s string) bool { return len(c.only) == 0 || c.only[s] }
	var bg *burgundy
	var err error
	if want("lieuxdits") || want("geology") {
		if want("lieuxdits") && !want("geology") {
			log.Printf("extras: warning: lieux-dits without the geology step get no geology shares; run -only geology,lieuxdits")
		}
		if bg, err = loadBurgundy(c); err != nil {
			return err
		}
		log.Printf("extras: burgundy raster %d chunks (%s)", len(bg.grades.chunks), time.Since(start).Round(time.Millisecond))
	}
	if want("geology") {
		if err := buildGeology(c, bg); err != nil {
			return fmt.Errorf("geology: %w", err)
		}
		log.Printf("extras: geology done (%s)", time.Since(start).Round(time.Millisecond))
	}
	if want("lieuxdits") {
		if err := buildLieuxDits(c, bg); err != nil {
			return fmt.Errorf("lieux-dits: %w", err)
		}
		log.Printf("extras: lieux-dits done (%s)", time.Since(start).Round(time.Millisecond))
	}
	// Only the Burgundy lieu-dit step consumes this temporary geology raster.
	geolRasterMem.r, geolRasterMem.legend = nil, nil
	if want("hydro") {
		if err := buildHydro(c); err != nil {
			return fmt.Errorf("hydro: %w", err)
		}
		log.Printf("extras: hydro done (%s)", time.Since(start).Round(time.Millisecond))
	}
	if want("rhone") {
		if err := buildRhone(c); err != nil {
			return fmt.Errorf("rhone: %w", err)
		}
	}
	if want("rhone-lieuxdits") {
		if err := buildRhoneLieuxDits(c); err != nil {
			return err
		}
	}
	if want("terrain") {
		if err := buildRegionTerrain(c); err != nil {
			return err
		}
	}
	if want("bordeaux") {
		if err := buildBordeaux(c); err != nil {
			return fmt.Errorf("bordeaux: %w", err)
		}
		log.Printf("extras: bordeaux done (%s)", time.Since(start).Round(time.Millisecond))
	}
	if want("bordeaux-terrain") {
		if err := buildBordeauxTerrain(c); err != nil {
			return fmt.Errorf("bordeaux-terrain: %w", err)
		}
	}
	return nil
}

func loadBurgundy(c extrasConfig) (*burgundy, error) {
	inao := c.inao
	idx, attrs, err := shp.ReadAttrs(inao, aoc.Keep)
	if err != nil {
		return nil, err
	}
	shapes, err := shp.ReadShapes(inao, idx)
	if err != nil {
		return nil, err
	}
	entries, geoms, recEntry, err := groupBurgundy(attrs, shapes)
	if err != nil {
		return nil, err
	}
	// same climats as climats.json, so lieux-dits and geology link to them
	if entries, geoms, err = addChablisClimats(c.chablis, c.cadastre, entries, geoms); err != nil {
		return nil, err
	}
	bg := &burgundy{entries: entries, geoms: geoms, grades: newRaster(), communes: map[string]string{}, bounds: geo.Empty()}
	for i, a := range attrs {
		if e := entries[recEntry[i]]; e.Grade >= aoc.Village {
			bg.communes[aoc.BurgundyCommuneCode(a)] = communeName(a["nomcom"])
		}
	}
	// paint in drawing order so the top feature wins, as on the map
	var order []int
	for i, e := range entries {
		if e.Drawn && e.Grade >= aoc.Village {
			order = append(order, i)
		}
	}
	key := func(e *aoc.Entry) int { return int(e.Grade)*10 + e.Rank + 1 }
	sort.SliceStable(order, func(a, b int) bool { return key(entries[order[a]]) < key(entries[order[b]]) })
	for _, i := range order {
		v := int16(i + 1)
		// paint record by record: the INAO records of one entry may overlap
		for _, rec := range geoms[i].records {
			eachCell(rec, func(x, y int) { bg.grades.set(x, y, v) })
			bg.bounds.Union(geo.RingsBounds(rec))
		}
	}
	return bg, nil
}

// communeName turns "VOSNE-ROMANEE" style INAO names into title case.
func communeName(s string) string {
	if s != strings.ToUpper(s) {
		return s
	}
	return prettyName(s)
}

// ---- names ----

var particles = map[string]bool{
	"de": true, "des": true, "du": true, "la": true, "le": true, "les": true, "l": true, "d": true,
	"aux": true, "au": true, "en": true, "sur": true, "sous": true, "a": true, "à": true, "et": true,
	"ou": true,
}

// prettyName title-cases an upper-case cadastre name, keeping French
// particles in lower case after the first word ("AU DESSUS DES MALCONSORTS"
// -> "Au Dessus des Malconsorts").
func prettyName(s string) string {
	words := strings.Fields(strings.ToLower(s))
	for wi, w := range words {
		parts := strings.Split(w, "-")
		for pi, p := range parts {
			sub := strings.Split(p, "'")
			for si, q := range sub {
				if q == "" {
					continue
				}
				first := wi == 0 && pi == 0 && si == 0
				if !first && particles[q] && si < len(sub)-1 {
					continue // l', d'
				}
				if !first && particles[q] && pi == 0 {
					continue
				}
				r := []rune(q)
				r[0] = []rune(strings.ToUpper(string(r[0])))[0]
				sub[si] = string(r)
			}
			parts[pi] = strings.Join(sub, "'")
		}
		words[wi] = strings.Join(parts, "-")
	}
	return strings.Join(words, " ")
}

// nameKey folds accents, case, punctuation and hyphens for matching
// cadastre names against INAO climat names.
func nameKey(s string) string {
	var b strings.Builder
	space := false
	for _, r := range aoc.Fold(s) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			space = false
		} else if !space && b.Len() > 0 {
			b.WriteByte(' ')
			space = true
		}
	}
	return strings.TrimSpace(b.String())
}

// bareKey is nameKey without a leading article, so "LA ROMANEE CONTI"
// matches "Romanée-Conti".
func bareKey(s string) string {
	k := nameKey(s)
	for _, a := range []string{"la ", "le ", "les ", "l "} {
		if strings.HasPrefix(k, a) {
			return k[len(a):]
		}
	}
	return k
}

// ---- geojson input ----

type gjFeature struct {
	Properties map[string]interface{} `json:"properties"`
	Geometry   *struct {
		Type        string          `json:"type"`
		Coordinates json.RawMessage `json:"coordinates"`
	} `json:"geometry"`
}

func readFeatures(path string) ([]gjFeature, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	var r io.Reader = f
	if strings.HasSuffix(path, ".gz") {
		zr, err := gzip.NewReader(f)
		if err != nil {
			return nil, err
		}
		defer zr.Close()
		r = zr
	}
	var fc struct {
		Features []gjFeature `json:"features"`
	}
	if err := json.NewDecoder(r).Decode(&fc); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	return fc.Features, nil
}

// polygons returns the polygons of a Polygon/MultiPolygon geometry as
// lon/lat rings (outer first).
func polygons(f gjFeature) ([][][][]float64, error) {
	if f.Geometry == nil {
		return nil, nil
	}
	switch f.Geometry.Type {
	case "Polygon":
		var p [][][]float64
		err := json.Unmarshal(f.Geometry.Coordinates, &p)
		return [][][][]float64{p}, err
	case "MultiPolygon":
		var mp [][][][]float64
		err := json.Unmarshal(f.Geometry.Coordinates, &mp)
		return mp, err
	}
	return nil, nil
}

// toL93Rings converts lon/lat polygons to Lambert-93 rings in the shapefile
// convention (outer clockwise, holes counter-clockwise).
func toL93Rings(polys [][][][]float64) []shp.Ring {
	var out []shp.Ring
	for _, poly := range polys {
		for ri, ring := range poly {
			if len(ring) < 4 {
				continue
			}
			r := make(shp.Ring, len(ring))
			for i, c := range ring {
				x, y := l93.FromLonLat(c[0], c[1])
				r[i] = shp.Point{X: x, Y: y}
			}
			if r[0] != r[len(r)-1] {
				r = append(r, r[0])
			}
			a := geo.SignedArea(r)
			if (ri == 0 && a > 0) || (ri > 0 && a < 0) {
				for i, j := 0, len(r)-1; i < j; i, j = i+1, j-1 {
					r[i], r[j] = r[j], r[i]
				}
			}
			out = append(out, r)
		}
	}
	return out
}

// worldLines converts Lambert-93 polylines to world coordinates.
func worldLines(ls [][]geo.Pt) orb.MultiLineString {
	var mls orb.MultiLineString
	for _, l := range ls {
		w := make(orb.LineString, len(l))
		for j, p := range l {
			lon, lat := l93.ToLonLat(p.X, p.Y)
			x, y := tiles.LonLatToWorld(lon, lat)
			w[j] = orb.Point{x, y}
		}
		mls = append(mls, w)
	}
	return mls
}

func writeVector(out, name, attribution string, layers *tiles.VectorLayers, fields []map[string]interface{}, minZ, maxZ uint8, b geo.Bounds) error {
	w, err := tiles.NewWriter(out, pmtiles.Mvt, pmtiles.Gzip)
	if err != nil {
		return err
	}
	w.Bounds = [4]float64{b.MinX, b.MinY, b.MaxX, b.MaxY}
	w.Center = [3]float64{(b.MinX + b.MaxX) / 2, (b.MinY + b.MaxY) / 2, float64(minZ + 2)}
	w.Metadata = map[string]interface{}{"name": name, "attribution": attribution, "vector_layers": fields}
	maxSize := 0
	err = tiles.BuildVector(layers, minZ, maxZ, func(t tiles.Tile, data []byte) error {
		if len(data) > maxSize {
			maxSize = len(data)
		}
		return w.Add(t, data)
	})
	if err != nil {
		return err
	}
	log.Printf("%s: %d tiles, largest %d KB", name, w.Count(), maxSize/1024)
	return w.Finish(filepath.Join(out, name+".pmtiles"))
}

// lonLatBounds widens a lon/lat box.
func lonLatBounds(bb [4]float64, b *geo.Bounds) {
	b.Extend(geo.Pt{X: bb[0], Y: bb[1]})
	b.Extend(geo.Pt{X: bb[2], Y: bb[3]})
}

// ---- lieux-dits ----

// Overlap is the share of a lieu-dit covered by an appellation entry.
type Overlap struct {
	ID    string  `json:"id"`
	Share float64 `json:"share"`
}

// GeolShare is the share of a legend unit under an area.
type GeolShare struct {
	N     int     `json:"n"` // index into geology.json legend
	Share float64 `json:"share"`
}

// LieuDit is one record of lieuxdits.json.
type LieuDit struct {
	ID       string      `json:"id"`
	Name     string      `json:"name"`
	Cadastre string      `json:"cadastre"` // name as written in the cadastre
	Commune  string      `json:"commune"`
	Insee    string      `json:"insee"`
	Village  string      `json:"village"`          // village appellation of the main overlap
	Grade    string      `json:"grade"`            // grade of the main overlap
	Main     string      `json:"main"`             // entry covering most of the lieu-dit
	Climat   string      `json:"climat,omitempty"` // INAO climat of the same name
	Vineyard float64     `json:"vineyard"`         // share inside village-or-better ground
	Overlaps []Overlap   `json:"overlaps"`
	Geology  []GeolShare `json:"geology,omitempty"`
	Stats
	Center [2]float64 `json:"center"`
	BBox   [4]float64 `json:"bbox"`
}

type ldGroup struct {
	name, insee string
	polys       [][][][]float64
}

func buildLieuxDits(c extrasConfig, bg *burgundy) error {
	groups := map[string]*ldGroup{}
	var keys []string
	for _, d := range aoc.Departments {
		feats, err := readFeatures(filepath.Join(c.cadastre, "lieux_dits-"+d+".json.gz"))
		if err != nil {
			return err
		}
		for _, f := range feats {
			insee, _ := f.Properties["commune"].(string)
			name, _ := f.Properties["nom"].(string)
			if _, ok := bg.communes[insee]; !ok || strings.TrimSpace(name) == "" {
				continue
			}
			p, err := polygons(f)
			if err != nil {
				return err
			}
			k := insee + "|" + nameKey(name)
			g := groups[k]
			if g == nil {
				g = &ldGroup{name: strings.TrimSpace(name), insee: insee}
				groups[k] = g
				keys = append(keys, k)
			}
			g.polys = append(g.polys, p...)
		}
		log.Printf("lieux-dits: D%s read, %d candidates so far", d, len(groups))
	}
	sort.Strings(keys)
	// INAO climat spellings by village, to restore accents
	climatName := map[string]map[string]*aoc.Entry{}
	for _, e := range bg.entries {
		if e.Climat == "" {
			continue
		}
		m := climatName[e.Village]
		if m == nil {
			m = map[string]*aoc.Entry{}
			climatName[e.Village] = m
		}
		if _, dup := m[bareKey(e.Climat)]; !dup {
			m[bareKey(e.Climat)] = e
		}
	}
	geolR := geolRasterMem.r

	type result struct {
		ld    *LieuDit
		rings []shp.Ring
	}
	results := make([]result, len(keys))
	var wg sync.WaitGroup
	jobs := make(chan int)
	for w := 0; w < runtime.NumCPU(); w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			s, _ := dem.Open(c.demDir)
			s.Cap = 24
			for i := range jobs {
				g := groups[keys[i]]
				rings := toL93Rings(g.polys)
				ld := linkLieuDit(g, rings, bg, climatName, geolR)
				if ld == nil {
					continue
				}
				b := geo.RingsBounds(rings)
				area := groundAreaHa(rings, b)
				ld.Stats = measure(rings, b, area, s)
				ld.Center = labelPoint(rings, area)
				ld.BBox = lonLatBox(b)
				results[i] = result{ld, rings}
			}
		}()
	}
	for i := range keys {
		jobs <- i
	}
	close(jobs)
	wg.Wait()

	var lds []*LieuDit
	layers := &tiles.VectorLayers{PolyLayer: "ld", LineLayer: "ld_line", PointLayer: "ld_label"}
	bounds := geo.Empty()
	seen := map[string]int{}
	for _, r := range results {
		if r.ld == nil {
			continue
		}
		ld := r.ld
		if n := seen[ld.ID]; n > 0 {
			ld.ID = fmt.Sprintf("%s-%d", ld.ID, n+1)
		}
		seen[ld.ID]++
		lds = append(lds, ld)
		gi := int(gradeOf(ld.Grade))
		matched := 0
		if ld.Climat != "" {
			matched = 1
		}
		props := map[string]interface{}{"id": ld.ID, "g": gi, "c": matched}
		// the polygon carries the name too, for hover popups
		polyProps := map[string]interface{}{"id": ld.ID, "g": gi, "c": matched, "n": ld.Name}
		layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: toWorld(r.rings), Props: polyProps, MinZoom: 12})
		layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: worldLines(geo.Outline(r.rings)), Props: props, MinZoom: 12})
		x, y := tiles.LonLatToWorld(ld.Center[0], ld.Center[1])
		layers.Points = append(layers.Points, tiles.PointFeature{Geom: orb.Point{x, y},
			Props: map[string]interface{}{"id": ld.ID, "g": gi, "c": matched, "n": ld.Name, "a": ld.AreaHa}, MinZoom: 13})
		lonLatBounds(ld.BBox, &bounds)
	}
	log.Printf("lieux-dits: %d linked of %d candidates", len(lds), len(keys))
	if err := writeJSON(filepath.Join(c.out, "lieuxdits.json"), map[string]interface{}{
		"source":  "cadastre Etalab lieux-dits (PCI, Licence Ouverte 2.0) × INAO délimitation parcellaire, IGN RGE ALTI 5 m",
		"built":   time.Now().UTC().Format(time.RFC3339),
		"entries": lds,
	}); err != nil {
		return err
	}
	fields := []map[string]interface{}{
		{"id": "ld", "fields": map[string]string{"id": "String", "g": "Number", "c": "Number", "n": "String"}},
		{"id": "ld_line", "fields": map[string]string{"id": "String", "g": "Number", "c": "Number"}},
		{"id": "ld_label", "fields": map[string]string{"id": "String", "g": "Number", "c": "Number", "n": "String", "a": "Number"}},
	}
	return writeVector(c.out, "lieuxdits", "cadastre Etalab (Licence Ouverte)", layers, fields, 11, 14, bounds)
}

func gradeOf(key string) aoc.Grade {
	for g := aoc.Regional; g <= aoc.Grand; g++ {
		if g.String() == key {
			return g
		}
	}
	return aoc.Regional
}

// minVineyard is the share of a lieu-dit that must lie in village-or-better
// ground for it to be kept.
const minVineyard = 0.2

func linkLieuDit(g *ldGroup, rings []shp.Ring, bg *burgundy, climatName map[string]map[string]*aoc.Entry, geolR *raster) *LieuDit {
	if len(rings) == 0 {
		return nil
	}
	counts := map[int16]int{}
	gcounts := map[int16]int{}
	total := 0
	eachCell(rings, func(i, j int) {
		total++
		counts[bg.grades.get(i, j)]++
		if geolR != nil {
			gcounts[geolR.get(i, j)]++
		}
	})
	if total == 0 {
		return nil
	}
	vin := total - counts[0]
	if float64(vin)/float64(total) < minVineyard {
		return nil
	}
	ld := &LieuDit{Cadastre: g.name, Insee: g.insee, Commune: bg.communes[g.insee], Vineyard: round(float64(vin)/float64(total), 2)}
	var main int16
	for v, n := range counts {
		if v == 0 {
			continue
		}
		if main == 0 || n > counts[main] || (n == counts[main] && v < main) {
			main = v
		}
		if share := float64(n) / float64(total); share >= 0.05 {
			ld.Overlaps = append(ld.Overlaps, Overlap{bg.entries[v-1].ID, round(share, 2)})
		}
	}
	sort.Slice(ld.Overlaps, func(a, b int) bool {
		if ld.Overlaps[a].Share != ld.Overlaps[b].Share {
			return ld.Overlaps[a].Share > ld.Overlaps[b].Share
		}
		return ld.Overlaps[a].ID < ld.Overlaps[b].ID
	})
	me := bg.entries[main-1]
	ld.Main, ld.Grade, ld.Village = me.ID, me.GradeKey, me.Village
	if ld.Village == "" {
		ld.Village = me.App
	}
	key := bareKey(g.name)
	ld.Name = prettyName(g.name)
	// an INAO climat (or grand cru) of the same name in an overlapping
	// entry, else a climat anywhere in the village
	for v := range counts {
		if v == 0 {
			continue
		}
		e := bg.entries[v-1]
		switch {
		case e.Climat != "" && bareKey(e.Climat) == key:
			ld.Name, ld.Climat = e.Climat, e.ID
		case e.Climat == "" && e.Grade == aoc.Grand && bareKey(e.Name) == key:
			ld.Name, ld.Climat = e.Name, e.ID
		}
	}
	if ld.Climat == "" {
		if e := climatName[ld.Village][key]; e != nil {
			ld.Name, ld.Climat = e.Climat, e.ID
		}
	}
	idName := ld.Name
	if g.insee == "89068" {
		// The newly linked climats omit the cadastral article; keep saved
		// links to the four existing lieu-dit IDs valid.
		switch g.name {
		case "LES BEUGNONS", "LES CHATAINS", "LES FORETS", "LES RONCIERES":
			idName = g.name
		}
	}
	ld.ID = "ld-" + g.insee + "-" + aoc.Slug(idName)
	ld.Geology = topGeology(gcounts, total, geolRasterMem.legend)
	return ld
}

// topGeology returns up to three legend units covering at least 5 %,
// merging units with the same Korean label (the same formation is a
// separate unit in each department and map sheet).
func topGeology(counts map[int16]int, total int, legend []GeolUnit) []GeolShare {
	byLabel := map[string]*GeolShare{}
	best := map[string]int{}
	for v, n := range counts {
		if v == 0 {
			continue
		}
		u := int(v) - 1
		k := legend[u].Ko
		g := byLabel[k]
		if g == nil {
			g = &GeolShare{N: u}
			byLabel[k] = g
		}
		g.Share += float64(n)
		if n > best[k] || (n == best[k] && u < g.N) {
			best[k], g.N = n, u
		}
	}
	var out []GeolShare
	for _, g := range byLabel {
		if share := g.Share / float64(total); share >= 0.05 {
			out = append(out, GeolShare{g.N, round(share, 2)})
		}
	}
	sort.Slice(out, func(a, b int) bool {
		if out[a].Share != out[b].Share {
			return out[a].Share > out[b].Share
		}
		return out[a].N < out[b].N
	})
	if len(out) > 3 {
		out = out[:3]
	}
	return out
}

// ---- geology ----

// geologyMinZoom: below z10 the 1:50 000 polygons make tiles of several
// hundred KB; the layer is a close-up layer anyway.
const geologyMinZoom = 10

// GeolUnit is one legend entry of geology.json.
type GeolUnit struct {
	Dept     string `json:"dept"`
	Notation string `json:"notation"`
	Descr    string `json:"descr"`
	Lith     string `json:"lith"`
	Ko       string `json:"ko"`
	Color    string `json:"color"`
}

// geolRasterMem hands the painted legend raster from the geology step to
// the lieux-dits step of the same run.
var geolRasterMem struct {
	legend []GeolUnit
	r      *raster
}

func buildGeology(c extrasConfig, bg *burgundy) error {
	rhEntries, rhGeoms, _, err := loadRhoneGeometry(c)
	if err != nil {
		return err
	}
	rhMask := newRaster()
	for _, g := range rhGeoms {
		for _, rec := range g.records {
			eachCell(rec, func(x, y int) { rhMask.set(x, y, 1) })
		}
	}

	var legend []GeolUnit
	legendIdx := map[string]int{}
	layers := &tiles.VectorLayers{PolyLayer: "geol"}
	gr := newRaster()
	pad := 2000.0
	keepB := geo.Bounds{MinX: bg.bounds.MinX - pad, MinY: bg.bounds.MinY - pad, MaxX: bg.bounds.MaxX + pad, MaxY: bg.bounds.MaxY + pad}
	bounds := geo.Empty()
	depts := []string{"021", "071", "089", "033", "007", "026", "030", "042", "069", "084"}
	type piece struct {
		rings []shp.Ring
		n     int
	}
	var pieces []piece
	for _, d := range depts {
		base := filepath.Join(c.geology, d, "GEO050K_HARM_"+d+"_S_FGEOL_2154")
		idx, attrs, err := shp.ReadAttrs(base, func(map[string]string) bool { return true })
		if err != nil {
			return err
		}
		shapes, err := shp.ReadShapes(base, idx)
		if err != nil {
			return err
		}
		kept := 0
		for i, rings := range shapes {
			if len(rings) == 0 {
				continue
			}
			b := geo.RingsBounds(rings)
			// Burgundy stays clipped to its vineyards; Rhône to the service extent.
			rhoneDept := d != "021" && d != "071" && d != "089" && d != "033"
			if rhoneDept && !b.Intersects(rhoneBoundsL93()) {
				continue
			}
			if !rhoneDept && d != "033" && !b.Intersects(keepB) {
				continue
			}
			a := attrs[i]
			descr := geol.Latin1(a["DESCR"])
			lk := d + "|" + a["NOTATION"] + "|" + descr
			n, ok := legendIdx[lk]
			if !ok {
				n = len(legend)
				legendIdx[lk] = n
				lith := geol.Classify(descr)
				legend = append(legend, GeolUnit{Dept: d, Notation: geol.Latin1(a["NOTATION"]), Descr: descr,
					Lith: lith, Ko: geol.Label(descr), Color: geol.CMYKHex(a["C_FOND"], a["M_FOND"], a["J_FOND"], a["N_FOND"], lith)})
			}
			if legend[n].Lith == "water" {
				continue // drawn by the hydro layer
			}
			pieces = append(pieces, piece{rings, n})
			kept++
		}
		log.Printf("geology: D%s %d of %d polygons", d, kept, len(shapes))
	}
	for _, p := range pieces {
		u := legend[p.n]
		mp := toWorld(p.rings)
		if len(mp) == 0 {
			continue
		}
		layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: mp, Props: map[string]interface{}{"n": p.n, "k": u.Lith, "c": u.Color}, MinZoom: geologyMinZoom})
		b := geo.RingsBounds(p.rings)
		lonLatBounds(lonLatBox(b), &bounds)
		// paint the legend raster only where the appellation raster has data
		if b.Intersects(bg.bounds) || b.Intersects(rhoneBoundsL93()) {
			v := int16(p.n + 1)
			eachCell(p.rings, func(i, j int) {
				if bg.grades.hasChunk(i, j) || rhMask.hasChunk(i, j) {
					gr.set(i, j, v)
				}
			})
		}
	}
	geolRasterMem.legend, geolRasterMem.r = legend, gr

	// dominant units per drawn village-or-better climat
	perClimat := map[string][]GeolShare{}
	for i, e := range bg.entries {
		if !e.Drawn || e.Grade < aoc.Village {
			continue
		}
		counts := map[int16]int{}
		total := 0
		for _, rec := range bg.geoms[i].records {
			eachCell(rec, func(x, y int) {
				total++
				counts[gr.get(x, y)]++
			})
		}
		if total > 0 {
			if g := topGeology(counts, total, legend); len(g) > 0 {
				perClimat[e.ID] = g
			}
		}
	}

	for i, e := range rhEntries {
		counts := map[int16]int{}
		total := 0
		for _, rec := range rhGeoms[i].records {
			eachCell(rec, func(x, y int) { total++; counts[gr.get(x, y)]++ })
		}
		if total > 0 {
			if g := topGeology(counts, total, legend); len(g) > 0 {
				perClimat[e.ID] = g
			}
		}
	}
	if err := writeJSON(filepath.Join(c.out, "geology.json"), map[string]interface{}{
		"source":  "BRGM BD Charm-50 (carte géologique harmonisée 1/50 000, D21·D71·D89·D33·D07·D26·D30·D42·D69·D84), Etalab 2.0",
		"built":   time.Now().UTC().Format(time.RFC3339),
		"liths":   geol.Liths,
		"legend":  legend,
		"climats": perClimat,
	}); err != nil {
		return err
	}
	fields := []map[string]interface{}{{"id": "geol", "fields": map[string]string{"n": "Number", "k": "String", "c": "String"}}}
	return writeVector(c.out, "geology", "BRGM BD Charm-50 (Etalab 2.0)", layers, fields, geologyMinZoom, 14, bounds)
}

// ---- hydro ----

func buildHydro(c extrasConfig) error {
	layers := &tiles.VectorLayers{PolyLayer: "water", LineLayer: "river"}
	bounds := geo.Empty()
	for _, f := range []string{"cours_d_eau.geojson", "cours_d_eau-33.geojson", "cours_d_eau-rhone.geojson"} {
		feats, err := readFeatures(filepath.Join(c.hydro, f))
		if err != nil {
			return err
		}
		for _, ft := range feats {
			if ft.Geometry == nil || ft.Geometry.Type != "MultiLineString" {
				continue
			}
			var mls [][][]float64
			if err := json.Unmarshal(ft.Geometry.Coordinates, &mls); err != nil {
				return err
			}
			imp := 6
			if s, ok := ft.Properties["importance"].(string); ok {
				if v, err := strconv.Atoi(s); err == nil {
					imp = v
				}
			}
			name, _ := ft.Properties["toponyme"].(string)
			var geom orb.MultiLineString
			for _, l := range mls {
				ls := make(orb.LineString, len(l))
				for i, p := range l {
					x, y := tiles.LonLatToWorld(p[0], p[1])
					ls[i] = orb.Point{x, y}
					bounds.Extend(geo.Pt{X: p[0], Y: p[1]})
				}
				geom = append(geom, ls)
			}
			mz := map[int]uint8{1: 6, 2: 7, 3: 9, 4: 10, 5: 11}[imp]
			if mz == 0 {
				mz = 12
			}
			layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: geom, Props: map[string]interface{}{"n": name, "i": imp}, MinZoom: mz})
		}
		log.Printf("hydro: %s %d rivers", f, len(feats))
	}
	for _, f := range []string{"surface.geojson", "surface-33.geojson", "surface-rhone.geojson"} {
		feats, err := readFeatures(filepath.Join(c.hydro, f))
		if err != nil {
			return err
		}
		kept := 0
		for _, ft := range feats {
			polys, err := polygons(ft)
			if err != nil {
				return err
			}
			rings := toL93Rings(polys)
			if len(rings) == 0 {
				continue
			}
			b := geo.RingsBounds(rings)
			ha := groundAreaHa(rings, b)
			if ha < 0.1 {
				continue
			}
			mz := uint8(12)
			switch {
			case ha > 50:
				mz = 8
			case ha > 5:
				mz = 10
			}
			layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: toWorld(rings), Props: map[string]interface{}{}, MinZoom: mz})
			kept++
		}
		log.Printf("hydro: %s %d of %d surfaces", f, kept, len(feats))
	}
	fields := []map[string]interface{}{
		{"id": "water", "fields": map[string]string{}},
		{"id": "river", "fields": map[string]string{"n": "String", "i": "Number"}},
	}
	return writeVector(c.out, "hydro", "IGN BD TOPO (Licence Ouverte)", layers, fields, 6, 14, bounds)
}

// ---- Bordeaux ----

// BxIndexEntry is one appellation of bordeaux.json.
type BxIndexEntry struct {
	*aoc.BxEntry
	AreaHa *float64    `json:"area_ha,omitempty"`
	Center *[2]float64 `json:"center,omitempty"`
	BBox   *[4]float64 `json:"bbox,omitempty"`
}

func buildBordeauxTerrain(c extrasConfig) error {
	store, err := dem.Open(c.bordeauxDEM)
	if err != nil {
		return err
	}
	// Catch missing or misplaced DEM input before the mosaic fills NoData.
	x, y := l93.FromLonLat(-0.155, 44.894)
	if _, ok := store.Elevation(x, y); !ok {
		return fmt.Errorf("missing Saint-Émilion DEM sample in %s", c.bordeauxDEM)
	}
	raw, err := os.ReadFile(filepath.Join(c.out, "bordeaux.json"))
	if err != nil {
		return err
	}
	var index struct{ Entries []BxIndexEntry }
	if err := json.Unmarshal(raw, &index); err != nil {
		return err
	}
	bounds := geo.Empty()
	var detail []geo.Bounds
	for _, e := range index.Entries {
		if e.BBox == nil {
			continue
		}
		bb := *e.BBox
		lonLatBounds(bb, &bounds)
		if e.Drawn {
			detail = append(detail, geo.Bounds{MinX: bb[0] - .04, MinY: bb[1] - .03, MaxX: bb[2] + .04, MaxY: bb[3] + .03})
		}
	}
	if len(detail) == 0 {
		return fmt.Errorf("no Bordeaux appellation bounds")
	}
	return buildTerrain(c.bordeauxDEM, bounds, detail, filepath.Join(c.out, "bordeaux-terrain.pmtiles"))
}

// Chateau is one classified château of bordeaux.json.
type Chateau struct {
	ID       string      `json:"id"`
	Name     string      `json:"name"`
	Class    string      `json:"class"`
	Tier     interface{} `json:"tier"`
	LonLat   *[2]float64 `json:"lonlat"`
	CoordSrc string      `json:"coord_src,omitempty"`
	AOC      string      `json:"aoc,omitempty"`
	Wikidata string      `json:"wikidata,omitempty"`
}

func buildBordeaux(c extrasConfig) error {
	idx, attrs, err := shp.ReadAttrs(c.inao, aoc.KeepBordeaux)
	if err != nil {
		return err
	}
	shapes, err := shp.ReadShapes(c.inao, idx)
	if err != nil {
		return err
	}
	entries, recEntry, unknown := aoc.GroupBordeaux(attrs)
	if len(unknown) > 0 {
		return fmt.Errorf("unknown Gironde denominations %q", unknown)
	}
	geoms := make([]entryGeom, len(entries))
	for i, rings := range shapes {
		if recEntry[i] < 0 {
			continue
		}
		g := &geoms[recEntry[i]]
		addGeometry(g, rings)
	}
	index := make([]BxIndexEntry, len(entries))
	var wg sync.WaitGroup
	for i := range entries {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			if len(geoms[i].rings) == 0 {
				index[i] = BxIndexEntry{BxEntry: entries[i]}
				return
			}
			b := geo.RingsBounds(geoms[i].rings)
			area := groundAreaHa(geoms[i].rings, b)
			ha, bb, center := round(area, 1), lonLatBox(b), labelPoint(geoms[i].rings, area)
			index[i] = BxIndexEntry{BxEntry: entries[i], AreaHa: &ha, BBox: &bb, Center: &center}
		}(i)
	}
	wg.Wait()

	layers := &tiles.VectorLayers{PolyLayer: "bx", LineLayer: "bx_line", PointLayer: "bx_label"}
	bounds := geo.Empty()
	for i, e := range index {
		if !e.Drawn {
			continue
		}
		// r: sub-region, coloured on the map (메독, 그라브, 리부르네 ...)
		props := map[string]interface{}{"id": e.ID, "t": int(e.Tier), "s": int(e.Tier) * 10, "r": e.Region}
		pz := map[aoc.BxTier]uint8{aoc.BxRegional: 5, aoc.BxDistrict: 6, aoc.BxCommunal: 7}[e.Tier]
		for _, rec := range geoms[i].records {
			if mp := toWorld(rec); len(mp) > 0 {
				layers.Polys = append(layers.Polys, tiles.PolyFeature{Geom: mp, Props: props, MinZoom: pz})
			}
		}
		layers.Lines = append(layers.Lines, tiles.LineFeature{Geom: worldLines(geo.Outline(geoms[i].rings)), Props: props, MinZoom: pz + 1})
		if e.Tier > aoc.BxRegional {
			x, y := tiles.LonLatToWorld(e.Center[0], e.Center[1])
			layers.Points = append(layers.Points, tiles.PointFeature{Geom: orb.Point{x, y},
				Props: map[string]interface{}{"id": e.ID, "t": int(e.Tier), "n": e.Name, "ko": e.Ko}, MinZoom: map[aoc.BxTier]uint8{aoc.BxDistrict: 8, aoc.BxCommunal: 9}[e.Tier]})
		}
		lonLatBounds(*e.BBox, &bounds)
	}

	chateaux, err := loadChateaux(filepath.Join(c.bordeaux, "chateaux.json"), c.chateauCoords, index, geoms)
	if err != nil {
		return err
	}
	regions := map[string]string{}
	for k, v := range aoc.BxRegionNames {
		regions[k] = v
	}
	if err := writeJSON(filepath.Join(c.out, "bordeaux.json"), map[string]interface{}{
		"source":   "INAO délimitation parcellaire (Gironde); classements: fr.wikipedia; coordonnées: Wikidata (CC0), IGN BD TOPO, BAN (Licence Ouverte), sites officiels des châteaux, OpenStreetMap (ODbL, 3 châteaux)",
		"built":    time.Now().UTC().Format(time.RFC3339),
		"regions":  regions,
		"entries":  index,
		"chateaux": chateaux,
	}); err != nil {
		return err
	}
	fields := []map[string]interface{}{
		{"id": "bx", "fields": map[string]string{"id": "String", "t": "Number", "s": "Number", "r": "String"}},
		{"id": "bx_line", "fields": map[string]string{"id": "String", "t": "Number", "s": "Number", "r": "String"}},
		{"id": "bx_label", "fields": map[string]string{"id": "String", "t": "Number", "n": "String", "ko": "String"}},
	}
	return writeVector(c.out, "bordeaux", "INAO (Licence Ouverte)", layers, fields, 5, 14, bounds)
}

// classRegions are the sub-regions each classification can lie in.
var classRegions = map[string]map[string]bool{
	"medoc1855":        {"medoc": true, "graves": true}, // Haut-Brion is in Pessac
	"sauternes1855":    {"graves": true},
	"graves1959":       {"graves": true},
	"saintemilion2022": {"libournais": true},
}

// rawChateau is one entry of the collected classification list.
type rawChateau struct {
	Name     string      `json:"name"`
	Class    string      `json:"class"`
	Tier     interface{} `json:"tier"`
	QID      string      `json:"qid"`
	LonLat   []float64   `json:"lonlat"`
	CoordSrc string      `json:"coord_src"`
}

// chateauCoord is a coordinate in content/bordeaux-chateau-coords.json that
// replaces the collected one for a classified château: the collected list had
// none, or a namesake's. Address and Sources record where it comes from.
type chateauCoord struct {
	Name     string    `json:"name"`
	Class    string    `json:"class"`
	LonLat   []float64 `json:"lonlat"`
	CoordSrc string    `json:"coord_src"`
	Address  string    `json:"address"`
	Sources  []string  `json:"sources"`
}

// applyChateauCoords replaces the coordinate of each named château. A name that
// is not in the list, a duplicated name, or an incomplete record is an error:
// a silently skipped fix would leave the old pin without anyone noticing.
func applyChateauCoords(raw []rawChateau, fixes []chateauCoord) error {
	seen := map[string]bool{}
	for _, f := range fixes {
		key := f.Class + "/" + f.Name
		switch {
		case f.Name == "" || f.Class == "":
			return fmt.Errorf("fix without name or class")
		case len(f.LonLat) != 2 || f.CoordSrc == "" || f.Address == "" || len(f.Sources) == 0:
			return fmt.Errorf("%s: lonlat, coord_src, address and sources are required", key)
		case seen[key]:
			return fmt.Errorf("%s: listed twice", key)
		}
		seen[key] = true
		found := false
		for i := range raw {
			if raw[i].Name == f.Name && raw[i].Class == f.Class {
				raw[i].LonLat, raw[i].CoordSrc = f.LonLat, f.CoordSrc
				found = true
			}
		}
		if !found {
			return fmt.Errorf("%s: not in the collected list", key)
		}
	}
	return nil
}

// loadChateaux reads the collected classification list and places each
// château in the most specific drawn appellation around its coordinates.
// A château's buildings are often outside the delimited parcels, so nearby
// points (up to 1.5 km) are tried when the exact point is not inside.
func loadChateaux(path, coordsPath string, index []BxIndexEntry, geoms []entryGeom) ([]Chateau, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var raw []rawChateau
	if err := json.Unmarshal(b, &raw); err != nil {
		return nil, err
	}
	if coordsPath != "" {
		cb, err := os.ReadFile(coordsPath)
		if err != nil {
			return nil, err
		}
		var fixes []chateauCoord
		if err := json.Unmarshal(cb, &fixes); err != nil {
			return nil, fmt.Errorf("%s: %w", coordsPath, err)
		}
		if err := applyChateauCoords(raw, fixes); err != nil {
			return nil, fmt.Errorf("%s: %w", coordsPath, err)
		}
	}
	bbs := make([]geo.Bounds, len(geoms))
	for i := range geoms {
		bbs[i] = geo.RingsBounds(geoms[i].rings)
	}
	inside := func(x, y float64) int {
		best := -1
		for i, e := range index {
			if !e.Drawn || e.Tier == aoc.BxRegional {
				continue
			}
			bb := bbs[i]
			if x < bb.MinX || x > bb.MaxX || y < bb.MinY || y > bb.MaxY {
				continue
			}
			if best >= 0 && index[best].Tier >= e.Tier {
				continue
			}
			if geo.Contains(geoms[i].rings, geo.Pt{X: x, Y: y}) {
				best = i
			}
		}
		return best
	}
	var out []Chateau
	ids := map[string]int{}
	for _, r := range raw {
		ch := Chateau{Name: r.Name, Class: r.Class, Tier: r.Tier, CoordSrc: r.CoordSrc, Wikidata: r.QID}
		ch.ID = "ch-" + aoc.Slug(r.Name)
		if n := ids[ch.ID]; n > 0 {
			ch.ID = fmt.Sprintf("%s-%d", ch.ID, n+1)
		}
		ids[ch.ID]++
		if len(r.LonLat) == 2 {
			ll := [2]float64{r.LonLat[0], r.LonLat[1]}
			ch.LonLat = &ll
			x, y := l93.FromLonLat(ll[0], ll[1])
			best := inside(x, y)
			// not inside any parcel: take the closest ring of points that
			// reaches an appellation (most specific tier on that ring)
			for d := 100.0; d <= 1500 && best < 0; d += 100 {
				for k := 0; k < 16; k++ {
					a := float64(k) * math.Pi / 8
					if i := inside(x+d*math.Cos(a), y+d*math.Sin(a)); i >= 0 && (best < 0 || index[i].Tier > index[best].Tier) {
						best = i
					}
				}
			}
			if best >= 0 {
				ch.AOC = index[best].ID
			}
			// a coordinate that lands outside the classification's area is
			// a wrong match (namesake hamlet); drop it rather than mislead
			if best < 0 || !classRegions[r.Class][index[best].Region] {
				ch.LonLat, ch.AOC, ch.CoordSrc = nil, "", "rejected:"+r.CoordSrc
			}
		}
		out = append(out, ch)
	}
	return out, nil
}
