package aoc

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
)

const FranceBoundarySource = "https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao"

//go:embed france_catalog_north.json
var franceNorth []byte

//go:embed france_catalog_south.json
var franceSouth []byte

type FranceText struct {
	Ko string `json:"ko"`
	En string `json:"en"`
	Ja string `json:"ja"`
	Fr string `json:"fr"`
	It string `json:"it"`
	Es string `json:"es"`
}

func (t FranceText) complete() bool {
	return t.Ko != "" && t.En != "" && t.Ja != "" && t.Fr != "" && t.It != "" && t.Es != ""
}

type FranceRegion struct {
	ID        string        `json:"id"`
	Name      FranceText    `json:"name"`
	SourceURL string        `json:"source_url"`
	Entries   []FranceEntry `json:"entries"`
}

type FranceEntry struct {
	ID        string      `json:"id"`
	Name      string      `json:"name"`
	Kind      string      `json:"kind"`
	INAOIDs   []string    `json:"inao_ids"`
	INAODenom string      `json:"inao_denom,omitempty"`
	SourceURL string      `json:"source_url"`
	Note      *FranceText `json:"note,omitempty"`
}

var franceSlug = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
var inaoID = regexp.MustCompile(`^[1-9][0-9]*$`)

func FranceCatalog() ([]FranceRegion, error) {
	var all []FranceRegion
	for _, file := range [][]byte{franceNorth, franceSouth} {
		var regions []FranceRegion
		if err := json.Unmarshal(file, &regions); err != nil {
			return nil, err
		}
		all = append(all, regions...)
	}
	return all, validateFranceCatalog(all)
}

func validateFranceCatalog(regions []FranceRegion) error {
	hasSource := func(raw string) bool {
		u, err := url.Parse(raw)
		return err == nil && u.Scheme == "https" && u.Host != ""
	}
	regionIDs, entryIDs := map[string]bool{}, map[string]bool{}
	denoms := map[string]map[string]bool{}
	for _, region := range regions {
		if !franceSlug.MatchString(region.ID) || regionIDs[region.ID] || !region.Name.complete() || !hasSource(region.SourceURL) || len(region.Entries) == 0 {
			return fmt.Errorf("invalid French region %q", region.ID)
		}
		regionIDs[region.ID] = true
		for _, entry := range region.Entries {
			if !franceSlug.MatchString(entry.ID) || entryIDs[entry.ID] || entry.Name == "" || !hasSource(entry.SourceURL) ||
				(entry.Kind != "appellation" && entry.Kind != "geographical-denomination") ||
				(entry.Note != nil && !entry.Note.complete()) || (len(entry.INAOIDs) == 0 && (entry.Note == nil || entry.INAODenom != "")) {
				return fmt.Errorf("invalid French appellation %q", entry.ID)
			}
			entryIDs[entry.ID] = true
			for _, id := range entry.INAOIDs {
				if denoms[id] == nil {
					denoms[id] = map[string]bool{}
				}
				if !inaoID.MatchString(id) || denoms[id][entry.INAODenom] || denoms[id][""] || (entry.INAODenom == "" && len(denoms[id]) != 0) {
					return fmt.Errorf("%s: invalid or overlapping INAO selector %q", entry.ID, id)
				}
				denoms[id][entry.INAODenom] = true
			}
		}
	}
	return nil
}
