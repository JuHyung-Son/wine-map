package server

// Optional layers from `pipeline extras`: cadastral lieux-dits, geology,
// hydrography and Bordeaux, and slope and aspect from `pipeline analysis`.
// Each is loaded when its file exists.

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/tiles"
)

// Overlap is the share of a lieu-dit inside an appellation entry.
type Overlap struct {
	ID    string  `json:"id"`
	Share float64 `json:"share"`
}

// GeolShare is the share of a geology legend unit.
type GeolShare struct {
	N     int     `json:"n"`
	Share float64 `json:"share"`
}

// LieuDit mirrors one record of lieuxdits.json.
type LieuDit struct {
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Cadastre    string      `json:"cadastre"`
	Commune     string      `json:"commune"`
	Insee       string      `json:"insee"`
	Village     string      `json:"village"`
	Grade       string      `json:"grade"`
	Main        string      `json:"main"`
	Climat      string      `json:"climat,omitempty"`
	Vineyard    float64     `json:"vineyard"`
	Overlaps    []Overlap   `json:"overlaps"`
	Geology     []GeolShare `json:"geology,omitempty"`
	AreaHa      float64     `json:"area_ha"`
	ElevMin     float64     `json:"elev_min"`
	ElevMean    float64     `json:"elev_mean"`
	ElevMax     float64     `json:"elev_max"`
	SlopeMean   float64     `json:"slope_mean"`
	SlopeP90    float64     `json:"slope_p90"`
	Aspect      float64     `json:"aspect"`
	AspectLabel string      `json:"aspect_label"`
	Center      [2]float64  `json:"center"`
	BBox        [4]float64  `json:"bbox"`
}

// GeolUnit is one geology legend unit.
type GeolUnit struct {
	Dept     string `json:"dept"`
	Notation string `json:"notation"`
	Descr    string `json:"descr"`
	Lith     string `json:"lith"`
	Ko       string `json:"ko"`
	Color    string `json:"color"`
}

type geologyFile struct {
	Source string `json:"source"`
	Liths  []struct {
		Key string `json:"key"`
		Ko  string `json:"ko"`
	} `json:"liths"`
	Legend  []GeolUnit             `json:"legend"`
	Climats map[string][]GeolShare `json:"climats"`
}

// BxEntry mirrors one Bordeaux appellation of bordeaux.json.
type BxEntry struct {
	ID        string      `json:"id"`
	Name      string      `json:"name"`
	Official  string      `json:"official"`
	Aliases   []string    `json:"aliases,omitempty"`
	Ko        string      `json:"ko"`
	Tier      int         `json:"tier"`
	Region    string      `json:"region"`
	Communes  []string    `json:"communes"`
	Drawn     bool        `json:"drawn"`
	Parent    string      `json:"parent,omitempty"`
	AreaHa    *float64    `json:"area_ha,omitempty"`
	Center    *[2]float64 `json:"center,omitempty"`
	BBox      *[4]float64 `json:"bbox,omitempty"`
	SourceURL string      `json:"source_url,omitempty"`
}

// Chateau is one classified château.
type Chateau struct {
	ID       string      `json:"id"`
	Name     string      `json:"name"`
	Class    string      `json:"class"`
	Tier     interface{} `json:"tier"`
	Rank     string      `json:"rank"` // Korean classification label
	LonLat   *[2]float64 `json:"lonlat"`
	CoordSrc string      `json:"coord_src,omitempty"`
	AOC      string      `json:"aoc,omitempty"`
	Wikidata string      `json:"wikidata,omitempty"`
}

type bordeauxFile struct {
	Source   string            `json:"source"`
	Regions  map[string]string `json:"regions"`
	Entries  []BxEntry         `json:"entries"`
	Chateaux []Chateau         `json:"chateaux"`
}

// extras holds the optional layers.
type extras struct {
	rh          *aoc.RhoneIndex
	rhByID      map[string]*aoc.RhoneEntry
	rhoneGz     []byte
	lieux       []LieuDit
	ldByID      map[string]*LieuDit
	ldByVillage map[string][]*LieuDit // village appellation -> lieux-dits
	ldByEntry   map[string][]LdBrief  // entry id -> lieux-dits overlapping it

	geology   *geologyFile
	geologyGz []byte

	bx           *bordeauxFile
	bxByID       map[string]*BxEntry
	chByID       map[string]*Chateau
	bordeauxGz   []byte
	bxKeys       []labelKeyBx
	archives     map[string]*tiles.Reader
	archiveAttrs map[string]string
}

// LdBrief is a short lieu-dit reference.
type LdBrief struct {
	ID    string     `json:"id"`
	Name  string     `json:"name"`
	Grade string     `json:"grade"`
	Main  string     `json:"main"`
	Share float64    `json:"share,omitempty"` // share inside the asking entry
	BBox  [4]float64 `json:"bbox"`
}

// GeolBrief is a legend unit with its share, for the place panel.
type GeolBrief struct {
	Ko    string  `json:"ko"`
	Lith  string  `json:"lith"`
	Descr string  `json:"descr"`
	Color string  `json:"color"`
	Share float64 `json:"share"`
}

func readOptionalJSON(path string, v interface{}) (bool, []byte, error) {
	raw, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return false, nil, nil
	}
	if err != nil {
		return false, nil, err
	}
	if err := json.Unmarshal(raw, v); err != nil {
		return false, nil, fmt.Errorf("%s: %w", filepath.Base(path), err)
	}
	return true, raw, nil
}

// Reuse buffers at the default compression level to keep startup fast
// when encoding tens of thousands of parcel entries.
var gzipWriters = sync.Pool{New: func() any {
	writer, _ := gzip.NewWriterLevel(io.Discard, gzip.DefaultCompression)
	return writer
}}

func gz(b []byte) []byte {
	var buf bytes.Buffer
	zw := gzipWriters.Get().(*gzip.Writer)
	zw.Reset(&buf)
	zw.Write(b)
	zw.Close()
	zw.Reset(io.Discard)
	gzipWriters.Put(zw)
	return buf.Bytes()
}

var chateauClass = map[string]string{
	"medoc1855": "1855 메독", "sauternes1855": "1855 소테른·바르삭",
	"saintemilion2022": "생테밀리옹 2022", "graves1959": "그라브",
}

// chateauRank is the Korean classification label of a château.
func chateauRank(c *Chateau) string {
	t := fmt.Sprint(c.Tier)
	switch c.Class {
	case "medoc1855":
		return chateauClass[c.Class] + " " + t + "등급"
	case "sauternes1855":
		if t == "0" {
			return chateauClass[c.Class] + " 특1등급 (Premier Cru Supérieur)"
		}
		return chateauClass[c.Class] + " " + t + "등급"
	case "saintemilion2022":
		switch t {
		case "A", "B":
			return chateauClass[c.Class] + " 프르미에 그랑 크뤼 클라세 " + t
		case "GCC":
			return chateauClass[c.Class] + " 그랑 크뤼 클라세"
		default:
			return "생테밀리옹 등급 (2022년 심사 불참)"
		}
	case "graves1959":
		return "그라브 크뤼 클라세"
	}
	return c.Class
}

func (s *Server) loadExtras(dataDir string) error {
	x := &s.ext
	x.archives, x.archiveAttrs = map[string]*tiles.Reader{}, map[string]string{}
	for name, attr := range map[string]string{
		"lieuxdits": "cadastre Etalab", "geology": "BRGM BD Charm-50",
		"hydro": "IGN BD TOPO", "bordeaux": "INAO", "rhone": "INAO", "rhone-lieuxdits": "cadastre Etalab",
		"tuscany-vineyard-parcels":    "Regione Toscana · ARTEA, Vigneti 2025 (CC BY)",
		"portugal-vineyard-parcels":   "IFAP iSIP 2026 (CC BY 4.0)",
		"california-vineyard-parcels": "California DWR Statewide Crop Mapping 2023 · Land IQ",
		"slope":                       "IGN RGE ALTI", "aspect": "IGN RGE ALTI",
		// Boundary files that the web app otherwise loads whole (web/public/data, BOUNDARY_TILES in tileOrigin.ts).
		"niederoesterreich-rieden": "Land Niederösterreich", "burgenland-rieden": "Land Burgenland",
		"bordeaux-appellations": "INAO", "tasmania": "Wine Australia", "adelaide-hills-geology": "SARIG",
	} {
		p := filepath.Join(dataDir, name+".pmtiles")
		if _, err := os.Stat(p); err != nil {
			continue
		}
		r, err := tiles.OpenReader(p)
		if err != nil {
			return err
		}
		x.archives[name], x.archiveAttrs[name] = r, attr
	}

	var lf struct {
		Entries []LieuDit `json:"entries"`
	}
	if ok, _, err := readOptionalJSON(filepath.Join(dataDir, "lieuxdits.json"), &lf); err != nil {
		return err
	} else if ok {
		x.lieux = lf.Entries
	}
	x.ldByID, x.ldByVillage, x.ldByEntry = map[string]*LieuDit{}, map[string][]*LieuDit{}, map[string][]LdBrief{}
	for i := range x.lieux {
		l := &x.lieux[i]
		x.ldByID[l.ID] = l
		x.ldByVillage[l.Village] = append(x.ldByVillage[l.Village], l)
		for _, o := range l.Overlaps {
			if o.ID == l.Main || o.Share >= 0.2 {
				x.ldByEntry[o.ID] = append(x.ldByEntry[o.ID], LdBrief{l.ID, l.Name, l.Grade, l.Main, o.Share, l.BBox})
			}
		}
	}
	for _, v := range x.ldByEntry {
		sort.Slice(v, func(i, j int) bool { return v[i].Name < v[j].Name })
	}

	var gf geologyFile
	if ok, _, err := readOptionalJSON(filepath.Join(dataDir, "geology.json"), &gf); err != nil {
		return err
	} else if ok {
		x.geology = &gf
		b, _ := json.Marshal(map[string]interface{}{"source": gf.Source, "liths": gf.Liths, "legend": gf.Legend})
		x.geologyGz = gz(b)
	}

	var bf bordeauxFile
	if ok, _, err := readOptionalJSON(filepath.Join(dataDir, "bordeaux.json"), &bf); err != nil {
		return err
	} else if ok {
		x.bx = &bf
		x.bxByID, x.chByID = map[string]*BxEntry{}, map[string]*Chateau{}
		for i := range bf.Entries {
			x.bxByID[bf.Entries[i].ID] = &bf.Entries[i]
		}
		for i := range bf.Chateaux {
			c := &bf.Chateaux[i]
			c.Rank = chateauRank(c)
			x.chByID[c.ID] = c
		}
		b, _ := json.Marshal(bf)
		x.bordeauxGz = gz(b)
		s.buildBxKeys()
	}
	return s.loadRhone(dataDir)
}

func (s *Server) closeExtras() {
	for _, r := range s.ext.archives {
		r.Close()
	}
}

// geologyOf returns the legend units under an entry or lieu-dit.
func (s *Server) geologyOf(shares []GeolShare) []GeolBrief {
	if s.ext.geology == nil {
		return nil
	}
	var out []GeolBrief
	for _, g := range shares {
		if g.N < 0 || g.N >= len(s.ext.geology.Legend) {
			continue
		}
		u := s.ext.geology.Legend[g.N]
		out = append(out, GeolBrief{u.Ko, u.Lith, u.Descr, u.Color, g.Share})
	}
	return out
}

func serveGz(w http.ResponseWriter, r *http.Request, b []byte) {
	if b == nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.Header().Set("Vary", "Accept-Encoding")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.Write(b)
		return
	}
	zr, err := gzip.NewReader(bytes.NewReader(b))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer zr.Close()
	var out bytes.Buffer
	out.ReadFrom(zr)
	w.Write(out.Bytes())
}

func (s *Server) handleGeology(w http.ResponseWriter, r *http.Request) {
	serveGz(w, r, s.ext.geologyGz)
}

func (s *Server) handleBordeaux(w http.ResponseWriter, r *http.Request) {
	serveGz(w, r, s.ext.bordeauxGz)
}

// LieuDitResponse is /api/lieudit/{id}.
type LieuDitResponse struct {
	LieuDit
	MainName   string      `json:"main_name"`
	ClimatName string      `json:"climat_name,omitempty"`
	Geol       []GeolBrief `json:"geol,omitempty"`
}

func (s *Server) handleLieuDit(w http.ResponseWriter, r *http.Request) {
	l, ok := s.ext.ldByID[r.PathValue("id")]
	if !ok {
		http.Error(w, "unknown lieu-dit", http.StatusNotFound)
		return
	}
	resp := LieuDitResponse{LieuDit: *l, Geol: s.geologyOf(l.Geology)}
	if e := s.byID[l.Main]; e != nil {
		resp.MainName = e.Name
	}
	if e := s.byID[l.Climat]; e != nil {
		resp.ClimatName = e.Name
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, resp)
}

// handleExtraTile serves a tile of an optional archive, vector or PNG.
func (s *Server) handleExtraTile(w http.ResponseWriter, r *http.Request) {
	rd := s.ext.archives[r.PathValue("name")]
	if rd == nil {
		http.NotFound(w, r)
		return
	}
	z, x, y, ok := parseZXY(r)
	if !ok {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	data, err := rd.Get(z, x, y)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if data == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if rd.Header.TileType == pmtiles.Png {
		w.Header().Set("Content-Type", "image/png")
	} else {
		w.Header().Set("Content-Type", "application/vnd.mapbox-vector-tile")
		w.Header().Set("Content-Encoding", "gzip")
	}
	w.Write(data)
}

// ---- search over the extras ----

func latinScore(key, nq string) float64 {
	switch {
	case key == nq:
		return 100
	case strings.HasPrefix(key, nq):
		return 80
	case strings.Contains(" "+key, " "+nq):
		return 60
	case len(nq) >= 4 && strings.Contains(key, nq):
		return 40
	}
	return 0
}

// searchExtras finds châteaux, Bordeaux appellations and lieux-dits. They
// rank a little below Burgundy climats of the same score, lieux-dits
// lowest (several communes share names).
func (s *Server) searchExtras(nq, fq string) []Result {
	out := append(s.searchRhone(nq, fq), s.searchAVA(nq, fq)...)
	out = append(out, s.searchPriorat(nq, fq)...)
	out = append(out, s.searchVineyards(nq, fq)...)
	out = append(out, s.searchFrance(nq, fq)...)
	out = append(out, s.searchOrigins(nq)...)
	if s.ext.bx != nil {
		for i := range s.ext.bx.Chateaux {
			c := &s.ext.bx.Chateaux[i]
			sc := 0.0
			if nq != "" {
				n := normalize(c.Name)
				sc = latinScore(n, nq)
				if bare := strings.TrimPrefix(n, "chateau "); bare != n {
					sc = max(sc, latinScore(bare, nq)-1)
				}
			}
			if sc > 0 {
				r := Result{ID: c.ID, Name: c.Name, Grade: c.Class, Village: s.bxName(c.AOC), Region: "bordeaux", Score: sc - 0.5, Type: "chateau", Note: c.Rank}
				if c.LonLat != nil {
					ll := *c.LonLat
					r.BBox = &[4]float64{ll[0] - 0.004, ll[1] - 0.003, ll[0] + 0.004, ll[1] + 0.003}
				}
				out = append(out, r)
			}
		}
		for i := range s.ext.bx.Entries {
			e := &s.ext.bx.Entries[i]
			sc := 0.0
			if nq != "" {
				for j, k := range append([]string{e.Name, e.Official}, e.Aliases...) {
					v := latinScore(normalize(k), nq)
					if j > 0 {
						v -= 2
					}
					sc = max(sc, v)
				}
			} else if fq != "" && e.Ko != "" {
				sc = latinScore(koFold(e.Ko), fq)
			}
			if !e.Drawn {
				sc -= 10
			}
			if sc > 0 {
				out = append(out, Result{ID: e.ID, Name: e.Name, Ko: e.Ko, Grade: fmt.Sprint(e.Tier), Village: s.ext.bx.Regions[e.Region],
					Region: "bordeaux", Score: sc - 0.5 + float64(e.Tier), Type: "bx", BBox: e.BBox})
			}
		}
	}
	if nq != "" {
		for i := range s.ext.lieux {
			l := &s.ext.lieux[i]
			if l.Climat != "" {
				continue // found as the climat itself
			}
			sc := latinScore(normalize(l.Name), nq)
			if sc > 0 {
				bb := l.BBox
				out = append(out, Result{ID: l.ID, Name: l.Name, Grade: l.Grade, Village: l.Commune, Score: sc - 12, Type: "lieudit", BBox: &bb})
			}
		}
	}
	return out
}

func (s *Server) bxName(id string) string {
	if e := s.ext.bxByID[id]; e != nil {
		return e.Name
	}
	return ""
}
