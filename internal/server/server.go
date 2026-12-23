// Package server serves the climat index, the search API and the map tiles.
package server

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
	"winemap/internal/share"

	"github.com/paulmach/orb/geojson"
	"github.com/paulmach/orb/maptile"
	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/dem"
	"winemap/internal/tiles"
)

// Entry mirrors one record of climats.json.
type Entry struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Climat      string     `json:"climat,omitempty"`
	Official    string     `json:"official"`
	Ko          string     `json:"ko,omitempty"`
	Aliases     []string   `json:"aliases,omitempty"`
	App         string     `json:"app"`
	Grade       string     `json:"grade"`
	Village     string     `json:"village"`
	Region      string     `json:"region"`
	Communes    []string   `json:"communes"`
	Kind        string     `json:"kind"`
	Drawn       bool       `json:"drawn"`
	Parent      string     `json:"parent,omitempty"`
	Approx      bool       `json:"approx,omitempty"`
	AreaHa      float64    `json:"area_ha"`
	ElevMin     float64    `json:"elev_min"`
	ElevMean    float64    `json:"elev_mean"`
	ElevMax     float64    `json:"elev_max"`
	SlopeMean   float64    `json:"slope_mean"`
	SlopeP90    float64    `json:"slope_p90"`
	Aspect      float64    `json:"aspect"`
	AspectLabel string     `json:"aspect_label"`
	Center      [2]float64 `json:"center"`
	BBox        [4]float64 `json:"bbox"`
}

// Index mirrors climats.json.
type Index struct {
	Source  string            `json:"source"`
	Built   string            `json:"built"`
	Regions map[string]string `json:"regions"`
	Entries []Entry           `json:"entries"`
}

// Server holds the loaded data.
type Server struct {
	origins   *OriginCatalog
	vineyards *vineyardData
	// Static vineyard vector tiles (optional); nil keeps clients on /api/us-vineyards.
	vineyardTiles *tiles.Reader
	index         Index
	byID          map[string]*Entry
	children      map[string][]string
	folded        []searchKey
	labelKeys     []labelKey

	indexGz   []byte
	indexETag string

	climats         *tiles.Reader
	geography       map[string]*tiles.Reader
	terrainArchives map[string]terrainArchive
	franceTerrain   map[string]terrainArchive
	webDir          string

	// 5 m elevation grid for profiles (optional)
	dem *dem.Store

	hitMu    sync.Mutex
	hitTiles map[maptile.Tile][]*geojson.Feature

	gzMu    sync.Mutex
	gzCache map[string]gzEntry

	champagne *champagneData
	ava       *avaData
	priorat   *prioratData
	france    franceData
	ext       extras
	content   content

	// Priorat is large, so its JSON, gzip form and ETag are built once at load time.
	prioratBody []byte
	prioratGz   []byte
	prioratETag string

	dataVersion string
	mounts      []func(*http.ServeMux)
	customers   CustomerPages
}

// CustomerPages looks up the customer page at /w/{slug}: whether its finished
// custom page is due instead of the template, and the https origins that may
// frame it besides this site.
type CustomerPages func(slug string) (custom bool, frameOrigins []string, ok bool)

// ServeCustomers turns on /w/{slug} for the pages that lookup knows.
func (s *Server) ServeCustomers(lookup CustomerPages) { s.customers = lookup }

// Mount adds routes registered by another package (the IGN tile relay).
func (s *Server) Mount(routes func(*http.ServeMux)) { s.mounts = append(s.mounts, routes) }

// Open loads the build directory; webDir may be empty (API only).
func Open(dataDir, webDir string) (*Server, error) {
	raw, err := os.ReadFile(filepath.Join(dataDir, "climats.json"))
	if err != nil {
		return nil, err
	}
	s := &Server{dataVersion: dataVersion(dataDir), byID: map[string]*Entry{}, children: map[string][]string{}, webDir: webDir, hitTiles: map[maptile.Tile][]*geojson.Feature{}}
	if err := json.Unmarshal(raw, &s.index); err != nil {
		return nil, fmt.Errorf("climats.json: %w", err)
	}
	for i := range s.index.Entries {
		e := &s.index.Entries[i]
		e.Ko = koName(e)
		// Laroche labels use the plural; INAO names this climat Blanchot.
		// https://larochewines.com/cuvee/les-blanchots/
		if e.ID == "chablis-grand-cru-blanchot" {
			e.Aliases = append(e.Aliases, "Les Blanchots", "Chablis Grand Cru Les Blanchots")
		}
		s.byID[e.ID] = e
		if e.Parent != "" {
			s.children[e.Parent] = append(s.children[e.Parent], e.ID)
		}
	}
	s.mounts = append(s.mounts, canopyMount(filepath.Join(dataDir, "canopy-grand-cru")))
	if err := s.loadGeography(dataDir); err != nil {
		return nil, err
	}
	s.buildSearch()
	s.buildLabelKeys()
	// served index = pipeline output plus the Korean readings
	if raw, err = json.Marshal(s.index); err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
	zw.Write(raw)
	zw.Close()
	s.indexGz = buf.Bytes()
	h := sha256.Sum256(raw)
	s.indexETag = `"` + hex.EncodeToString(h[:8]) + `"`
	if s.climats, err = tiles.OpenReader(filepath.Join(dataDir, "climats.pmtiles")); err != nil {
		return nil, err
	}
	s.terrainArchives = map[string]terrainArchive{
		"terrain":                   {tileSize: tiles.TerrainSize, attribution: "IGN RGE ALTI"},
		"bordeaux-terrain":          {tileSize: tiles.TerrainSize, attribution: "IGN RGE ALTI"},
		"france-terrain-unified":    {tileSize: tiles.TerrainSize, attribution: "IGN RGE ALTI · Mapzen Terrain Tiles"},
		"ava-terrain-napa":          {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-sonoma":        {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-willamette":    {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-paso-robles":   {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-santa-barbara": {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-walla-walla":   {tileSize: 512, attribution: "USGS 3DEP"},
		"ava-terrain-finger-lakes":  {tileSize: 512, attribution: "USGS 3DEP"},
		"us-ava-terrain":            {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"ribera-terrain":            {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"rioja-terrain":             {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"galicia-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"italy-terrain":             {tileSize: 256, attribution: "INGV TINITALY 1.1 CC BY 4.0 · Mapzen Terrain Tiles"},
		"priorat-terrain":           {tileSize: 512, attribution: "ICGC CC BY 4.0 · Mapzen Terrain Tiles"},
		"great-southern-terrain":    {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"rhineland-terrain":         {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"germany-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"austria-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"portugal-terrain":          {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"madeira-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"maipo-terrain":             {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"colchagua-terrain":         {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"uco-valley-terrain":        {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"mendoza-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"chile-wine-terrain":        {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"argentina-wine-terrain":    {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"barossa-terrain":           {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"adelaide-hills-terrain":    {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"hunter-terrain":            {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"mclaren-vale-terrain":      {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"margaret-river-terrain":    {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"yarra-valley-terrain":      {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"tasmania-terrain":          {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"stellenbosch-terrain":      {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"swartland-terrain":         {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"walker-bay-terrain":        {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"south-africa-terrain":      {tileSize: 256, attribution: "Mapzen Terrain Tiles"},
		"marlborough-terrain":       {tileSize: 512, attribution: "LINZ CC BY 4.0"},
		"central-otago-terrain":     {tileSize: 512, attribution: "LINZ CC BY 4.0"},
		"hawkes-bay-terrain":        {tileSize: 512, attribution: "LINZ CC BY 4.0"},
		"new-zealand-terrain":       {tileSize: 512, attribution: "LINZ CC BY 4.0"},
	}
	for name, archive := range s.terrainArchives {
		rd, err := tiles.OpenReader(filepath.Join(dataDir, name+".pmtiles"))
		if name != "terrain" && os.IsNotExist(err) {
			continue
		}
		if err != nil {
			s.Close()
			return nil, err
		}
		archive.Reader, archive.overzoom = rd, newLRU(256)
		s.terrainArchives[name] = archive
	}
	if err := s.loadFranceTerrain(dataDir); err != nil {
		return nil, err
	}
	if st, err := os.Stat(filepath.Join(dataDir, "dem")); err == nil && st.IsDir() {
		if s.dem, err = dem.Open(filepath.Join(dataDir, "dem")); err != nil {
			return nil, err
		}
	}
	if err := s.loadChampagne(dataDir); err != nil {
		return nil, err
	}
	if err := s.loadExtras(dataDir); err != nil {
		return nil, err
	}
	if err := s.loadFrance(dataDir); err != nil {
		s.Close()
		return nil, err
	}
	if err := s.loadUSVineyards(dataDir); err != nil {
		return nil, err
	}
	if err := s.loadVineyardTiles(dataDir); err != nil {
		return nil, err
	}
	if err := s.loadPriorat(dataDir); err != nil {
		return nil, err
	}
	if err := s.loadAVA(dataDir); err != nil {
		return nil, err
	}
	return s, nil
}

// Close releases the tile archives.
func (s *Server) Close() {
	s.climats.Close()
	for _, archive := range s.terrainArchives {
		if archive.Reader != nil {
			archive.Close()
		}
	}
	s.closeFranceTerrain()
	s.closeExtras()
	if s.vineyardTiles != nil {
		s.vineyardTiles.Close()
	}
	for _, reader := range s.geography {
		reader.Close()
	}
}

// Handler returns the HTTP routes.
func (s *Server) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/version", s.handleVersion)
	mux.HandleFunc("GET /api/locale", handleLocale)
	mux.HandleFunc("GET /api/us-vineyards/{region}", s.handleUSVineyards)
	mux.HandleFunc("GET /api/us-vineyards", s.handleUSVineyardViewport)
	mux.HandleFunc("GET /api/us-vineyard/{id}", s.handleUSVineyard)
	mux.HandleFunc("GET /api/us-vineyard/{id}/geometry", s.handleSelectedVineyard)
	mux.HandleFunc("GET /api/climats", s.handleIndex)
	mux.HandleFunc("GET /api/climat/{id}", s.handleClimat)
	mux.HandleFunc("GET /api/search", s.handleSearch)
	mux.HandleFunc("GET /api/label", s.handleLabel)
	mux.HandleFunc("GET /api/profile", s.handleProfile)
	mux.HandleFunc("GET /api/lieudit/{id}", s.handleLieuDit)
	mux.HandleFunc("GET /api/geology", s.handleGeology)
	mux.HandleFunc("GET /api/bordeaux", s.handleBordeaux)
	mux.HandleFunc("GET /api/champagne", s.handleChampagne)
	mux.HandleFunc("GET /api/champagne/{id}", s.handleChampagneCommune)
	mux.HandleFunc("GET /api/priorat", s.handlePriorat)
	mux.HandleFunc("GET /api/priorat-raster/{name}", s.handlePrioratRaster)
	mux.HandleFunc("GET /api/avas", s.handleAVA)
	mux.HandleFunc("GET /api/avas/geojson", s.handleAVAGeometry)
	mux.HandleFunc("GET /api/rhone", s.handleRhone)
	mux.HandleFunc("GET /api/rhone/{id}", s.handleRhoneDetail)
	mux.HandleFunc("GET /api/france", s.handleFrance)
	mux.HandleFunc("GET /api/producers", s.handleProducers)
	mux.HandleFunc("GET /api/origins", func(w http.ResponseWriter, r *http.Request) {
		if s.origins == nil {
			http.NotFound(w, r)
			return
		}
		writeJSON(w, r, s.origins)
	})
	mux.HandleFunc("GET /api/producer/{id}", s.handleProducer)
	mux.HandleFunc("GET /api/wine/{id}", s.handleWine)
	mux.HandleFunc("GET /api/wines", s.handleWines)
	mux.HandleFunc("GET /api/village/{id}", s.handleVillage)
	mux.HandleFunc("GET /api/tour", s.handleTour)
	mux.HandleFunc("GET /api/history", s.handleHistory)
	mux.HandleFunc("GET /tiles/{name}/{z}/{x}/{y}", s.handleExtraTile)
	mux.HandleFunc("GET /tiles/italy-geography/{name}/{z}/{x}/{y}", s.handleGeography)
	mux.HandleFunc("GET /tiles/climats/{z}/{x}/{y}", s.handleVector)
	mux.HandleFunc("GET /tiles/vineyards/{z}/{x}/{y}", s.handleVineyardTile)
	for name, archive := range s.terrainArchives {
		mux.HandleFunc("GET /tiles/"+name+"/{z}/{x}/{y}", archive.serve)
	}
	mux.HandleFunc("GET /tiles/france-terrain/{region}/{z}/{x}/{y}", s.handleFranceTerrain)
	mux.HandleFunc("GET /tiles/{name}/tile.json", s.handleTileJSON)
	for _, m := range s.mounts {
		m(mux)
	}
	if s.webDir != "" {
		mux.HandleFunc("GET /", s.handleStatic)
	}
	return securityHeaders(mux, frameAncestors)
}

func securityHeaders(h http.Handler, allowed frameAllowlist) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		setFrameHeaders(w.Header(), allowed.origins(r.URL.Path))
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, r *http.Request, v interface{}) {
	b, err := json.Marshal(v)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") && len(b) > 1024 {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Set("Vary", "Accept-Encoding")
		zw := gzip.NewWriter(w)
		zw.Write(b)
		zw.Close()
		return
	}
	w.Write(b)
}

func (s *Server) handleIndex(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("ETag", s.indexETag)
	w.Header().Set("Cache-Control", "public, max-age=300")
	if r.Header.Get("If-None-Match") == s.indexETag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Vary", "Accept-Encoding")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.Write(s.indexGz)
		return
	}
	zr, err := gzip.NewReader(bytes.NewReader(s.indexGz))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer zr.Close()
	io.Copy(w, zr)
}

// ClimatResponse is /api/climat/{id}.
type ClimatResponse struct {
	Entry
	ParentName string  `json:"parent_name,omitempty"`
	Children   []Brief `json:"children,omitempty"`
	// optional layers
	Geology   []GeolBrief `json:"geology,omitempty"`
	LieuxDits []LdBrief   `json:"lieuxdits,omitempty"`
	// content: owner facts and the wines made from this climat
	Owners    *Owners   `json:"owners,omitempty"`
	Wines     []WineRef `json:"wines,omitempty"`
	Etymology *Story    `json:"etymology,omitempty"`
}

// Brief is a short reference to an entry.
type Brief struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Grade string `json:"grade"`
}

func (s *Server) handleClimat(w http.ResponseWriter, r *http.Request) {
	e, ok := s.byID[r.PathValue("id")]
	if !ok {
		http.Error(w, "unknown climat", http.StatusNotFound)
		return
	}
	resp := ClimatResponse{Entry: *e}
	if p, ok := s.byID[e.Parent]; ok {
		resp.ParentName = p.Name
	}
	for _, c := range s.children[e.ID] {
		ce := s.byID[c]
		resp.Children = append(resp.Children, Brief{ce.ID, ce.Name, ce.Grade})
	}
	if s.ext.geology != nil {
		resp.Geology = s.geologyOf(s.ext.geology.Climats[e.ID])
	}
	resp.LieuxDits = s.ext.ldByEntry[e.ID]
	resp.Owners = s.content.owners[e.ID]
	resp.Wines = s.content.byPlace["climat:"+e.ID]
	resp.Etymology = s.content.stories.etymology[e.ID]
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, resp)
}

func (s *Server) handleSearch(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 50 {
		limit = 20
	}
	if len(q) > 200 {
		q = q[:200]
	}
	writeJSON(w, r, map[string]interface{}{"q": q, "results": s.Search(q, limit)})
}

func (s *Server) handleLabel(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	if len(q) > 300 {
		q = q[:300]
	}
	writeJSON(w, r, s.ParseLabel(q))
}

func parseZXY(r *http.Request) (uint8, uint32, uint32, bool) {
	z, err1 := strconv.Atoi(r.PathValue("z"))
	x, err2 := strconv.Atoi(r.PathValue("x"))
	ys := r.PathValue("y")
	if i := strings.IndexByte(ys, '.'); i >= 0 {
		ys = ys[:i]
	}
	y, err3 := strconv.Atoi(ys)
	if err1 != nil || err2 != nil || err3 != nil || z < 0 || z > 22 || x < 0 || y < 0 || x >= 1<<z || y >= 1<<z {
		return 0, 0, 0, false
	}
	return uint8(z), uint32(x), uint32(y), true
}

func (s *Server) handleVector(w http.ResponseWriter, r *http.Request) {
	z, x, y, ok := parseZXY(r)
	if !ok {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	data, err := s.climats.Get(z, x, y)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if data == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Content-Type", "application/vnd.mapbox-vector-tile")
	w.Header().Set("Content-Encoding", "gzip")
	w.Write(data)
}

type terrainArchive struct {
	*tiles.Reader
	overzoom    *lru
	tileSize    int
	attribution string
}

func (t terrainArchive) serve(w http.ResponseWriter, r *http.Request) {
	if t.Reader == nil {
		http.NotFound(w, r)
		return
	}
	z, x, y, ok := parseZXY(r)
	if !ok {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	data, err := t.tile(z, x, y)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if data == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Write(data)
}

// tile returns a stored terrain tile or, where the archive has no
// tile at that zoom, an upsampled crop of the nearest stored ancestor.
func (t terrainArchive) tile(z uint8, x, y uint32) ([]byte, error) {
	if data, err := t.Get(z, x, y); err != nil || data != nil {
		return data, err
	}
	if z <= t.Header.MinZoom || z > 16 {
		return nil, nil
	}
	key := tiles.Tile{Z: z, X: x, Y: y}
	if v, ok := t.overzoom.get(key); ok {
		return v, nil
	}
	for dz := uint8(1); z-dz >= t.Header.MinZoom; dz++ {
		pz, px, py := z-dz, x>>dz, y>>dz
		parent, err := t.Get(pz, px, py)
		if err != nil {
			return nil, err
		}
		if parent == nil {
			continue
		}
		v, size, err := tiles.DecodeTerrarium(parent)
		if err != nil {
			return nil, err
		}
		scale := 1 << dz
		span := float64(size) / float64(scale)
		ox := float64(x&uint32(scale-1)) * span
		oy := float64(y&uint32(scale-1)) * span
		out := make([]float32, size*size)
		for r := 0; r < size; r++ {
			for c := 0; c < size; c++ {
				sx := ox + (float64(c)+0.5)*span/float64(size) - 0.5
				sy := oy + (float64(r)+0.5)*span/float64(size) - 0.5
				out[r*size+c] = sampleBilinear(v, size, sx, sy)
			}
		}
		data, err := tiles.EncodeTerrariumFast(out, size)
		if err != nil {
			return nil, err
		}
		t.overzoom.put(key, data)
		return data, nil
	}
	return nil, nil
}

func sampleBilinear(v []float32, size int, x, y float64) float32 {
	if x < 0 {
		x = 0
	}
	if y < 0 {
		y = 0
	}
	max := float64(size - 1)
	if x > max {
		x = max
	}
	if y > max {
		y = max
	}
	x0, y0 := int(x), int(y)
	x1, y1 := x0+1, y0+1
	if x1 > size-1 {
		x1 = size - 1
	}
	if y1 > size-1 {
		y1 = size - 1
	}
	fx, fy := float32(x-float64(x0)), float32(y-float64(y0))
	a := v[y0*size+x0]*(1-fx) + v[y0*size+x1]*fx
	b := v[y1*size+x0]*(1-fx) + v[y1*size+x1]*fx
	return a*(1-fy) + b*fy
}

// TileJSON describes a tile endpoint for MapLibre.
type TileJSON struct {
	TileJSON    string     `json:"tilejson"`
	Tiles       []string   `json:"tiles"`
	MinZoom     uint8      `json:"minzoom"`
	MaxZoom     uint8      `json:"maxzoom"`
	Bounds      [4]float64 `json:"bounds"`
	Attribution string     `json:"attribution"`
	TileSize    int        `json:"tileSize,omitempty"`
	Encoding    string     `json:"encoding,omitempty"`
}

func (s *Server) handleTileJSON(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	var rd *tiles.Reader
	tj := TileJSON{TileJSON: "3.0.0"}
	archive, terrain := s.terrainArchives[name]
	switch {
	case name == "climats":
		rd = s.climats
		tj.Tiles = []string{"/tiles/climats/{z}/{x}/{y}.mvt"}
		tj.Attribution = "INAO"
	case name == "vineyards":
		rd = s.vineyardTiles
		if rd == nil {
			http.NotFound(w, r)
			return
		}
		tj.Tiles = []string{"/tiles/vineyards/{z}/{x}/{y}.mvt"}
		tj.Attribution = VineyardAttribution
	case terrain:
		rd = archive.Reader
		if rd == nil {
			http.NotFound(w, r)
			return
		}
		tj.Tiles = []string{"/tiles/" + name + "/{z}/{x}/{y}.png"}
		tj.Attribution = archive.attribution
		tj.TileSize = archive.tileSize
		tj.Encoding = "terrarium"
	default:
		rd = s.ext.archives[name]
		if rd == nil {
			http.NotFound(w, r)
			return
		}
		ext := "mvt"
		if rd.Header.TileType == pmtiles.Png {
			ext = "png"
		}
		tj.Tiles = []string{"/tiles/" + name + "/{z}/{x}/{y}." + ext}
		tj.Attribution = s.ext.archiveAttrs[name]
	}
	h := rd.Header
	tj.MinZoom, tj.MaxZoom = h.MinZoom, h.MaxZoom
	tj.Bounds = [4]float64{float64(h.MinLonE7) / 1e7, float64(h.MinLatE7) / 1e7, float64(h.MaxLonE7) / 1e7, float64(h.MaxLatE7) / 1e7}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, tj)
}

// englishInfoRedirect returns the unprefixed English URL for /en/{guide,about,privacy,terms,refund,contact,releases}.
func englishInfoRedirect(p string) string {
	rest, ok := strings.CutPrefix(p, "/en/")
	if !ok {
		return ""
	}
	id := strings.TrimSuffix(strings.TrimSuffix(rest, "/"), ".html")
	switch id {
	case "guide", "about", "privacy", "terms", "refund", "contact", "releases":
		return "/" + id
	}
	return ""
}

// infoQueryLangRedirect sends /privacy?lang=ko to /ko/privacy (and the same for the other info pages).
func infoQueryLangRedirect(p string, r *http.Request) string {
	switch p {
	case "/guide", "/about", "/privacy", "/terms", "/refund", "/contact", "/releases":
	default:
		return ""
	}
	lang := r.URL.Query().Get("lang")
	if lang == "en" || !slices.Contains(siteLanguages, lang) {
		return ""
	}
	q := r.URL.Query()
	q.Del("lang")
	target := "/" + lang + p
	if enc := q.Encode(); enc != "" {
		target += "?" + enc
	}
	return target
}

// isRegionGuidePath reports whether p is a region guide URL (/{lang}/regions/{slug}), not a producer guide.
func isRegionGuidePath(p string) bool {
	for _, lang := range siteLanguages {
		if rest, ok := strings.CutPrefix(p, "/"+lang); ok && strings.HasPrefix(rest, "/regions/") {
			return true
		}
	}
	return false
}

// isStaticGuidePath reports whether p is under a per-language generated page tree:
// /{lang}/regions/…, /{lang}/producers/…, or, except for English, /{lang}/guide, /about, /privacy, /terms, /refund, /contact, /releases and /business.
// A page is served only when its generated file exists, so /ja/business stays a 404.
func isStaticGuidePath(p string) bool {
	for _, lang := range siteLanguages {
		rest, ok := strings.CutPrefix(p, "/"+lang)
		if !ok {
			continue
		}
		if strings.HasPrefix(rest, "/regions/") || strings.HasPrefix(rest, "/producers/") {
			return true
		}
		if lang == "en" {
			continue // /en/guide and /en/about redirect to the unprefixed English URLs.
		}
		switch strings.TrimSuffix(strings.TrimSuffix(rest, "/"), ".html") {
		case "/guide", "/about", "/privacy", "/terms", "/refund", "/contact", "/releases", "/business":
			return true
		}
	}
	return false
}

func (s *Server) handleStatic(w http.ResponseWriter, r *http.Request) {
	p := filepath.Clean("/" + r.URL.Path)
	// The map has one URL and takes its language from ?lang=, so /fr opens /?lang=fr.
	if lang := p[1:]; slices.Contains(siteLanguages, lang) {
		q := r.URL.Query()
		q.Set("lang", lang)
		http.Redirect(w, r, "/?"+q.Encode(), http.StatusMovedPermanently)
		return
	}
	if target := englishInfoRedirect(p); target != "" {
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusMovedPermanently)
		return
	}
	if target := infoQueryLangRedirect(p, r); target != "" {
		http.Redirect(w, r, target, http.StatusMovedPermanently)
		return
	}
	// Region guides and info pages are generated HTML, never an SPA fallback for unknown slugs.
	mapDeepLink := false
	if isStaticGuidePath(p) {
		canonical := strings.TrimSuffix(p, ".html")
		if _, err := os.Stat(filepath.Join(s.webDir, canonical+".html")); err == nil {
			if r.URL.Path != canonical {
				target := canonical
				if r.URL.RawQuery != "" {
					target += "?" + r.URL.RawQuery
				}
				http.Redirect(w, r, target, http.StatusMovedPermanently)
				return
			}
			// /{lang}/regions/{slug}?focus=… is a deep link into the map; the app reads the region from the path.
			if isRegionGuidePath(canonical) && r.URL.Query().Has("focus") {
				mapDeepLink = true
				w.Header().Set("X-Robots-Tag", "noindex, nofollow")
			} else {
				p = canonical + ".html"
			}
		}
	}
	if slug, ok := strings.CutPrefix(p, "/w/"); ok && slug != "demo" && slug != "demo.html" {
		s.serveCustomer(w, r, slug)
		return
	}
	setup := p == "/business/onboarding" || p == "/business/onboarding.html"
	if setup {
		// The URL carries a private token. The redirects below repeat it.
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		w.Header().Set("Referrer-Policy", "no-referrer")
	}
	if r.URL.Query().Has("scene") {
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		w.Header().Set("Referrer-Policy", "no-referrer")
	}
	// Only real app routes receive an HTML shell; unknown URLs must be 404s.
	switch p {
	case "/demo/singlefile", "/demo/singlefile.html", "/p/demo", "/p/demo.html", "/w/demo", "/w/demo.html":
		p = strings.TrimSuffix(p, ".html") + ".html"
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
	case "/index.html", "/about.html", "/guide.html", "/privacy.html", "/terms.html", "/refund.html", "/contact.html", "/releases.html", "/business.html", "/business/onboarding.html":
		target := strings.TrimSuffix(p, ".html")
		if target == "/index" {
			target = "/"
		}
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusMovedPermanently)
		return
	case "/about", "/guide", "/privacy", "/terms", "/refund", "/contact", "/releases", "/business", "/business/onboarding":
		if r.URL.Path != p {
			target := p
			if r.URL.RawQuery != "" {
				target += "?" + r.URL.RawQuery
			}
			http.Redirect(w, r, target, http.StatusMovedPermanently)
			return
		}
		p += ".html"
	case "/":
		p = "/index.html"
	}
	if setup {
		s.serveUnstored(w, r, p)
		return
	}
	if mapDeepLink {
		p = "/index.html"
	}
	if strings.HasPrefix(p, "/s/") && share.ValidID(strings.TrimPrefix(p, "/s/")) {
		p = "/index.html"
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		w.Header().Set("Referrer-Policy", "no-referrer")
	}
	full := filepath.Join(s.webDir, p)
	st, err := os.Stat(full)
	if err != nil || st.IsDir() {
		http.NotFound(w, r)
		return
	} else if filepath.Dir(p) == "/data" && filepath.Ext(p) == ".geojson" {
		w.Header().Set("Cache-Control", "public, max-age=300, must-revalidate")
	} else if strings.HasPrefix(p, "/assets/") || strings.HasPrefix(p, "/fonts/") {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "no-cache")
	}
	ext := filepath.Ext(p)
	if ct, ok := contentTypes[ext]; ok {
		w.Header().Set("Content-Type", ct)
	}
	if compressible[ext] && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		gz, err := s.gzipped(full, st)
		if err == nil {
			w.Header().Set("Content-Encoding", "gzip")
			w.Header().Set("Vary", "Accept-Encoding")
			http.ServeContent(w, r, "", st.ModTime(), bytes.NewReader(gz))
			return
		}
	}
	http.ServeFile(w, r, full)
}

// serveCustomer serves /w/{slug} by its slug only: the files behind the pages
// have no address of their own.
func (s *Server) serveCustomer(w http.ResponseWriter, r *http.Request, slug string) {
	w.Header().Set("Cache-Control", "no-store")
	if s.customers == nil || r.URL.Path != "/w/"+slug {
		http.NotFound(w, r)
		return
	}
	custom, origins, ok := s.customers(slug)
	if !ok {
		http.NotFound(w, r)
		return
	}
	setFrameHeaders(w.Header(), origins)
	page := "/w/template.html"
	if own := "/w/" + slug + ".html"; custom {
		// Until the finished page has shipped, the template stays up.
		if _, err := os.Stat(filepath.Join(s.webDir, own)); err == nil {
			page = own
		}
	}
	s.serveUnstored(w, r, page)
}

// serveUnstored sends an HTML page that is always answered in full. It ignores
// conditional requests, because a 304 would keep the headers of an old copy.
func (s *Server) serveUnstored(w http.ResponseWriter, r *http.Request, page string) {
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Robots-Tag", "noindex, nofollow")
	full := filepath.Join(s.webDir, page)
	st, err := os.Stat(full)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	var body []byte
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		h.Set("Content-Encoding", "gzip")
		body, err = s.gzipped(full, st)
	} else {
		body, err = os.ReadFile(full)
	}
	if err != nil {
		h.Del("Content-Encoding")
		http.Error(w, "page unavailable", http.StatusInternalServerError)
		return
	}
	h.Set("Vary", "Accept-Encoding")
	h.Set("Content-Type", contentTypes[".html"])
	h.Set("Content-Length", strconv.Itoa(len(body)))
	w.WriteHeader(http.StatusOK)
	if r.Method != http.MethodHead {
		w.Write(body)
	}
}

var contentTypes = map[string]string{
	".js":      "text/javascript; charset=utf-8",
	".mjs":     "text/javascript; charset=utf-8",
	".css":     "text/css; charset=utf-8",
	".html":    "text/html; charset=utf-8",
	".xml":     "application/xml; charset=utf-8",
	".svg":     "image/svg+xml",
	".json":    "application/json",
	".geojson": "application/geo+json",
	".pbf":     "application/x-protobuf",
}

var compressible = map[string]bool{".js": true, ".mjs": true, ".css": true, ".html": true, ".svg": true, ".json": true, ".geojson": true, ".pbf": true}

type gzEntry struct {
	mod  time.Time
	size int64
	data []byte
}

// gzipped returns the file compressed, cached until it changes on disk.
func (s *Server) gzipped(path string, st os.FileInfo) ([]byte, error) {
	s.gzMu.Lock()
	defer s.gzMu.Unlock()
	if e, ok := s.gzCache[path]; ok && e.mod.Equal(st.ModTime()) && e.size == st.Size() {
		return e.data, nil
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
	zw.Write(raw)
	zw.Close()
	if s.gzCache == nil {
		s.gzCache = map[string]gzEntry{}
	}
	s.gzCache[path] = gzEntry{st.ModTime(), st.Size(), buf.Bytes()}
	return buf.Bytes(), nil
}

type lru struct {
	mu    sync.Mutex
	cap   int
	order []tiles.Tile
	data  map[tiles.Tile][]byte
}

func newLRU(n int) *lru { return &lru{cap: n, data: map[tiles.Tile][]byte{}} }

func (c *lru) get(k tiles.Tile) ([]byte, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.data[k]
	return v, ok
}

func (c *lru) put(k tiles.Tile, v []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if _, ok := c.data[k]; ok {
		return
	}
	if len(c.order) >= c.cap {
		delete(c.data, c.order[0])
		c.order = c.order[1:]
	}
	c.order = append(c.order, k)
	c.data[k] = v
}
