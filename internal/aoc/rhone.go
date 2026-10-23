package aoc

import (
	"embed"
	"encoding/json"
	"fmt"
	"github.com/paulmach/orb/geojson"
	"sort"
)

//go:embed rhone_catalog.json
var rhoneCatalog embed.FS

// RhoneEntry keeps official classification separate from Burgundy grades.
// Nil geometry means the public INAO export has no parcel boundary.
type RhoneEntry struct {
	ID        string        `json:"id"`
	Name      string        `json:"name"`
	Ko        string        `json:"ko"`
	Official  string        `json:"official"`
	Category  string        `json:"category"`
	SourceURL string        `json:"source_url"`
	Accessed  string        `json:"accessed"`
	DenomID   string        `json:"denom_id"`
	Parent    string        `json:"parent,omitempty"`
	Communes  []string      `json:"communes"`
	BBox      *[4]float64   `json:"bbox,omitempty"`
	Center    *[2]float64   `json:"center,omitempty"`
	Terrain   *TerrainStats `json:"terrain,omitempty"`
	Vineyard  float64       `json:"vineyard,omitempty"`
	AreaHa    *float64      `json:"area_ha,omitempty"`
}

type RhoneIndex struct {
	Outlines  *geojson.FeatureCollection `json:"outlines,omitempty"`
	Source    string                     `json:"source"`
	Built     string                     `json:"built"`
	Entries   []RhoneEntry               `json:"entries"`
	LieuxDits []RhoneEntry               `json:"lieuxdits,omitempty"`
}

func RhoneCatalog() []RhoneEntry {
	raw, _ := rhoneCatalog.ReadFile("rhone_catalog.json")
	var entries []RhoneEntry
	if err := json.Unmarshal(raw, &entries); err != nil {
		panic(err)
	}
	return entries
}

// Match by INAO denomination id, not by department: adjacent regions overlap.
func GroupRhone(attrs []map[string]string) ([]RhoneEntry, []int, error) {
	entries := RhoneCatalog()
	byID := map[string]int{}
	for i, e := range entries {
		if e.DenomID != "" {
			byID[e.DenomID] = i
		}
	}
	records := make([]int, len(attrs))
	for i, a := range attrs {
		k, ok := byID[a["id_denom"]]
		records[i] = -1
		if !ok || a["type_prod"] != "Vins" {
			continue
		}
		if a["denom"] != entries[k].Official {
			return nil, nil, fmt.Errorf("rhône denomination %s changed: %q", a["id_denom"], a["denom"])
		}
		records[i] = k
		if c := a["nomcom"]; c != "" && !contains(entries[k].Communes, c) {
			entries[k].Communes = append(entries[k].Communes, c)
		}
	}
	for i := range entries {
		sort.Strings(entries[i].Communes)
	}
	return entries, records, nil
}

type TerrainStats struct {
	AreaHa      float64 `json:"area_ha"`
	ElevMin     float64 `json:"elev_min"`
	ElevMean    float64 `json:"elev_mean"`
	ElevMax     float64 `json:"elev_max"`
	SlopeMean   float64 `json:"slope_mean"`
	SlopeP90    float64 `json:"slope_p90"`
	Aspect      float64 `json:"aspect"` // downslope azimuth, -1 if flat
	AspectLabel string  `json:"aspect_label"`
	Samples     int     `json:"samples"`
}
