package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"path/filepath"
	"slices"
	"strings"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geo"
	"github.com/paulmach/orb/geojson"
)

// AVA boundaries designate appellations, not quality grades or planted parcels.
type AVAElevation struct {
	Min     float64 `json:"elev_min"`
	Max     float64 `json:"elev_max"`
	Mean    float64 `json:"elev_mean"`
	Samples int     `json:"samples"`
}
type AVATerrainRegion struct {
	Bounds [4]float64 `json:"bounds"`
	Tiles  int        `json:"tiles"`
}
type AVA struct {
	Broad   bool          `json:"broad"`
	Regions []string      `json:"regions,omitempty"`
	Terrain *AVAElevation `json:"terrain,omitempty"`
	// Source names the outline's origin: "ttb" (AVA Map Explorer) or "uc-davis" (content/us-avas.geojson).
	Source    string     `json:"source"`
	ID        string     `json:"id"`
	Name      string     `json:"name"`
	Region    string     `json:"region"`
	CFR       string     `json:"cfr"`
	SourceURL string     `json:"source_url"`
	Within    []string   `json:"within"`
	Overlaps  []string   `json:"overlaps"`
	AreaHa    float64    `json:"area_ha"`
	BBox      [4]float64 `json:"bbox"`
}

type avaData struct {
	VineyardRegions []string                    `json:"vineyard_regions,omitempty"`
	TerrainRegions  map[string]AVATerrainRegion `json:"terrain_regions,omitempty"`
	TerrainSources  json.RawMessage             `json:"terrain_sources,omitempty"`
	Entries         []AVA                       `json:"entries"`
	Accessed        string                      `json:"accessed"`
	// NationalAccessed dates the UC Davis outlines ("uc-davis" entries).
	NationalAccessed string `json:"national_accessed,omitempty"`
	elevation        avaElevation
	hasElevation     bool
	archives         map[string]terrainArchive
	shapes           *geojson.FeatureCollection
	geometry         []byte
	encoded          []byte
}

// avaElevation mirrors ava-elevation.json (scripts/build_ava_terrain.py).
type avaElevation struct {
	Entries map[string]AVAElevation     `json:"entries"`
	Regions map[string]AVATerrainRegion `json:"regions"`
	Sources json.RawMessage             `json:"sources"`
}

func avaRelations(s string) []string {
	out := []string{}
	for _, name := range strings.Split(s, ",") {
		name = strings.TrimSpace(name)
		if name != "" && name != "None" {
			out = append(out, name)
		}
	}
	return out
}

// avaRegions are the RegionId values (web/src/regions.ts) an AVA can belong to.
// "us-ava" holds every AVA outside the named regions.
var avaRegions = []string{"napa", "willamette", "sonoma", "paso-robles", "santa-barbara", "walla-walla", "finger-lakes", "us-ava"}

type avaFile struct {
	Features   []*geojson.Feature `json:"features"`
	Provenance struct {
		Accessed string `json:"accessed"`
		CRS      string `json:"output_crs"`
	} `json:"provenance"`
}

func (f avaFile) check() error {
	if f.Provenance.CRS != "EPSG:4326" || f.Provenance.Accessed == "" {
		return fmt.Errorf("AVA requires EPSG:4326 and provenance")
	}
	return nil
}

// add appends the AVAs that d does not have yet; an outline already there wins.
func (d *avaData) add(features []*geojson.Feature, source string) error {
	have := map[string]bool{}
	for _, e := range d.Entries {
		have[e.ID] = true
	}
	seen := map[string]bool{}
	for _, f := range features {
		if f == nil || f.Geometry == nil {
			return fmt.Errorf("AVA missing geometry")
		}
		switch f.Geometry.(type) {
		case orb.Polygon, orb.MultiPolygon:
		default:
			return fmt.Errorf("AVA requires polygon")
		}
		str := func(key string) string { v, _ := f.Properties[key].(string); return v }
		e := AVA{ID: str("id"), Name: str("name"), Region: str("region"), Source: source, CFR: str("cfr"), SourceURL: str("source_url"), Within: avaRelations(str("Within")), Overlaps: avaRelations(str("Partially_Overlaps")), AreaHa: geo.Area(f.Geometry) / 10000}
		if rs, ok := f.Properties["regions"].([]interface{}); ok {
			for _, r := range rs {
				if v, ok := r.(string); ok {
					e.Regions = append(e.Regions, v)
				}
			}
		}
		b := f.Geometry.Bound()
		e.BBox = [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
		// The United States from Hawaii to New England; catches swapped or projected coordinates.
		if e.ID == "" || seen[e.ID] || e.Name == "" || e.SourceURL == "" || str("Status") != "Established" || !slices.Contains(avaRegions, e.Region) || e.AreaHa <= 0 || b.Min[0] < -161 || b.Max[0] > -66 || b.Min[1] < 18 || b.Max[1] > 50 {
			return fmt.Errorf("invalid AVA %q", e.ID)
		}
		seen[e.ID] = true
		if have[e.ID] {
			continue
		}
		d.Entries = append(d.Entries, e)
		// Smaller nested AVAs win map hits. No quality or grade implied.
		feature := geojson.NewFeature(f.Geometry)
		feature.ID = e.ID
		feature.Properties = geojson.Properties{"id": e.ID, "name": e.Name, "region": e.Region, "regions": append([]string{e.Region}, e.Regions...), "s": 1 / e.AreaHa}
		d.shapes.Append(feature)
	}
	if len(d.Entries) == 0 {
		return fmt.Errorf("empty AVA dataset")
	}
	return nil
}

// addTerrain attaches the elevation summaries. A region without tiles has none.
func (d *avaData) addTerrain() error {
	if !d.hasElevation {
		return nil
	}
	for i := range d.Entries {
		e := &d.Entries[i]
		t, ok := d.elevation.Entries[e.ID]
		r, hasRegion := d.elevation.Regions[e.Region]
		if !hasRegion && !ok {
			continue
		}
		if !ok || t.Samples <= 0 || t.Min > t.Mean || t.Mean > t.Max || r.Tiles <= 0 {
			return fmt.Errorf("invalid AVA elevation %s", e.ID)
		}
		if d.archives["ava-terrain-"+e.Region].Reader == nil {
			return fmt.Errorf("missing AVA terrain %s", e.Region)
		}
		e.Terrain = &t
	}
	d.TerrainRegions, d.TerrainSources = d.elevation.Regions, d.elevation.Sources
	return nil
}

// encode derives the hierarchy and builds the two responses.
func (d *avaData) encode() error {
	// Containment comes from the published Within names, never area or camera size.
	// An AVA is broad when another AVA in this dataset lists it as a parent.
	// Partial overlaps are not containment. The map fills only the leaves.
	parents := map[string]bool{}
	for _, entry := range d.Entries {
		for _, name := range entry.Within {
			parents[name] = true
		}
	}
	for i := range d.Entries {
		d.Entries[i].Broad = parents[d.Entries[i].Name]
		d.shapes.Features[i].Properties["broad"] = d.Entries[i].Broad
	}
	raw, err := json.Marshal(d.shapes)
	if err != nil {
		return err
	}
	d.geometry = gz(raw)
	if raw, err = json.Marshal(d); err != nil {
		return err
	}
	d.encoded = gz(raw)
	return nil
}

// loadNationalAVAs adds the AVAs of content/us-avas.geojson to the pipeline's.
// Without pipeline data they stand alone.
func (s *Server) loadNationalAVAs(dir string) error {
	var source avaFile
	ok, _, err := readOptionalJSON(filepath.Join(dir, "us-avas.geojson"), &source)
	if err != nil || !ok {
		return err
	}
	if err := source.check(); err != nil {
		return err
	}
	d := &avaData{Accessed: source.Provenance.Accessed, Entries: []AVA{}, shapes: geojson.NewFeatureCollection()}
	if s.ava != nil {
		*d = *s.ava
	}
	d.NationalAccessed = source.Provenance.Accessed
	if err := d.add(source.Features, "uc-davis"); err != nil {
		return err
	}
	if err := d.addTerrain(); err != nil {
		return err
	}
	if err := d.encode(); err != nil {
		return err
	}
	s.ava = d
	return nil
}

func (s *Server) loadAVA(dir string) error {
	var source avaFile
	ok, _, err := readOptionalJSON(filepath.Join(dir, "ava.geojson"), &source)
	if err != nil || !ok {
		return err
	}
	if err := source.check(); err != nil {
		return err
	}
	d := &avaData{Accessed: source.Provenance.Accessed, Entries: []AVA{}, shapes: geojson.NewFeatureCollection()}
	if s.vineyards != nil {
		for _, region := range []string{"napa", "willamette", "sonoma"} {
			if s.vineyards.regions[region] != nil {
				d.VineyardRegions = append(d.VineyardRegions, region)
			}
		}
	}
	if err := d.add(source.Features, "ttb"); err != nil {
		return err
	}
	d.elevation, d.archives = avaElevation{}, s.terrainArchives
	if d.hasElevation, _, err = readOptionalJSON(filepath.Join(dir, "ava-elevation.json"), &d.elevation); err != nil {
		return err
	}
	if err := d.addTerrain(); err != nil {
		return err
	}
	if err := d.encode(); err != nil {
		return err
	}
	s.ava = d
	return nil
}

func (s *Server) handleAVA(w http.ResponseWriter, r *http.Request) {
	if s.ava == nil {
		http.NotFound(w, r)
		return
	}
	serveGz(w, r, s.ava.encoded)
}
func (s *Server) handleAVAGeometry(w http.ResponseWriter, r *http.Request) {
	if s.ava == nil {
		http.NotFound(w, r)
		return
	}
	serveGz(w, r, s.ava.geometry)
}

// Korean names used in the region menu.
var avaKorean = map[string]string{
	"Napa Valley": "나파 밸리", "Willamette Valley": "윌래밋 밸리 오리건", "Paso Robles": "파소 로블스",
	"Santa Ynez Valley": "샌타바버라 샌타이네즈 밸리", "Walla Walla Valley": "왈라왈라 밸리", "Finger Lakes": "핑거 레이크스",
}

func (s *Server) searchAVA(nq, fq string) []Result {
	out := []Result{}
	if s.ava == nil {
		return out
	}
	for _, e := range s.ava.Entries {
		score := latinScore(normalize(e.Name), nq)
		if nq == "" {
			score = 0
			alias := avaKorean[e.Name]
			if alias != "" && fq != "" && strings.Contains(koFold(alias), fq) {
				score = 100
			}
		}
		if score > 0 {
			b := e.BBox
			out = append(out, Result{ID: e.ID, Name: e.Name, Region: e.Region, Type: "ava", Score: score, BBox: &b})
		}
	}
	return out
}
