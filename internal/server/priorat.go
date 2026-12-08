package server

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"winemap/internal/geo"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
)

type PrioratPlace struct {
	Level          int        `json:"level,omitempty"`
	RegistryDate   string     `json:"registry_date,omitempty"`
	SourceURL      string     `json:"source_url,omitempty"`
	SourcePages    []int      `json:"source_pages,omitempty"`
	Matched        int        `json:"matched,omitempty"`
	Total          int        `json:"total,omitempty"`
	Invalid        int        `json:"invalid,omitempty"`
	RegisteredArea float64    `json:"registered_area_ha,omitempty"`
	GISArea        float64    `json:"gis_area_ha,omitempty"`
	Kind           string     `json:"kind"`
	ID             string     `json:"id"`
	Name           string     `json:"name"`
	BBox           [4]float64 `json:"bbox"`
	Center         [2]float64 `json:"center"`
}
type prioratRaster struct {
	ID          string        `json:"id"`
	URL         string        `json:"url"`
	Coordinates [4][2]float64 `json:"coordinates"`
}
type prioratData struct {
	Rasters        []prioratRaster `json:"rasters,omitempty"`
	ProducerGrades json.RawMessage `json:"producer_grade_records,omitempty"`
	Unresolved     json.RawMessage `json:"unresolved_candidates,omitempty"`
	rasterDir      string
	Entries        []PrioratPlace             `json:"entries"`
	Boundaries     *geojson.FeatureCollection `json:"boundaries"`
	Accessed       string                     `json:"accessed"`
	SourceURL      string                     `json:"source_url"`
	Usage          string                     `json:"usage"`
}

func (s *Server) loadPriorat(dir string) error {
	var d prioratData
	ok, _, err := readOptionalJSON(filepath.Join(dir, "priorat.json"), &d)
	if err != nil || !ok {
		return err
	}
	if d.SourceURL != "https://gis2.moval.es/doqpriorat/visor/" || d.Accessed == "" || d.Usage != "user-approved" || d.Boundaries == nil || len(d.Entries) != 481 || len(d.Boundaries.Features) != 481 {
		return fmt.Errorf("invalid Priorat provenance or village count")
	}
	seen := map[string]bool{}
	counts := map[string]int{}
	for i, e := range d.Entries {
		f := d.Boundaries.Features[i]
		if e.Kind != "village" && e.Kind != "paratge" {
			return fmt.Errorf("invalid Priorat kind %q", e.Kind)
		}
		counts[e.Kind]++
		if f == nil || f.Geometry == nil {
			return fmt.Errorf("missing Priorat geometry")
		}
		switch f.Geometry.(type) {
		case orb.Polygon, orb.MultiPolygon:
		default:
			return fmt.Errorf("invalid Priorat geometry")
		}
		b := f.Geometry.Bound()
		if e.ID == "" || seen[e.ID] || e.Name == "" || f.Properties["id"] != e.ID || f.Properties["name"] != e.Name || f.Properties["kind"] != e.Kind || b.Min[0] < 0.6 || b.Max[0] > 1 || b.Min[1] < 41 || b.Max[1] > 41.4 || b.Min[0] >= b.Max[0] || b.Min[1] >= b.Max[1] {
			return fmt.Errorf("invalid Priorat village %q", e.ID)
		}

		// One label in the largest component, not one per clipped tile or island.
		var polys []orb.Polygon
		switch g := f.Geometry.(type) {
		case orb.Polygon:
			polys = []orb.Polygon{g}
		case orb.MultiPolygon:
			polys = g
		}
		var rings []geo.Ring
		largest := 0.0
		for _, poly := range polys {
			candidate := []geo.Ring{}
			for _, ring := range poly {
				r := geo.Ring{}
				for _, pt := range ring {
					r = append(r, geo.Pt{X: pt[0], Y: pt[1]})
				}
				candidate = append(candidate, r)
			}
			if len(candidate) > 0 && math.Abs(geo.SignedArea(candidate[0])) > largest {
				largest = math.Abs(geo.SignedArea(candidate[0]))
				rings = candidate
			}
		}
		if len(rings) == 0 {
			return fmt.Errorf("empty Priorat polygon")
		}
		center, _ := geo.PoleOfInaccessibility(rings, 0.00005)
		if e.Kind == "village" {
			d.Entries[i].Level = 2
		} else {
			d.Entries[i].Level = 3
		}
		d.Entries[i].Center = [2]float64{center.X, center.Y}
		seen[e.ID] = true
		d.Entries[i].BBox = [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
	}
	if counts["village"] != 12 || counts["paratge"] != 469 {
		return fmt.Errorf("invalid Priorat place counts")
	}
	if s.vineyards != nil {
		for _, f := range s.vineyards.features {
			if f.Properties["region"] != "priorat" {
				continue
			}
			id, _ := f.Properties["locality_id"].(string)
			if !strings.HasPrefix(id, "priorat-paratge-") || !seen[id] {
				return fmt.Errorf("unknown parcel paratge %q", id)
			}
		}
	}
	if err := d.loadClassification(dir); err != nil {
		return err
	}
	body, err := json.Marshal(&d)
	if err != nil {
		return err
	}
	var gz bytes.Buffer
	zw, _ := gzip.NewWriterLevel(&gz, gzip.BestCompression)
	_, _ = zw.Write(body)
	if err := zw.Close(); err != nil {
		return err
	}
	sum := sha256.Sum256(body)
	s.priorat = &d
	s.prioratBody, s.prioratGz, s.prioratETag = body, gz.Bytes(), `"`+hex.EncodeToString(sum[:8])+`"`
	return nil
}

// handlePriorat serves the whole Priorat dataset. It is built once at load time,
// so the content hash changes only when a new data version is deployed; clients
// revalidate with the ETag after the 5-minute freshness window, like the other APIs.
func (s *Server) handlePriorat(w http.ResponseWriter, r *http.Request) {
	if s.priorat == nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("ETag", s.prioratETag)
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.Header().Set("Vary", "Accept-Encoding")
	if strings.Contains(r.Header.Get("If-None-Match"), s.prioratETag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		_, _ = w.Write(s.prioratGz)
		return
	}
	_, _ = w.Write(s.prioratBody)
}
func (s *Server) searchPriorat(nq, fq string) []Result {
	out := []Result{}
	if s.priorat == nil {
		return out
	}
	for _, e := range s.priorat.Entries {
		score := 0.0
		if nq != "" {
			score = latinScore(normalize(e.Name), nq)
		}
		if nq == "priorat" && e.Kind == "village" {
			score = 80
		}
		if e.Kind == "village" && nq == "" && fq != "" && strings.Contains(koFold("프리오랏"), fq) {
			score = 80
		}
		if score > 0 {
			b := e.BBox
			out = append(out, Result{ID: e.ID, Name: e.Name, Region: "priorat", Type: "priorat", Score: score, BBox: &b})
		}
	}
	return out
}

func (d *prioratData) loadClassification(dir string) error {
	var extra prioratData
	ok, _, err := readOptionalJSON(filepath.Join(dir, "priorat-classification", "display.json"), &extra)
	if err != nil || !ok {
		return err
	}
	if extra.Boundaries == nil || len(extra.Entries) != 7 || len(extra.Boundaries.Features) != 88 || len(extra.Rasters) != 2 {
		return fmt.Errorf("invalid Priorat classification counts")
	}
	ids := map[string]bool{}
	for _, e := range extra.Entries {
		if ids[e.ID] || e.Name == "" || e.SourceURL == "" || e.BBox[0] < .6 || e.BBox[2] > 1 || e.BBox[1] < 41 || e.BBox[3] > 41.4 || e.BBox[0] >= e.BBox[2] || e.BBox[1] >= e.BBox[3] {
			return fmt.Errorf("invalid classified place %q", e.ID)
		}
		if e.Kind == "region" {
			if e.ID != "priorat-region" || e.Level != 1 {
				return fmt.Errorf("invalid DOQ region")
			}
		} else if e.Kind != "classified" || (e.Level != 4 && e.Level != 5) || e.RegistryDate != "2022-06-01" || e.Matched <= 0 || e.Matched > e.Total || e.Invalid > e.Matched {
			return fmt.Errorf("invalid vineyard classification")
		}
		ids[e.ID] = true
	}
	for _, f := range extra.Boundaries.Features {
		if f == nil || f.Geometry == nil || !ids[f.Properties.MustString("id", "")] {
			return fmt.Errorf("invalid classified geometry identity")
		}
		switch f.Geometry.(type) {
		case orb.Polygon, orb.MultiPolygon, orb.MultiLineString:
		default:
			return fmt.Errorf("invalid classified geometry type")
		}
		b := f.Geometry.Bound()
		if b.Min[0] < .6 || b.Max[0] > 1 || b.Min[1] < 41 || b.Max[1] > 41.4 {
			return fmt.Errorf("invalid classified bounds")
		}
	}
	extra.rasterDir = filepath.Join(dir, "priorat-classification")
	for i, r := range extra.Rasters {
		if r.ID != []string{"limits", "exclusion_zone"}[i] || r.URL != "/api/priorat-raster/"+r.ID+".png" {
			return fmt.Errorf("invalid Priorat raster")
		}
		for _, p := range r.Coordinates {
			if p[0] < .6 || p[0] > 1 || p[1] < 41 || p[1] > 41.4 {
				return fmt.Errorf("invalid raster extent")
			}
		}
		raw, err := os.ReadFile(filepath.Join(extra.rasterDir, r.ID+".png"))
		if err != nil {
			return err
		}
		if len(raw) < 8 || string(raw[:8]) != "\x89PNG\r\n\x1a\n" {
			return fmt.Errorf("invalid raster PNG")
		}
	}
	d.Entries = append(d.Entries, extra.Entries...)
	d.Boundaries.Features = append(d.Boundaries.Features, extra.Boundaries.Features...)
	d.Rasters = extra.Rasters
	d.rasterDir = extra.rasterDir
	d.ProducerGrades = extra.ProducerGrades
	d.Unresolved = extra.Unresolved
	return nil
}
func (s *Server) handlePrioratRaster(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	if s.priorat == nil || s.priorat.rasterDir == "" || (name != "limits.png" && name != "exclusion_zone.png") {
		http.NotFound(w, r)
		return
	}
	http.ServeFile(w, r, filepath.Join(s.priorat.rasterDir, name))
}
