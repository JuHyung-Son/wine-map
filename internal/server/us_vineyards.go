package server

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"github.com/paulmach/orb/planar"
	"log"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"strconv"
	"strings"
	"winemap/internal/geo"
	"winemap/internal/tiles"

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
	for _, region := range []string{"napa", "willamette", "sonoma", "priorat", "ribera", "chianti-classico", "etna"} {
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
			sigpac := source == "sigpac" && region == "ribera" && strings.HasPrefix(url, "https://ftp.itacyl.es/cartografia/05_SIGPAC/2025_ETRS89/Parcelario_SIGPAC_CyL_Municipios/") && f.Properties["year"] == float64(2025) && f.Properties["usage_code"] == "VI"
			if !(sigpac || (source == "napa-county" && region == "napa" && url == "https://gis.napacounty.gov/arcgis/rest/services/Hosted/Permitted_Agricultural_Fields/FeatureServer/0") || (source == "osm" && strings.HasPrefix(url, "https://www.openstreetmap.org/")) || (source == "doq-priorat" && region == "priorat" && url == "https://gis2.moval.es/doqpriorat/visor/" && fc.ExtraMembers["usage"] == "user-approved")) {
				return fmt.Errorf("invalid vineyard source %q", id)
			}
			switch f.Geometry.(type) {
			case orb.Polygon, orb.MultiPolygon:
			default:
				return fmt.Errorf("invalid vineyard polygon")
			}
			b := f.Geometry.Bound()
			validBounds := b.Min[0] >= -125 && b.Max[0] <= -121 && b.Min[1] >= 37 && b.Max[1] <= 47
			if region == "priorat" {
				validBounds = b.Min[0] >= .6 && b.Max[0] <= 1 && b.Min[1] >= 41 && b.Max[1] <= 41.4
			}
			if region == "ribera" {
				validBounds = b.Min[0] >= -5 && b.Max[0] <= -2.5 && b.Min[1] >= 41 && b.Max[1] <= 42
			}
			if region == "chianti-classico" || region == "etna" {
				validBounds = source == "osm" && b.Min[0] >= 6 && b.Max[0] <= 19 && b.Min[1] >= 35 && b.Max[1] <= 48
			}
			if b.IsEmpty() || !validBounds {
				return fmt.Errorf("invalid vineyard bounds")
			}
			raw, err := json.Marshal(f.Properties)
			if err != nil {
				return err
			}
			d.entries[id] = gz(raw)
			// Anonymous county fields can receive a reviewed catalog identity later.
			box := [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
			d.named[id] = NamedVineyard{ID: id, Name: name, Region: region, Source: source, SourceURL: url, BBox: &box}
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
	zoom := math.Inf(1)
	if z := r.URL.Query().Get("zoom"); z != "" {
		var err error
		zoom, err = strconv.ParseFloat(z, 64)
		if err != nil || math.IsNaN(zoom) || math.IsInf(zoom, 0) || zoom < 0 || zoom > 24 {
			http.Error(w, "invalid zoom", http.StatusBadRequest)
			return
		}
	}
	bounds := orb.Bound{Min: orb.Point{coords[0], coords[1]}, Max: orb.Point{coords[2], coords[3]}}
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"sources": s.vineyards.provenance}
	for _, feature := range s.vineyards.features {
		if minZoom, ok := feature.Properties["min_display_zoom"].(float64); ok && zoom < minZoom {
			continue
		}
		if r.URL.Query().Get("area_estimates") == "1" && feature.Properties["location_method"] != "area-estimate" {
			continue
		}
		if feature.Geometry.Bound().Intersects(bounds) {
			fc.Append(feature)
		}
	}
	raw, err := json.Marshal(fc)
	if err != nil {
		http.Error(w, "geometry encoding failed", http.StatusInternalServerError)
		return
	}
	h := w.Header()
	h.Set("Content-Type", "application/json; charset=utf-8")
	// The client snaps bbox and zoom to a tile grid, so these URLs repeat across visitors.
	h.Set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800")
	h.Set("Vary", "Accept-Encoding")
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
		h.Set("Content-Encoding", "gzip")
		raw = gz(raw)
	}
	w.Write(raw)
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
type VineyardAreaEstimate struct {
	Label        string     `json:"label,omitempty"`
	UncertaintyM float64    `json:"uncertainty_m"`
	BBox         [4]float64 `json:"bbox"`
}

type NamedVineyard struct {
	ProducerID        string                 `json:"producer_id,omitempty"`
	LocationLabel     string                 `json:"location_label,omitempty"`
	AreaEstimates     []VineyardAreaEstimate `json:"area_estimates,omitempty"`
	Note              string                 `json:"note,omitempty"`
	Grapes            []string               `json:"grapes,omitempty"`
	Planted           string                 `json:"planted,omitempty"`
	ID                string                 `json:"id"`
	Name              string                 `json:"name"`
	Region            string                 `json:"region"`
	Producer          string                 `json:"producer,omitempty"`
	Source            string                 `json:"source"`
	SourceURL         string                 `json:"source_url"`
	Accessed          string                 `json:"accessed"`
	Area              string                 `json:"area,omitempty"`
	Aliases           []string               `json:"aliases,omitempty"`
	AdditionalSources []string               `json:"additional_sources,omitempty"`
	GeometryIDs       []string               `json:"geometry_ids,omitempty"`
	GeometrySources   []string               `json:"geometry_sources,omitempty"`
	BBox              *[4]float64            `json:"bbox,omitempty"`
	LocationKind      string                 `json:"location_kind,omitempty"`
	LocationMethod    string                 `json:"location_method,omitempty"`
	UncertaintyM      float64                `json:"uncertainty_m,omitempty"`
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
	if err := s.loadVineyardGeography(dir); err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, e := range entries {
		u, err := url.Parse(e.SourceURL)
		if err != nil || u.Scheme != "https" || u.Host == "" || e.Source != "official" || e.Accessed == "" || e.Name == "" || !strings.HasPrefix(e.ID, "named-") || seen[e.ID] || (e.Region != "napa" && e.Region != "willamette" && e.Region != "sonoma" && e.Region != "ribera" && e.Region != "chianti-classico" && e.Region != "etna") {
			return fmt.Errorf("invalid named vineyard %q", e.ID)
		}
		if e.BBox != nil || len(e.GeometrySources) > 0 || e.LocationMethod != "" || e.UncertaintyM != 0 || len(e.AreaEstimates) > 0 || e.LocationLabel != "" {
			return fmt.Errorf("named vineyard %s requires explicit geometry references, not invented bounds", e.ID)
		}
		seen[e.ID] = true
		for _, id := range e.GeometryIDs {
			g, ok := d.named[id]
			if !ok || g.BBox == nil || g.Region != e.Region {
				return fmt.Errorf("unknown vineyard geometry %s", id)
			}
			// Expand each candidate separately before combining distant sub-sites.
			b := *g.BBox
			if g.UncertaintyM > 0 {
				dy := g.UncertaintyM / 111320
				dx := dy / math.Cos((b[1]+b[3])/2*math.Pi/180)
				b = [4]float64{b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy}
			}
			if g.LocationMethod == "area-estimate" {
				e.AreaEstimates = append(e.AreaEstimates, VineyardAreaEstimate{Label: g.LocationLabel, UncertaintyM: g.UncertaintyM, BBox: b})
			}
			if e.BBox == nil {
				e.BBox = &b
			} else {
				e.BBox[0] = min(e.BBox[0], b[0])
				e.BBox[1] = min(e.BBox[1], b[1])
				e.BBox[2] = max(e.BBox[2], b[2])
				e.BBox[3] = max(e.BBox[3], b[3])
			}
			if !slices.Contains(e.GeometrySources, g.SourceURL) {
				e.GeometrySources = append(e.GeometrySources, g.SourceURL)
			}
			e.LocationKind = g.LocationKind
			e.LocationMethod = g.LocationMethod
			e.UncertaintyM = max(e.UncertaintyM, g.UncertaintyM)
			if e.LocationKind == "" {
				e.LocationKind = "boundary"
			}
		}

		raw, err := json.Marshal(e)
		if err != nil {
			return err
		}
		d.entries[e.ID] = gz(raw)
		d.named[e.ID] = e
	}
	s.warnStaleVineyardTiles(dir)
	return s.nameVineyardGeography(entries)
}

// officialRegister marks plots copied unchanged from a public planting register,
// unlike "map-registration" shapes traced from a producer's map.
const officialRegister = "official-register"

// ARTEA Vigneti (Regione Toscana, CC BY) is the only register accepted so far.
const arteaVigneti = "https://dati.toscana.it/dataset/vigneti-regione-toscana"

// checkRegisterPlots accepts only exact, attributable Chianti Classico plots:
// each shape has to name the register rows it was built from.
func checkRegisterPlots(f *geojson.Feature) error {
	p := f.Properties
	if p["region"] != "chianti-classico" || p["source"] != "official" || p["source_url"] != arteaVigneti || p["license"] != "CC BY" {
		return fmt.Errorf("unsupported register, region or license")
	}
	// The register gives exact plots; an approximate shape belongs to another method.
	if approx, ok := p["approx"].(bool); !ok || approx || p["uncertainty_m"] != nil {
		return fmt.Errorf("register plots are not approximate")
	}
	if name, _ := p["register_name"].(string); name == "" || p["meaning"] != "registered_plots_of_same_name" {
		return fmt.Errorf("missing registered name or meaning")
	}
	if snapshot, _ := p["source_snapshot"].(string); snapshot == "" {
		return fmt.Errorf("missing register snapshot")
	}
	ids, _ := p["register_objectids"].([]interface{})
	if len(ids) == 0 {
		return fmt.Errorf("missing register rows")
	}
	seen := map[float64]bool{}
	for _, v := range ids {
		n, ok := v.(float64)
		if !ok || n < 1 || n != math.Trunc(n) || seen[n] {
			return fmt.Errorf("invalid register row %v", v)
		}
		seen[n] = true
	}
	var polygons orb.MultiPolygon
	switch g := f.Geometry.(type) {
	case orb.Polygon:
		polygons = orb.MultiPolygon{g}
	case orb.MultiPolygon:
		polygons = g
	}
	if len(polygons) == 0 {
		return fmt.Errorf("register plots must be polygons")
	}
	for _, polygon := range polygons {
		if len(polygon) == 0 {
			return fmt.Errorf("empty polygon")
		}
		for _, ring := range polygon {
			if len(ring) < 4 || !ring.Closed() || planar.Area(ring) == 0 {
				return fmt.Errorf("invalid polygon ring")
			}
		}
	}
	return nil
}

// Curated producer maps are independent of the anonymous county/OSM layer.
func (s *Server) loadVineyardGeography(dir string) error {
	var fc geojson.FeatureCollection
	if _, err := readContent(filepath.Join(dir, "us-vineyard-geography.geojson"), &fc); err != nil {
		return err
	}
	d := s.vineyards
	for _, f := range fc.Features {
		if f == nil || f.Geometry == nil {
			return fmt.Errorf("missing vineyard geography")
		}
		id, _ := f.Properties["id"].(string)
		name, _ := f.Properties["name"].(string)
		region, _ := f.Properties["region"].(string)
		source, _ := f.Properties["source"].(string)
		link, _ := f.Properties["source_url"].(string)
		method, _ := f.Properties["location_method"].(string)
		registeredChianti := region == "chianti-classico" && method == "map-registration" && source == "official"
		register := method == officialRegister
		if register {
			if err := checkRegisterPlots(f); err != nil {
				return fmt.Errorf("invalid vineyard register plots %q: %w", id, err)
			}
		}
		u, err := url.Parse(link)
		if id == "" || d.entries[id] != nil || name == "" || (!registeredChianti && !register && region != "napa" && region != "sonoma" && region != "willamette") || err != nil || u.Scheme != "https" || u.Host == "" || (source != "official" && !(source == "wikidata" && u.Host == "www.wikidata.org") && !(source == "osm" && u.Host == "www.openstreetmap.org") && !(source == "google-maps" && u.Host == "www.google.com" && strings.HasPrefix(u.Path, "/maps/"))) {
			return fmt.Errorf("invalid vineyard geography %q", id)
		}
		kind := "boundary"
		switch f.Geometry.(type) {
		case orb.Point:
			kind = "point"
		case orb.Polygon, orb.MultiPolygon:
		default:
			return fmt.Errorf("invalid vineyard geography type %q", id)
		}
		b := f.Geometry.Bound()
		validBounds := b.Min[0] >= -125 && b.Max[0] <= -121 && b.Min[1] >= 37 && b.Max[1] <= 47
		if registeredChianti || register {
			validBounds = b.Min[0] > 10.8 && b.Max[0] < 11.8 && b.Min[1] > 43 && b.Max[1] < 44
		}
		if b.IsEmpty() || !validBounds {
			return fmt.Errorf("invalid vineyard geography bounds %q", id)
		}
		uncertainty, _ := f.Properties["uncertainty_m"].(float64)
		if !register && (method != "" || uncertainty != 0) {
			approx, _ := f.Properties["approx"].(bool)
			limit := 2000.0
			if method == "area-estimate" {
				limit = 10000
			}
			if (method != "map-registration" && method != "area-estimate" && !(method == "google-maps" && source == "google-maps")) || (kind != "point" && !registeredChianti) || !approx || math.IsNaN(uncertainty) || math.IsInf(uncertainty, 0) || uncertainty < 10 || uncertainty > limit {
				return fmt.Errorf("invalid vineyard registration uncertainty %q", id)
			}
			if registeredChianti && kind == "boundary" {
				references, _ := f.Properties["reference_sources"].([]interface{})
				if len(references) == 0 || f.Properties["meaning"] != "georeferenced_vineyard_reference" || f.Properties["source_snapshot"] == nil {
					return fmt.Errorf("missing vineyard map registration evidence %q", id)
				}
			}
		}
		f.Properties["location_kind"] = kind
		box := [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
		raw, err := json.Marshal(f.Properties)
		if err != nil {
			return err
		}
		d.entries[id] = gz(raw)
		label, _ := f.Properties["location_label"].(string)
		d.named[id] = NamedVineyard{ID: id, Name: name, Region: region, Source: source, SourceURL: link, BBox: &box, LocationKind: kind, LocationMethod: method, LocationLabel: label, UncertaintyM: uncertainty}
		d.features = append(d.features, f)
	}
	return nil
}

// Keep source geometry IDs for highlighting, but open the named vineyard and
// show its canonical name. One label per vineyard, not one per planting block.
func (s *Server) nameVineyardGeography(entries []NamedVineyard) error {
	d := s.vineyards
	linked := map[string]NamedVineyard{}
	for _, e := range entries {
		for _, id := range e.GeometryIDs {
			linked[id] = e
		}
	}
	features := []*geojson.Feature{}
	labels := map[string]bool{}
	for _, f := range d.features {
		_, point := f.Geometry.(orb.Point)
		// Existing OSM point features are generated labels, not source points.
		if point && f.Properties["location_kind"] != "point" {
			continue
		}
		id, _ := f.Properties["id"].(string)
		name, _ := f.Properties["name"].(string)
		region, _ := f.Properties["region"].(string)
		key := region + "/" + name
		if e, ok := linked[id]; ok {
			name, key = e.Name, e.ID
			f.Properties["catalog_id"] = e.ID
			f.Properties["catalog_name"] = e.Name
			// Anonymous SIGPAC polygons have no label anchor until a name is reviewed.
			if !point && f.Properties["center"] == nil {
				var polygon orb.Polygon
				switch g := f.Geometry.(type) {
				case orb.Polygon:
					polygon = g
				case orb.MultiPolygon:
					for _, p := range g {
						if math.Abs(planar.Area(p)) > math.Abs(planar.Area(polygon)) {
							polygon = p
						}
					}
				}
				rings := make([]geo.Ring, len(polygon))
				for i, ring := range polygon {
					for _, p := range ring {
						rings[i] = append(rings[i], geo.Pt{X: p[0], Y: p[1]})
					}
				}
				if len(rings) == 0 {
					return fmt.Errorf("empty named vineyard polygon %q", id)
				}
				anchor, _ := geo.PoleOfInaccessibility(rings, 0.00001)
				f.Properties["center"] = []interface{}{anchor.X, anchor.Y}
			}
		}
		features = append(features, f)
		if name == "" || labels[key] {
			continue
		}
		labels[key] = true
		if point {
			continue
		}
		coords, ok := f.Properties["center"].([]interface{})
		if !ok || len(coords) != 2 {
			return fmt.Errorf("missing vineyard anchor %q", id)
		}
		x, xok := coords[0].(float64)
		y, yok := coords[1].(float64)
		if !xok || !yok || !f.Geometry.Bound().Contains(orb.Point{x, y}) {
			return fmt.Errorf("invalid vineyard anchor %q", id)
		}
		label := geojson.NewFeature(orb.Point{x, y})
		label.Properties = f.Properties
		features = append(features, label)
	}
	d.features = features
	for _, region := range []string{"napa", "sonoma", "willamette", "priorat", "ribera", "chianti-classico", "etna"} {
		fc := geojson.NewFeatureCollection()
		fc.ExtraMembers = geojson.Properties{"provenance": d.provenance[region], "additional_geography": "Source, meaning and license are provided per feature. Source maps are reference boundaries, not cadastral surveys or ownership."}
		for _, f := range features {
			if f.Properties["region"] == region {
				fc.Append(f)
			}
		}
		if len(fc.Features) == 0 {
			continue
		}
		raw, err := json.Marshal(fc)
		if err != nil {
			return err
		}
		d.regions[region] = gz(raw)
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
		if e.Name == "" || linked[id] {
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

// Selected fields bypass viewport and minimum-display-zoom filtering.
func (s *Server) handleSelectedVineyard(w http.ResponseWriter, r *http.Request) {
	if s.vineyards == nil {
		http.NotFound(w, r)
		return
	}
	id := r.PathValue("id")
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"sources": s.vineyards.provenance}
	for _, f := range s.vineyards.features {
		if f.Properties["id"] == id || f.Properties["catalog_id"] == id {
			fc.Append(f)
		}
	}
	if len(fc.Features) == 0 && s.vineyards.entries[id] == nil {
		http.NotFound(w, r)
		return
	}
	writeJSON(w, r, fc)
}

// VineyardAttribution credits the sources of the static vineyard tiles.
const VineyardAttribution = "© OpenStreetMap contributors (ODbL) · Napa County · ITACyL SIGPAC 2025 · DOQ Priorat · Regione Toscana · ARTEA, Vigneti 2025 (CC BY) · official vineyard maps"

// VineyardContentHashField is the archive metadata key holding the hash of
// the content files the tiles were built from.
const VineyardContentHashField = "content_sha256"

// VineyardFeatures returns the features /api/us-vineyards serves, plus the
// catalog producer, and the hash of the content files behind them.
func VineyardFeatures(dataDir, contentDir string) ([]*geojson.Feature, string, error) {
	s := &Server{}
	if err := s.loadUSVineyards(dataDir); err != nil {
		return nil, "", err
	}
	if err := s.loadNamedVineyards(contentDir); err != nil {
		return nil, "", err
	}
	for _, f := range s.vineyards.features {
		id, _ := f.Properties["catalog_id"].(string)
		if producer := s.vineyards.named[id].Producer; producer != "" {
			f.Properties["producer"] = producer
		}
	}
	hash, err := vineyardContentHash(contentDir)
	return s.vineyards.features, hash, err
}

func vineyardContentHash(dir string) (string, error) {
	h := sha256.New()
	for _, name := range []string{"us-vineyards.json", "us-vineyard-geography.geojson"} {
		raw, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil && !os.IsNotExist(err) {
			return "", err
		}
		fmt.Fprintf(h, "%s %d\n", name, len(raw))
		h.Write(raw)
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

func (s *Server) loadVineyardTiles(dir string) error {
	rd, err := tiles.OpenReader(filepath.Join(dir, "vineyards.pmtiles"))
	if os.IsNotExist(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("vineyards.pmtiles: %w", err)
	}
	s.vineyardTiles = rd
	return nil
}

// Names and catalog IDs in the tiles come from content/, which ships with the
// code while the archive ships with the data.
func (s *Server) warnStaleVineyardTiles(dir string) {
	if s.vineyardTiles == nil {
		return
	}
	hash, err := vineyardContentHash(dir)
	if err == nil {
		var meta map[string]interface{}
		if meta, err = s.vineyardTiles.Metadata(); err == nil && meta[VineyardContentHashField] == hash {
			return
		}
	}
	log.Printf("warning: vineyards.pmtiles was not built from the current vineyard content; run `pipeline vineyards` (%v)", err)
}

func (s *Server) handleVineyardTile(w http.ResponseWriter, r *http.Request) {
	if s.vineyardTiles == nil {
		http.NotFound(w, r)
		return
	}
	z, x, y, ok := parseZXY(r)
	if !ok {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	data, err := s.vineyardTiles.Get(z, x, y)
	if err != nil {
		http.Error(w, "tile read failed", http.StatusInternalServerError)
		return
	}
	h := w.Header()
	h.Set("Cache-Control", "public, max-age=86400")
	if data == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	sum := sha256.Sum256(data)
	etag := `"` + hex.EncodeToString(sum[:8]) + `"`
	h.Set("ETag", etag)
	// Contains also accepts the weak form a proxy may send back.
	if strings.Contains(r.Header.Get("If-None-Match"), etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	h.Set("Content-Type", "application/vnd.mapbox-vector-tile")
	h.Set("Content-Encoding", "gzip")
	w.Write(data)
}
