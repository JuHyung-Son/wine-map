package server

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"math"
	"net/http"
	"strconv"
	"strings"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/maptile"
	"github.com/paulmach/orb/planar"

	"winemap/internal/dem"
	"winemap/internal/l93"
	"winemap/internal/tiles"
)

// Terrain analysis straight from the 5 m RGE ALTI grid: elevation
// profiles along a line, and slope / aspect raster tiles.

// ProfilePoint is one sample along a profile line.
type ProfilePoint struct {
	D    float64 `json:"d"` // metres from the start
	Elev float64 `json:"elev"`
	Lon  float64 `json:"lon"`
	Lat  float64 `json:"lat"`
}

// Profile is /api/profile.
type Profile struct {
	Length   float64        `json:"length"`
	Points   []ProfilePoint `json:"points"`
	Segments []Segment      `json:"segments"`
}

// Segment is a stretch of the profile inside one climat (the most
// specific one drawn there), or outside any when ID is empty.
type Segment struct {
	From     float64 `json:"from"`
	To       float64 `json:"to"`
	ID       string  `json:"id,omitempty"`
	Name     string  `json:"name,omitempty"`
	Grade    string  `json:"grade,omitempty"`
	Kind     string  `json:"kind,omitempty"`
	Category string  `json:"category,omitempty"`
}

// climatAt finds the most specific drawn climat at a point, from the z14
// vector tiles (decoded tiles are cached; a line crosses only a few).
func (s *Server) climatAt(lon, lat float64) string {
	const z = 14
	wx, wy := tiles.LonLatToWorld(lon, lat)
	t := maptile.New(uint32(wx*(1<<z)), uint32(wy*(1<<z)), z)
	s.hitMu.Lock()
	feats, ok := s.hitTiles[t]
	s.hitMu.Unlock()
	if !ok {
		feats = nil
		for _, reader := range []*tiles.Reader{s.climats, s.ext.vectors["rhone"]} {
			if reader == nil {
				continue
			}
			if data, err := reader.Get(z, t.X, t.Y); err == nil && data != nil {
				if layers, err := mvt.UnmarshalGzipped(data); err == nil {
					layers.ProjectToWGS84(t)
					for _, l := range layers {
						if l.Name == "aoc" || l.Name == "rh" {
							feats = append(feats, l.Features...)
						}
					}
				}
			}
		}
		s.hitMu.Lock()
		if len(s.hitTiles) > 64 {
			clear(s.hitTiles)
		}
		s.hitTiles[t] = feats
		s.hitMu.Unlock()
	}
	p := orb.Point{lon, lat}
	best, bestS := "", -1.0
	for _, f := range feats {
		sk, _ := f.Properties["s"].(float64)
		if sk <= bestS {
			continue
		}
		in := false
		switch g := f.Geometry.(type) {
		case orb.Polygon:
			in = planar.PolygonContains(g, p)
		case orb.MultiPolygon:
			in = planar.MultiPolygonContains(g, p)
		}
		if in {
			best, bestS = f.Properties["id"].(string), sk
		}
	}
	return best
}

func (s *Server) segments(p *Profile) {
	p.Segments = []Segment{}
	for i, pt := range p.Points {
		id := s.climatAt(pt.Lon, pt.Lat)
		n := len(p.Segments)
		if n > 0 && p.Segments[n-1].ID == id {
			continue
		}
		// boundaries fall half-way between samples
		from := 0.0
		if i > 0 {
			from = (p.Points[i-1].D + pt.D) / 2
		}
		if n > 0 {
			p.Segments[n-1].To = from
		}
		seg := Segment{From: from, ID: id}
		if e := s.byID[id]; e != nil {
			seg.Name, seg.Grade = e.Name, e.Grade
		}
		if e := s.ext.rhByID[id]; e != nil {
			seg.Name = e.Name
			seg.Kind = "rh"
			seg.Category = e.Category
		}
		p.Segments = append(p.Segments, seg)
	}
	if n := len(p.Segments); n > 0 {
		p.Segments[n-1].To = p.Length
	}
	// slivers between neighbouring polygons (a few metres of "nothing" or
	// of the regional area) are digitising noise: fold them into the
	// stretch before, then merge equal neighbours
	const sliver = 12.0
	out := p.Segments[:0]
	for _, sg := range p.Segments {
		if n := len(out); n > 0 && (sg.To-sg.From < sliver || out[n-1].ID == sg.ID) {
			out[n-1].To = sg.To
			continue
		}
		out = append(out, sg)
	}
	for i := range out {
		out[i].From, out[i].To = math.Round(out[i].From*10)/10, math.Round(out[i].To*10)/10
	}
	p.Segments = out
}

const maxProfile = 25000 // metres

func parseLonLat(s string) (float64, float64, bool) {
	a, b, ok := strings.Cut(s, ",")
	if !ok {
		return 0, 0, false
	}
	lon, err1 := strconv.ParseFloat(a, 64)
	lat, err2 := strconv.ParseFloat(b, 64)
	if err1 != nil || err2 != nil || math.IsNaN(lon) || math.IsNaN(lat) || lon < -180 || lon > 180 || lat < -85 || lat > 85 {
		return 0, 0, false
	}
	return lon, lat, true
}

// ProfileLine samples the DEM every few metres between two points (at
// most n samples, never closer than one cell).
func (s *Server) ProfileLine(lon0, lat0, lon1, lat1 float64, n int) (Profile, bool) {
	x0, y0 := l93.FromLonLat(lon0, lat0)
	x1, y1 := l93.FromLonLat(lon1, lat1)
	length := math.Hypot(x1-x0, y1-y0)
	if length > maxProfile {
		return Profile{}, false
	}
	steps := int(math.Min(float64(n-1), math.Max(1, length/dem.Cell)))
	p := Profile{Length: math.Round(length), Points: make([]ProfilePoint, 0, steps+1)}
	for i := 0; i <= steps; i++ {
		t := float64(i) / float64(steps)
		x, y := x0+(x1-x0)*t, y0+(y1-y0)*t
		z, ok := s.dem.Elevation(x, y)
		if !ok {
			continue
		}
		lon, lat := l93.ToLonLat(x, y)
		p.Points = append(p.Points, ProfilePoint{math.Round(length*t*10) / 10, math.Round(z*10) / 10, round6(lon), round6(lat)})
	}
	s.segments(&p)
	return p, true
}

func round6(v float64) float64 { return math.Round(v*1e6) / 1e6 }

func (s *Server) handleProfile(w http.ResponseWriter, r *http.Request) {
	if s.dem == nil {
		http.Error(w, "no elevation data", http.StatusServiceUnavailable)
		return
	}
	q := r.URL.Query()
	lon0, lat0, ok0 := parseLonLat(q.Get("from"))
	lon1, lat1, ok1 := parseLonLat(q.Get("to"))
	if !ok0 || !ok1 {
		http.Error(w, "from and to must be lon,lat", http.StatusBadRequest)
		return
	}
	n, _ := strconv.Atoi(q.Get("n"))
	if n < 2 || n > 1000 {
		n = 400
	}
	p, ok := s.ProfileLine(lon0, lat0, lon1, lat1, n)
	if !ok {
		http.Error(w, "line longer than 25 km", http.StatusBadRequest)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	writeJSON(w, r, p)
}

// Slope classes (degrees) and their colours: flat ground stays clear so
// the imagery shows; steep slopes go warm.
var slopeRamp = []struct {
	max float64
	c   color.NRGBA
}{
	{2, color.NRGBA{0, 0, 0, 0}},
	{5, color.NRGBA{255, 237, 160, 170}},
	{10, color.NRGBA{254, 178, 76, 190}},
	{15, color.NRGBA{240, 59, 32, 200}},
	{25, color.NRGBA{165, 15, 21, 210}},
	{90, color.NRGBA{84, 39, 143, 215}},
}

// Aspect in eight sectors from north, clockwise. East and south-east (the
// Côte's exposure) are gold and orange.
var aspectColors = [8]color.NRGBA{
	{59, 111, 182, 190}, // N
	{79, 163, 199, 190}, // NE
	{242, 193, 78, 200}, // E
	{240, 138, 60, 200}, // SE
	{217, 83, 79, 190},  // S
	{176, 90, 167, 190}, // SW
	{106, 90, 205, 190}, // W
	{74, 111, 165, 190}, // NW
}

func slopeColor(slope, _ float64) color.NRGBA {
	for _, c := range slopeRamp {
		if slope < c.max {
			return c.c
		}
	}
	return slopeRamp[len(slopeRamp)-1].c
}

func aspectColor(slope, aspect float64) color.NRGBA {
	if slope < 2 || aspect < 0 {
		return color.NRGBA{}
	}
	return aspectColors[int(math.Mod(aspect+22.5, 360)/45)%8]
}

const analysisTile = 256

// renderAnalysis draws one web-mercator tile of slope or aspect, sampling
// the DEM cell under each pixel centre. Nil when the tile has no data.
func (s *Server) renderAnalysis(t tiles.Tile, paint func(slope, aspect float64) color.NRGBA) []byte {
	img := image.NewNRGBA(image.Rect(0, 0, analysisTile, analysisTile))
	n := float64(uint32(1) << t.Z)
	any := false
	for py := 0; py < analysisTile; py++ {
		yy := (float64(t.Y) + (float64(py)+0.5)/analysisTile) / n
		lat := math.Atan(math.Sinh(math.Pi*(1-2*yy))) * 180 / math.Pi
		for px := 0; px < analysisTile; px++ {
			lon := (float64(t.X)+(float64(px)+0.5)/analysisTile)/n*360 - 180
			x, y := l93.FromLonLat(lon, lat)
			slope, aspect, ok := s.dem.SlopeAspect(int(math.Round(x/dem.Cell)), int(math.Round(y/dem.Cell)))
			if !ok {
				continue
			}
			any = true
			img.SetNRGBA(px, py, paint(slope, aspect))
		}
	}
	if !any {
		return nil
	}
	var buf bytes.Buffer
	(&png.Encoder{CompressionLevel: png.BestSpeed}).Encode(&buf, img)
	return buf.Bytes()
}

// analysis tiles exist from z10 (coarser ones would only show sampling
// noise) to z16 (the map overzooms beyond).
const analysisMinZoom, analysisMaxZoom = 10, 16

func (s *Server) handleAnalysis(w http.ResponseWriter, r *http.Request) {
	kind := r.PathValue("kind")
	paint, cache := slopeColor, s.slopeCache
	switch kind {
	case "slope":
	case "aspect":
		paint, cache = aspectColor, s.aspectCache
	default:
		if !s.serveExtraVector(w, r, kind) {
			http.NotFound(w, r)
		}
		return
	}
	if s.dem == nil {
		http.Error(w, "no elevation data", http.StatusServiceUnavailable)
		return
	}
	z, x, y, ok := parseZXY(r)
	if !ok || z < analysisMinZoom || z > analysisMaxZoom {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	t := tiles.Tile{Z: z, X: x, Y: y}
	data, hit := cache.get(t)
	if !hit {
		data = s.renderAnalysis(t, paint)
		cache.put(t, data)
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if data == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Content-Type", "image/png")
	w.Write(data)
}
