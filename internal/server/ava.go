package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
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
	Broad     bool          `json:"broad"`
	Regions   []string      `json:"regions,omitempty"`
	Terrain   *AVAElevation `json:"terrain,omitempty"`
	ID        string        `json:"id"`
	Name      string        `json:"name"`
	Region    string        `json:"region"`
	CFR       string        `json:"cfr"`
	SourceURL string        `json:"source_url"`
	Within    []string      `json:"within"`
	Overlaps  []string      `json:"overlaps"`
	AreaHa    float64       `json:"area_ha"`
	BBox      [4]float64    `json:"bbox"`
}

type avaData struct {
	VineyardRegions []string                    `json:"vineyard_regions,omitempty"`
	TerrainRegions  map[string]AVATerrainRegion `json:"terrain_regions,omitempty"`
	TerrainSources  json.RawMessage             `json:"terrain_sources,omitempty"`
	terrainDir      string
	Entries         []AVA  `json:"entries"`
	Accessed        string `json:"accessed"`
	geometry        []byte
	encoded         []byte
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

func (s *Server) loadAVA(dir string) error {
	var source struct {
		Features   []*geojson.Feature `json:"features"`
		Provenance struct {
			Accessed string `json:"accessed"`
			CRS      string `json:"output_crs"`
		} `json:"provenance"`
	}
	ok, _, err := readOptionalJSON(filepath.Join(dir, "ava.geojson"), &source)
	if err != nil || !ok {
		return err
	}
	if source.Provenance.CRS != "EPSG:4326" || source.Provenance.Accessed == "" {
		return fmt.Errorf("AVA requires EPSG:4326 and provenance")
	}
	d := &avaData{Accessed: source.Provenance.Accessed, Entries: []AVA{}}
	if s.vineyards != nil {
		for _, region := range []string{"napa", "willamette", "sonoma"} {
			if s.vineyards.regions[region] != nil {
				d.VineyardRegions = append(d.VineyardRegions, region)
			}
		}
	}
	fc := geojson.NewFeatureCollection()
	seen := map[string]bool{}
	for _, f := range source.Features {
		if f == nil || f.Geometry == nil {
			return fmt.Errorf("AVA missing geometry")
		}
		switch f.Geometry.(type) {
		case orb.Polygon, orb.MultiPolygon:
		default:
			return fmt.Errorf("AVA requires polygon")
		}
		str := func(key string) string { v, _ := f.Properties[key].(string); return v }
		e := AVA{ID: str("id"), Name: str("name"), Region: str("region"), CFR: str("cfr"), SourceURL: str("source_url"), Within: avaRelations(str("Within")), Overlaps: avaRelations(str("Partially_Overlaps")), AreaHa: geo.Area(f.Geometry) / 10000}
		if rs, ok := f.Properties["regions"].([]interface{}); ok {
			for _, r := range rs {
				if v, ok := r.(string); ok {
					e.Regions = append(e.Regions, v)
				}
			}
		}
		b := f.Geometry.Bound()
		e.BBox = [4]float64{b.Min[0], b.Min[1], b.Max[0], b.Max[1]}
		if e.ID == "" || seen[e.ID] || e.Name == "" || e.SourceURL == "" || str("Status") != "Established" || (e.Region != "napa" && e.Region != "willamette" && e.Region != "sonoma") || e.AreaHa <= 0 || b.Min[0] < -125 || b.Max[0] > -121 || b.Min[1] < 37 || b.Max[1] > 47 {
			return fmt.Errorf("invalid AVA %q", e.ID)
		}
		seen[e.ID] = true
		d.Entries = append(d.Entries, e)
		// Smaller nested AVAs win map hits. No quality or grade implied.
		feature := geojson.NewFeature(f.Geometry)
		feature.ID = e.ID
		feature.Properties = geojson.Properties{"id": e.ID, "name": e.Name, "region": e.Region, "regions": append([]string{e.Region}, e.Regions...), "s": 1 / e.AreaHa}
		fc.Append(feature)
	}
	if len(d.Entries) == 0 {
		return fmt.Errorf("empty AVA dataset")
	}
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
		fc.Features[i].Properties["broad"] = d.Entries[i].Broad
	}
	var elevation struct {
		Entries map[string]AVAElevation     `json:"entries"`
		Regions map[string]AVATerrainRegion `json:"regions"`
		Sources json.RawMessage             `json:"sources"`
	}
	hasTerrain, _, err := readOptionalJSON(filepath.Join(dir, "ava-elevation.json"), &elevation)
	if err != nil {
		return err
	}
	if hasTerrain {
		d.terrainDir = filepath.Join(dir, "ava-terrain")
		for i := range d.Entries {
			e := &d.Entries[i]
			t, ok := elevation.Entries[e.ID]
			r, hasRegion := elevation.Regions[e.Region]
			if !hasRegion && !ok {
				continue
			}
			if !ok || t.Samples <= 0 || t.Min > t.Mean || t.Mean > t.Max || r.Tiles <= 0 {
				return fmt.Errorf("invalid AVA elevation %s", e.ID)
			}
			if info, err := os.Stat(filepath.Join(d.terrainDir, e.Region)); err != nil || !info.IsDir() {
				return fmt.Errorf("missing AVA terrain %s", e.Region)
			}
			e.Terrain = &t
		}
		d.TerrainRegions = elevation.Regions
		d.TerrainSources = elevation.Sources
	}
	raw, err := json.Marshal(fc)
	if err != nil {
		return err
	}
	d.geometry = gz(raw)
	raw, err = json.Marshal(d)
	if err != nil {
		return err
	}
	d.encoded = gz(raw)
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
func (s *Server) searchAVA(nq, fq string) []Result {
	out := []Result{}
	if s.ava == nil {
		return out
	}
	for _, e := range s.ava.Entries {
		score := latinScore(normalize(e.Name), nq)
		if nq == "" {
			score = 0
			alias := ""
			if e.Name == "Napa Valley" {
				alias = "나파 밸리"
			}
			if e.Name == "Willamette Valley" {
				alias = "윌래밋 밸리 오리건"
			}
			if fq != "" && strings.Contains(koFold(alias), fq) {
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

func (s *Server) handleAVATerrain(w http.ResponseWriter, r *http.Request) {
	region := r.PathValue("region")
	if s.ava == nil || s.ava.TerrainRegions[region].Tiles == 0 {
		http.NotFound(w, r)
		return
	}
	z, e1 := strconv.Atoi(r.PathValue("z"))
	x, e2 := strconv.Atoi(r.PathValue("x"))
	y, e3 := strconv.Atoi(strings.TrimSuffix(r.PathValue("y"), ".png"))
	if e1 != nil || e2 != nil || e3 != nil || z < 5 || z > 13 || x < 0 || y < 0 || x >= 1<<z || y >= 1<<z {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	http.ServeFile(w, r, filepath.Join(s.ava.terrainDir, region, strconv.Itoa(z), strconv.Itoa(x), strconv.Itoa(y)+".png"))
}
