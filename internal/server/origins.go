package server

import (
	"fmt"
	"net/url"
	"path/filepath"
	"strings"
	"time"
)

// OriginCatalog is shared with the frontend. Geometry and absent data are explicit;
// navigation extents, vineyard ownership and producer addresses do not belong here.
type OriginCatalog struct {
	Version int                `json:"version"`
	Origins []OriginDefinition `json:"origins"`
	Units   []GeographicalUnit `json:"units"`
}
type OriginSource struct {
	Name     string `json:"name"`
	URL      string `json:"url"`
	Type     string `json:"type"`
	Accessed string `json:"accessed"`
}
type OriginBoundary struct {
	Note    string       `json:"note,omitempty"`
	BBox    *[4]float64  `json:"bbox,omitempty"`
	URL     string       `json:"url"`
	Meaning string       `json:"meaning"`
	Source  OriginSource `json:"source"`
	License string       `json:"license"`
	Approx  bool         `json:"approx"`
}
type ExpertNote struct {
	SummaryKO string         `json:"summary_ko"`
	SummaryEN string         `json:"summary_en"`
	SummaryJA string         `json:"summary_ja"`
	SummaryFR string         `json:"summary_fr"`
	SummaryIT string         `json:"summary_it"`
	SummaryES string         `json:"summary_es"`
	Sources   []OriginSource `json:"sources"`
}

// OriginPlace is where a name is written when its boundary cannot be shown.
type OriginPlace struct {
	Center [2]float64   `json:"center"`
	Source OriginSource `json:"source"`
}
type OriginDefinition struct {
	// NamesOnly: no open licence covers the official boundaries, so neither the origin nor its units may carry one.
	NamesOnly   bool         `json:"names_only,omitempty"`
	Within      []string     `json:"within,omitempty"`
	Place       *OriginPlace `json:"place,omitempty"`
	ExpertNote  *ExpertNote  `json:"expert_note,omitempty"`
	ID          string       `json:"id"`
	Country     string       `json:"country"`
	RegionID    string       `json:"region_id"`
	Name        string       `json:"name"`
	Designation string       `json:"designation"`
	Geography   struct {
		Term        string `json:"term"`
		Description string `json:"description"`
	} `json:"geography"`
	Wine struct {
		Terms       []string `json:"terms"`
		Description string   `json:"description"`
	} `json:"wine"`
	UnitsStatus string          `json:"units_status"`
	Boundary    *OriginBoundary `json:"boundary"`
	Sources     []OriginSource  `json:"sources"`
}
type LegalDefinition struct {
	Text   string       `json:"text"`
	Source OriginSource `json:"source"`
}
type GeographicalUnit struct {
	Place           *OriginPlace     `json:"place,omitempty"`
	ExpertNote      *ExpertNote      `json:"expert_note,omitempty"`
	ContextBoundary *OriginBoundary  `json:"context_boundary,omitempty"`
	LegalDefinition *LegalDefinition `json:"legal_definition,omitempty"`
	Municipality    string           `json:"municipality,omitempty"`
	ID              string           `json:"id"`
	OriginID        string           `json:"origin_id"`
	Name            string           `json:"name"`
	Kind            string           `json:"kind"`
	Boundary        *OriginBoundary  `json:"boundary"`
	Sources         []OriginSource   `json:"sources"`
}

func validOriginSource(s OriginSource) bool {
	u, e := url.Parse(s.URL)
	_, dateErr := time.Parse("2006-01-02", s.Accessed)
	return e == nil && u.Scheme == "https" && u.Host != "" && s.Name != "" && dateErr == nil && (s.Type == "official" || s.Type == "secondary")
}
func validateOriginCatalog(c OriginCatalog) error {
	if c.Version != 1 {
		return fmt.Errorf("unsupported origins version %d", c.Version)
	}
	origins := map[string]OriginDefinition{}
	units := map[string]bool{}
	counts := map[string]int{}
	sourcesOK := func(s []OriginSource) bool {
		if len(s) == 0 {
			return false
		}
		for _, v := range s {
			if !validOriginSource(v) {
				return false
			}
		}
		return true
	}
	noteOK := func(n *ExpertNote) bool {
		if n == nil {
			return true
		}
		for _, summary := range []string{n.SummaryFR, n.SummaryIT, n.SummaryES, n.SummaryEN, n.SummaryJA, n.SummaryKO} {
			if strings.TrimSpace(summary) == "" {
				return false
			}
		}
		return sourcesOK(n.Sources)
	}
	designations := map[string]map[string]bool{"IT": set("DOCG", "DOC", "IGT"), "ES": set("DO"), "AU": set("GI"), "DE": set("g.U."), "AT": set("DAC", "g.U."), "PT": set("DOP", "IGP"), "CL": set("DO"), "AR": set("IG"), "NZ": set("GI"), "ZA": set("WO")}
	kinds := map[string]map[string]bool{"IT": set("MGA", "UGA", "Contrada", "Sottozona", "Vigna"), "ES": set("Subzona"), "AU": set("Region", "Subregion"), "AT": set("Ried"), "PT": set("Sub-região"), "CL": set("Área"), "ZA": set("Ward")}
	boundaryOK := func(b *OriginBoundary, meaning string) bool {
		return b == nil || (b.Meaning == meaning && b.License != "" && b.URL != "" && validOriginSource(b.Source))
	}
	placeOK := func(p *OriginPlace, namesOnly bool) bool {
		return p == nil || (namesOnly && validOriginSource(p.Source) && p.Center[0] >= -180 && p.Center[0] <= 180 && p.Center[1] >= -90 && p.Center[1] <= 90)
	}
	for _, o := range c.Origins {
		if o.ID == "" || origins[o.ID].ID != "" || o.RegionID == "" || o.Name == "" {
			return fmt.Errorf("invalid or duplicate origin %q", o.ID)
		}
		if !designations[o.Country][o.Designation] || !noteOK(o.ExpertNote) || !set("not_collected", "partial", "complete", "none_registered")[o.UnitsStatus] || o.Geography.Term == "" || o.Geography.Description == "" || o.Wine.Description == "" || !sourcesOK(o.Sources) || !boundaryOK(o.Boundary, "appellation") {
			return fmt.Errorf("invalid origin classification or provenance %q", o.ID)
		}
		if (o.NamesOnly && o.Boundary != nil) || !placeOK(o.Place, o.NamesOnly) {
			return fmt.Errorf("origin %q shows its name only", o.ID)
		}
		origins[o.ID] = o
	}
	for _, u := range c.Units {
		o, ok := origins[u.OriginID]
		if u.ID == "" || units[u.ID] || !ok || u.Name == "" || !kinds[o.Country][u.Kind] || !noteOK(u.ExpertNote) || !(u.Kind == o.Geography.Term || u.Kind == "Vigna" || u.Kind == "Ward" || (o.Country == "AU" && o.Geography.Term == "Region / Subregion")) || !sourcesOK(u.Sources) || !boundaryOK(u.Boundary, "geographical_unit") {
			return fmt.Errorf("invalid geographical unit %q", u.ID)
		}
		if (o.NamesOnly && (u.Boundary != nil || u.ContextBoundary != nil)) || !placeOK(u.Place, o.NamesOnly) {
			return fmt.Errorf("geographical unit %q shows its name only", u.ID)
		}
		if b := u.ContextBoundary; b != nil && (!boundaryOK(b, "municipal_production_context") || !b.Approx || b.Note == "") {
			return fmt.Errorf("invalid geographical context %q", u.ID)
		}
		if d := u.LegalDefinition; d != nil && (d.Text == "" || !validOriginSource(d.Source) || d.Source.Type != "official") {
			return fmt.Errorf("invalid legal definition %q", u.ID)
		}
		units[u.ID] = true
		counts[u.OriginID]++
	}
	for _, o := range c.Origins {
		empty := o.UnitsStatus == "not_collected" || o.UnitsStatus == "none_registered"
		if empty != (counts[o.ID] == 0) || (o.UnitsStatus == "none_registered" && (o.Designation != "GI" || o.Boundary == nil)) {
			return fmt.Errorf("origin %q collection status disagrees with units", o.ID)
		}
	}
	return nil
}

// lazyUnits is one content/origin-units file: units the web app loads on first
// use instead of bundling them with origins.json. What they share is written once.
type lazyUnits struct {
	Kind     string         `json:"kind"`
	Boundary OriginBoundary `json:"boundary"`
	Units    []struct {
		ID           string     `json:"id"`
		OriginID     string     `json:"origin_id"`
		Name         string     `json:"name"`
		Municipality string     `json:"municipality"`
		BBox         [4]float64 `json:"bbox"`
	} `json:"units"`
}

func (l lazyUnits) expand() []GeographicalUnit {
	units := make([]GeographicalUnit, 0, len(l.Units))
	for _, u := range l.Units {
		b := l.Boundary
		b.BBox = &u.BBox
		units = append(units, GeographicalUnit{ID: u.ID, OriginID: u.OriginID, Name: u.Name, Kind: l.Kind,
			Municipality: u.Municipality, Boundary: &b, Sources: []OriginSource{b.Source}})
	}
	return units
}

func loadOriginCatalog(dir string) (*OriginCatalog, error) {
	var c OriginCatalog
	ok, err := readContent(filepath.Join(dir, "origins.json"), &c)
	if err != nil || !ok {
		return nil, err
	}
	files, err := filepath.Glob(filepath.Join(dir, "origin-units", "*.json"))
	if err != nil {
		return nil, err
	}
	for _, f := range files {
		var l lazyUnits
		if _, err := readContent(f, &l); err != nil {
			return nil, err
		}
		c.Units = append(c.Units, l.expand()...)
	}
	if err := validateOriginCatalog(c); err != nil {
		return nil, fmt.Errorf("origins.json: %w", err)
	}
	return &c, nil
}

// frame is a view around a written name, about 10 km each way. It is not an extent.
func (p *OriginPlace) frame() *[4]float64 {
	if p == nil {
		return nil
	}
	return &[4]float64{p.Center[0] - 0.1, p.Center[1] - 0.1, p.Center[0] + 0.1, p.Center[1] + 0.1}
}

// Only mapped origins and units can frame the map from a search result. Where only
// names may be shown, the result frames the name, or opens without moving the map.
func (s *Server) searchOrigins(nq string) []Result {
	if s.origins == nil || nq == "" {
		return nil
	}
	var results []Result
	add := func(kind, id, name, category, region string, bbox *[4]float64) {
		if score := latinScore(normalize(name), nq); score > 0 {
			results = append(results, Result{Type: kind, ID: id, Name: name, Category: category, Region: region, Score: score, BBox: bbox})
		}
	}
	origins := make(map[string]OriginDefinition, len(s.origins.Origins))
	for _, o := range s.origins.Origins {
		origins[o.ID] = o
		if o.NamesOnly {
			add("origin", o.ID, o.Name, o.Designation, o.RegionID, o.Place.frame())
		} else if o.Boundary != nil && o.Boundary.BBox != nil {
			add("origin", o.ID, o.Name, o.Designation, o.RegionID, o.Boundary.BBox)
		}
	}
	for _, u := range s.origins.Units {
		if o := origins[u.OriginID]; o.NamesOnly {
			// A ward without a place of its own shows its district's. A province or region says too little.
			place := u.Place
			if place == nil && o.Geography.Term == "District" {
				place = o.Place
			}
			add("origin-unit", u.ID, u.Name, u.Kind, o.RegionID, place.frame())
		} else if u.Boundary != nil && u.Boundary.BBox != nil {
			add("origin-unit", u.ID, u.Name, u.Kind, o.RegionID, u.Boundary.BBox)
		}
	}
	return results
}
