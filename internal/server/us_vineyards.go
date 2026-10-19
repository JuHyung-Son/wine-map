package server

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"net/url"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
)

type vineyardData struct {
	features   []*geojson.Feature
	provenance map[string]interface{}
	regions    map[string][]byte
	entries    map[string][]byte
	named      map[string]NamedVineyard
}

func (s *Server) loadUSVineyards(dir string) error {
	d := &vineyardData{provenance: map[string]interface{}{}, regions: map[string][]byte{}, entries: map[string][]byte{}, named: map[string]NamedVineyard{}}
	for _, region := range []string{"napa", "willamette", "sonoma"} {
		var fc geojson.FeatureCollection
		ok, _, err := readOptionalJSON(filepath.Join(dir, "us-vineyards", region+".geojson"), &fc)
		if err != nil {
			return err
		}
		if !ok {
			continue
		}
		labels := map[string]bool{}
		// Keep downloadable polygons and attribution; add one point per named vineyard.
		polygons := append([]*geojson.Feature(nil), fc.Features...)
		for _, f := range polygons {
			if f == nil || f.Geometry == nil {
				return fmt.Errorf("missing vineyard geometry")
			}
			id, _ := f.Properties["id"].(string)
			name, _ := f.Properties["name"].(string)
			source, _ := f.Properties["source"].(string)
			url, _ := f.Properties["source_url"].(string)
			if id == "" || d.entries[id] != nil || f.Properties["region"] != region {
				return fmt.Errorf("invalid vineyard ID %q", id)
			}
			if !((source == "napa-county" && region == "napa" && url == "https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0") || (source == "osm" && strings.HasPrefix(url, "https://www.openstreetmap.org/"))) {
				return fmt.Errorf("invalid vineyard source %q", id)
			}
			switch f.Geometry.(type) {
			case orb.Polygon, orb.MultiPolygon:
			default:
				return fmt.Errorf("invalid vineyard polygon")
			}
			b := f.Geometry.Bound()
			if b.IsEmpty() || b.Min[0] < -125 || b.Max[0] > -121 || b.Min[1] < 37 || b.Max[1] > 47 {
				return fmt.Errorf("invalid vineyard bounds")
			}
			raw, err := json.Marshal(f.Properties)
			if err != nil {
				return err
			}
			d.entries[id] = gz(raw)
			if name != "" {
				box := [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
				d.named[id] = NamedVineyard{ID: id, Name: name, Region: region, Source: source, SourceURL: url, BBox: &box}
			}
			if name != "" && !labels[name] {
				coords, ok := f.Properties["center"].([]interface{})
				if !ok || len(coords) != 2 {
					return fmt.Errorf("invalid vineyard anchor")
				}
				x, xok := coords[0].(float64)
				y, yok := coords[1].(float64)
				if !xok || !yok || !b.Contains(orb.Point{x, y}) {
					return fmt.Errorf("invalid vineyard anchor")
				}
				label := geojson.NewFeature(orb.Point{x, y})
				label.Properties = f.Properties
				fc.Append(label)
				labels[name] = true
			}
		}
		raw, err := json.Marshal(fc)
		if err != nil {
			return err
		}
		d.regions[region] = gz(raw)
		d.features = append(d.features, fc.Features...)
		d.provenance[region] = fc.ExtraMembers
	}
	s.vineyards = d
	return nil
}
func (s *Server) handleUSVineyards(w http.ResponseWriter, r *http.Request) {
	if s.vineyards != nil {
		if raw, ok := s.vineyards.regions[r.PathValue("region")]; ok {
			serveGz(w, r, raw)
			return
		}
	}
	http.NotFound(w, r)
}

// Map requests are viewport-based; region endpoints remain available for downloads.
func (s *Server) handleUSVineyardViewport(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(r.URL.Query().Get("bbox"), ",")
	if len(parts) != 4 {
		http.Error(w, "invalid bbox", http.StatusBadRequest)
		return
	}
	var coords [4]float64
	for i, part := range parts {
		v, err := strconv.ParseFloat(part, 64)
		if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
			http.Error(w, "invalid bbox", http.StatusBadRequest)
			return
		}
		coords[i] = v
	}
	if coords[0] < -180 || coords[2] > 180 || coords[1] < -90 || coords[3] > 90 || coords[0] >= coords[2] || coords[1] >= coords[3] {
		http.Error(w, "invalid bbox", http.StatusBadRequest)
		return
	}
	if s.vineyards == nil {
		http.NotFound(w, r)
		return
	}
	bounds := orb.Bound{Min: orb.Point{coords[0], coords[1]}, Max: orb.Point{coords[2], coords[3]}}
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"sources": s.vineyards.provenance}
	for _, feature := range s.vineyards.features {
		if feature.Geometry.Bound().Intersects(bounds) {
			fc.Append(feature)
		}
	}
	raw, err := json.Marshal(fc)
	if err != nil {
		http.Error(w, "geometry encoding failed", http.StatusInternalServerError)
		return
	}
	serveGz(w, r, gz(raw))
}

func (s *Server) handleUSVineyard(w http.ResponseWriter, r *http.Request) {
	if s.vineyards != nil {
		if raw, ok := s.vineyards.entries[r.PathValue("id")]; ok {
			serveGz(w, r, raw)
			return
		}
	}
	http.NotFound(w, r)
}

// A verified name does not imply a verified location or planting boundary.
type NamedVineyard struct {
	Note              string      `json:"note,omitempty"`
	Grapes            []string    `json:"grapes,omitempty"`
	Planted           string      `json:"planted,omitempty"`
	ID                string      `json:"id"`
	Name              string      `json:"name"`
	Region            string      `json:"region"`
	Producer          string      `json:"producer,omitempty"`
	Source            string      `json:"source"`
	SourceURL         string      `json:"source_url"`
	Accessed          string      `json:"accessed"`
	Area              string      `json:"area,omitempty"`
	Aliases           []string    `json:"aliases,omitempty"`
	AdditionalSources []string    `json:"additional_sources,omitempty"`
	GeometryIDs       []string    `json:"geometry_ids,omitempty"`
	GeometrySources   []string    `json:"geometry_sources,omitempty"`
	BBox              *[4]float64 `json:"bbox,omitempty"`
}

func (s *Server) loadNamedVineyards(dir string) error {
	var entries []NamedVineyard
	if _, err := readContent(filepath.Join(dir, "us-vineyards.json"), &entries); err != nil {
		return err
	}
	if s.vineyards == nil {
		s.vineyards = &vineyardData{regions: map[string][]byte{}, entries: map[string][]byte{}, named: map[string]NamedVineyard{}}
	}
	d := s.vineyards
	seen := map[string]bool{}
	for _, e := range entries {
		u, err := url.Parse(e.SourceURL)
		if err != nil || u.Scheme != "https" || u.Host == "" || e.Source != "official" || e.Accessed == "" || e.Name == "" || !strings.HasPrefix(e.ID, "named-") || seen[e.ID] || (e.Region != "napa" && e.Region != "willamette" && e.Region != "sonoma") {
			return fmt.Errorf("invalid named vineyard %q", e.ID)
		}
		if e.BBox != nil || len(e.GeometrySources) > 0 {
			return fmt.Errorf("named vineyard %s requires explicit geometry references, not invented bounds", e.ID)
		}
		seen[e.ID] = true
		for _, id := range e.GeometryIDs {
			g, ok := d.named[id]
			if !ok || g.BBox == nil || g.Region != e.Region {
				return fmt.Errorf("unknown vineyard geometry %s", id)
			}
			if e.BBox == nil {
				b := *g.BBox
				e.BBox = &b
			} else {
				e.BBox[0] = min(e.BBox[0], g.BBox[0])
				e.BBox[1] = min(e.BBox[1], g.BBox[1])
				e.BBox[2] = max(e.BBox[2], g.BBox[2])
				e.BBox[3] = max(e.BBox[3], g.BBox[3])
			}
			e.GeometrySources = append(e.GeometrySources, g.SourceURL)
		}
		raw, err := json.Marshal(e)
		if err != nil {
			return err
		}
		d.entries[e.ID] = gz(raw)
		d.named[e.ID] = e
	}
	return nil
}

func (s *Server) searchVineyards(nq, fq string) []Result {
	if s.vineyards == nil {
		return nil
	}
	linked := map[string]bool{}
	ids := make([]string, 0, len(s.vineyards.named))
	for id, e := range s.vineyards.named {
		ids = append(ids, id)
		for _, g := range e.GeometryIDs {
			linked[g] = true
		}
	}
	sort.Strings(ids)
	seen := map[string]bool{}
	out := []Result{}
	for _, id := range ids {
		e := s.vineyards.named[id]
		if linked[id] {
			continue
		}
		key := e.Region + "/" + normalize(e.Name)
		if seen[key] {
			continue
		}
		seen[key] = true
		score := 0.0
		for i, v := range append([]string{e.Name, e.Producer}, e.Aliases...) {
			match := 0.0
			if nq != "" {
				match = latinScore(normalize(v), nq)
			} else if fq != "" && strings.Contains(koFold(v), fq) {
				match = 100
			}
			// A producer-name query should show the producer before its many vineyards.
			if i > 0 {
				match -= 10
			}
			score = max(score, match)
		}
		if score > 0 {
			out = append(out, Result{ID: id, Name: e.Name, Type: "vineyard", Vineyards: e.GeometryIDs, Region: e.Region, Village: e.Area, Note: e.Producer, Score: score, BBox: e.BBox})
		}
	}
	return out
}
