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
	Sources   []OriginSource `json:"sources"`
}
type OriginDefinition struct {
	ExpertNote  *ExpertNote `json:"expert_note,omitempty"`
	ID          string      `json:"id"`
	Country     string      `json:"country"`
	RegionID    string      `json:"region_id"`
	Name        string      `json:"name"`
	Designation string      `json:"designation"`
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
		return n == nil || (strings.TrimSpace(n.SummaryKO) != "" && strings.TrimSpace(n.SummaryEN) != "" && strings.TrimSpace(n.SummaryJA) != "" && sourcesOK(n.Sources))
	}
	designations := map[string]map[string]bool{"IT": set("DOCG", "DOC", "IGT"), "ES": set("DO"), "AU": set("GI"), "DE": set("g.U."), "AT": set("DAC", "g.U."), "PT": set("DOP", "IGP"), "CL": set("DO"), "AR": set("IG")}
	kinds := map[string]map[string]bool{"IT": set("MGA", "UGA", "Contrada", "Sottozona", "Vigna"), "ES": set("Subzona"), "AU": set("Region", "Subregion"), "DE": set("Einzellage"), "AT": set("Ried"), "PT": set("Sub-região"), "CL": set("Área")}
	boundaryOK := func(b *OriginBoundary, meaning string) bool {
		return b == nil || (b.Meaning == meaning && b.License != "" && b.URL != "" && validOriginSource(b.Source))
	}
	for _, o := range c.Origins {
		if o.ID == "" || origins[o.ID].ID != "" || o.RegionID == "" || o.Name == "" {
			return fmt.Errorf("invalid or duplicate origin %q", o.ID)
		}
		if !designations[o.Country][o.Designation] || !noteOK(o.ExpertNote) || !set("not_collected", "partial", "complete", "none_registered")[o.UnitsStatus] || o.Geography.Term == "" || o.Geography.Description == "" || o.Wine.Description == "" || !sourcesOK(o.Sources) || !boundaryOK(o.Boundary, "appellation") {
			return fmt.Errorf("invalid origin classification or provenance %q", o.ID)
		}
		origins[o.ID] = o
	}
	for _, u := range c.Units {
		o, ok := origins[u.OriginID]
		if u.ID == "" || units[u.ID] || !ok || u.Name == "" || !kinds[o.Country][u.Kind] || !noteOK(u.ExpertNote) || !(u.Kind == o.Geography.Term || u.Kind == "Vigna" || (o.Country == "AU" && o.Geography.Term == "Region / Subregion")) || !sourcesOK(u.Sources) || !boundaryOK(u.Boundary, "geographical_unit") {
			return fmt.Errorf("invalid geographical unit %q", u.ID)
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

// Only mapped origins and units can frame the map from a search result.
func (s *Server) searchOrigins(nq string) []Result {
	if s.origins == nil || nq == "" {
		return nil
	}
	var results []Result
	add := func(kind, id, name, category, region string, boundary *OriginBoundary) {
		if boundary == nil || boundary.BBox == nil {
			return
		}
		if score := latinScore(normalize(name), nq); score > 0 {
			results = append(results, Result{Type: kind, ID: id, Name: name, Category: category, Region: region, Score: score, BBox: boundary.BBox})
		}
	}
	regions := make(map[string]string, len(s.origins.Origins))
	for _, o := range s.origins.Origins {
		regions[o.ID] = o.RegionID
		add("origin", o.ID, o.Name, o.Designation, o.RegionID, o.Boundary)
	}
	for _, u := range s.origins.Units {
		add("origin-unit", u.ID, u.Name, u.Kind, regions[u.OriginID], u.Boundary)
	}
	return results
}
