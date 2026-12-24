package server

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"
)

func originFixture(t *testing.T) OriginCatalog {
	t.Helper()
	c, err := loadOriginCatalog("../../content")
	if err != nil {
		t.Fatal(err)
	}
	return *c
}
func TestOriginCatalog(t *testing.T) {
	c := originFixture(t)
	if err := validateOriginCatalog(c); err != nil {
		t.Fatal(err)
	}
	if len(c.Origins) != 8+5+8+8+24+44+41+13+19+49 || len(c.Units) != 391+10+13+605+45+83+86+85+2609+1315+101 {
		t.Fatal("unexpected collection scope")
	}
	for _, o := range c.Origins {
		if o.Country == "ES" {
			if o.RegionID != "galicia" || o.Designation != "DO" || o.Boundary == nil || o.ExpertNote == nil {
				t.Fatal("missing DO outline or note", o.ID)
			}
			continue
		}
		if o.NamesOnly != set("NZ", "ZA")[o.Country] {
			t.Fatal("only New Zealand and South Africa show names alone", o.ID)
		}
		if o.NamesOnly {
			continue
		}
		if set("AT", "PT", "CL", "AR")[o.Country] {
			if o.Boundary == nil || o.Boundary.BBox == nil || o.Country == "AT" && !o.Boundary.Approx {
				t.Fatal("missing outline", o.ID)
			}
			continue
		}
		if set("montalcino", "bolgheri", "montepulciano", "alto-adige", "soave", "valpolicella", "conegliano-valdobbiadene", "franciacorta")[o.RegionID] {
			if o.Boundary == nil || o.Boundary.BBox == nil || o.Boundary.Approx && o.Boundary.Source.URL == "" {
				t.Fatal("missing Italian outline", o.ID)
			}
			continue
		}
		if o.Country == "DE" {
			if o.Designation != "g.U." || o.Boundary == nil || o.RegionID != o.ID || o.Boundary.Approx != set("rheingau", "franken", "baden")[o.ID] {
				t.Fatal("German outline", o.ID)
			}
			continue
		}
		if (o.Boundary != nil) != set("barolo", "barbaresco", "chianti-classico", "etna", "great-southern", "barossa", "adelaide-hills", "hunter", "mclaren-vale", "margaret-river", "yarra-valley", "tasmania")[o.ID] || !set("not_collected", "partial", "complete", "none_registered")[o.UnitsStatus] {
			t.Fatal("unreviewed boundary or collection claim")
		}
	}
	subzones := map[string]int{}
	for _, u := range c.Units {
		if u.Kind != "Subzona" {
			continue
		}
		subzones[u.OriginID]++
		if u.Boundary == nil || !u.Boundary.Approx || (u.ExpertNote != nil) != (u.OriginID == "rias-baixas") {
			t.Fatal("incorrect subzone boundary or note", u.ID)
		}
	}
	if subzones["rias-baixas"] != 5 || subzones["ribeira-sacra"] != 5 || len(subzones) != 2 {
		t.Fatal("unexpected subzones", subzones)
	}
	if c.Origins[3].Boundary == nil || !c.Origins[3].Boundary.Approx {
		t.Fatal("Etna overview must remain approximate")
	}
	if c.Origins[3].Designation != "DOC" || c.Origins[3].Geography.Term != "Contrada" {
		t.Fatal("Etna classification")
	}
}

// The Rieden outside the bundled catalogue are searchable places like any other unit.
func TestLazyOriginUnits(t *testing.T) {
	c := originFixture(t)
	s := &Server{origins: &c}
	for query, want := range map[string]string{"drei viertler": "at-ried-10127-drei-viertler", "blumenstangl": "at-ried-b300010200"} {
		results := s.searchOrigins(query)
		if len(results) != 1 || results[0].ID != want || results[0].Region != "austria" || results[0].Category != "Ried" || results[0].BBox == nil {
			t.Fatalf("%s: %+v", query, results)
		}
		p, err := s.resolvePlace("origin-unit:" + want)
		if err != nil || p.Name != results[0].Name || *p.BBox != *results[0].BBox {
			t.Fatalf("%s: %+v %v", want, p, err)
		}
	}
}

func TestOriginCatalogRejectsInvalidRelationships(t *testing.T) {
	nz := func(c *OriginCatalog) *OriginDefinition {
		for i := range c.Origins {
			if c.Origins[i].ID == "nz-marlborough" {
				return &c.Origins[i]
			}
		}
		t.Fatal("no Marlborough")
		return nil
	}
	cases := map[string]func(*OriginCatalog){
		"foreign designation": func(c *OriginCatalog) { c.Origins[0].Designation = "DO" },
		"untranslated expert note": func(c *OriginCatalog) {
			c.Origins[0].ExpertNote = &ExpertNote{SummaryKO: "한국어", SummaryEN: "English", SummaryJA: "日本語", SummaryFR: "Français", SummaryIT: "Italiano", Sources: c.Origins[0].Sources}
		},
		"unsourced expert note": func(c *OriginCatalog) {
			c.Origins[0].ExpertNote = &ExpertNote{SummaryKO: "한국어", SummaryEN: "English", SummaryJA: "日本語", SummaryFR: "Français", SummaryIT: "Italiano", SummaryES: "Español"}
		},
		"duplicate origin":               func(c *OriginCatalog) { c.Origins = append(c.Origins, c.Origins[0]) },
		"cru is not a legal designation": func(c *OriginCatalog) { c.Origins[0].Designation = "Grand Cru" },
		"wine term is not geography": func(c *OriginCatalog) {
			c.Units = []GeographicalUnit{{ID: "unit", Name: "Riserva", Kind: "Riserva", OriginID: "barolo", Sources: c.Origins[0].Sources}}
		},
		"missing source":       func(c *OriginCatalog) { c.Origins[0].Sources = nil },
		"missing checked date": func(c *OriginCatalog) { c.Origins[0].Sources[0].Accessed = "" },
		"unknown origin": func(c *OriginCatalog) {
			c.Units = []GeographicalUnit{{ID: "unit", Name: "Example", Kind: "MGA", OriginID: "missing", Sources: c.Origins[0].Sources}}
		},
		"partial without units":         func(c *OriginCatalog) { c.Origins[0].UnitsStatus = "partial" },
		"complete without units":        func(c *OriginCatalog) { c.Origins[0].UnitsStatus = "complete" },
		"unregistered claim outside GI": func(c *OriginCatalog) { c.Origins[0].UnitsStatus = "none_registered" },
		"administration is not legal origin": func(c *OriginCatalog) {
			c.Origins[0].Boundary = &OriginBoundary{URL: "/data/admin.geojson", Meaning: "administrative", License: "CC-BY-4.0", Source: c.Origins[0].Sources[0]}
		},
		"restricted boundary":     func(c *OriginCatalog) { nz(c).Boundary = c.Origins[0].Boundary },
		"place beside a boundary": func(c *OriginCatalog) { c.Origins[0].Place = nz(c).Place },
		"unsourced place":         func(c *OriginCatalog) { nz(c).Place = &OriginPlace{Center: [2]float64{174, -41}} },
		"restricted ward boundary": func(c *OriginCatalog) {
			for i := range c.Origins {
				if o := &c.Origins[i]; o.ID == "za-stellenbosch" {
					o.UnitsStatus = "complete"
					c.Units = []GeographicalUnit{{ID: "ward", Name: "Bottelary", Kind: "Ward", OriginID: o.ID, Sources: o.Sources,
						Boundary: &OriginBoundary{URL: "/data/ward.geojson", Meaning: "geographical_unit", License: "none", Source: o.Sources[0]}}}
				}
			}
		},
		"unlicensed geometry": func(c *OriginCatalog) {
			c.Origins[0].Boundary = &OriginBoundary{URL: "/data/origin.geojson", Meaning: "appellation", Source: c.Origins[0].Sources[0]}
		},
	}
	for name, change := range cases {
		t.Run(name, func(t *testing.T) {
			c := originFixture(t)
			c.Units = nil
			for i := range c.Origins {
				c.Origins[i].UnitsStatus = "not_collected"
			}
			change(&c)
			if validateOriginCatalog(c) == nil {
				t.Fatal("invalid content accepted")
			}
		})
	}
	c := originFixture(t)
	c.Units = nil
	for i := range c.Origins {
		c.Origins[i].UnitsStatus = "not_collected"
	}
	c.Origins[0].UnitsStatus = "partial"
	c.Units = []GeographicalUnit{{ID: "example", Name: "Example fixture", Kind: "MGA", OriginID: "barolo", Sources: c.Origins[0].Sources}}
	if err := validateOriginCatalog(c); err != nil {
		t.Fatal(err)
	}
	c.Units = append(c.Units, c.Units[0])
	if validateOriginCatalog(c) == nil {
		t.Fatal("duplicate unit accepted")
	}
}
func TestOriginContentAPI(t *testing.T) {
	c, err := loadOriginCatalog("../../content")
	if err != nil {
		t.Fatal(err)
	}
	s := &Server{origins: c}
	r := get(t, s.Handler(), "/api/origins", false)
	if r.Code != 200 || !strings.Contains(r.Body.String(), `"designation":"DOCG"`) {
		t.Fatalf("%d %s", r.Code, r.Body.String())
	}
	missing, err := loadOriginCatalog(t.TempDir())
	if err != nil || missing != nil {
		t.Fatal("optional content should stay absent")
	}
}

// Synthetic fixtures exercise the joins independently of optional local map data.
func TestOriginWineJoins(t *testing.T) {
	c := originFixture(t)
	s := &Server{origins: &c}
	p := Producer{ID: "fixture-winery", Name: "Fixture Winery", Region: "barolo", Kind: "winery", Sources: []string{"https://example.test/winery"}, Wines: []Wine{{ID: "fixture-wine", Name: "Rabajà Riserva", Colour: "rouge", Appellation: "origin:barbaresco", GeographicalUnits: []string{"barbaresco-mga-rabaja"}, WineTerms: []string{"Riserva"}, SourceURL: "https://example.test/wine"}}}
	ws, err := s.buildWines([]Producer{p})
	if err != nil {
		t.Fatal(err)
	}
	w := ws.wineByID["fixture-wine"]
	if w.Appellation.Designation != "DOCG" || w.Appellation.Grade != "" || w.Appellation.BBox != nil || w.Appellation.Point != nil {
		t.Fatalf("legal origin mistaken for mapped rank: %+v", w.Appellation)
	}
	if len(ws.byPlace["origin:barbaresco"]) != 1 || len(ws.byPlace["origin-unit:barbaresco-mga-rabaja"]) != 1 || w.Producer != p.ID {
		t.Fatal("missing origin/wine/producer join")
	}
	for _, tc := range []struct {
		name   string
		mutate func(*Producer)
	}{
		{"foreign unit", func(p *Producer) { p.Wines[0].GeographicalUnits = []string{"barolo-mga-rocche-di-castiglione"} }},
		{"invented rank", func(p *Producer) { p.Wines[0].WineTerms = []string{"Grand Cru"} }},
		{"unsourced link", func(p *Producer) { p.Wines[0].SourceURL = "" }},
		{"unrelated country", func(p *Producer) { p.Region = "burgundy" }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			q := p
			q.Wines = append([]Wine(nil), p.Wines...)
			tc.mutate(&q)
			if _, err := s.buildWines([]Producer{q}); err == nil {
				t.Fatal("invalid relationship accepted")
			}
		})
	}
}

func TestItalianCollectedContent(t *testing.T) {
	c := originFixture(t)
	var all []Producer
	if _, err := readContent("../../content/producers.json", &all); err != nil {
		t.Fatal(err)
	}
	var ps []Producer
	for _, p := range all {
		if set("barolo", "barbaresco", "chianti-classico", "etna")[p.Region] {
			ps = append(ps, p)
		}
	}
	if len(ps) != 658 {
		t.Fatalf("Italian producers: %d", len(ps))
	}
	s := &Server{origins: &c, vineyards: &vineyardData{named: map[string]NamedVineyard{}}}
	var vineyards []NamedVineyard
	if _, err := readContent("../../content/us-vineyards.json", &vineyards); err != nil {
		t.Fatal(err)
	}
	for _, v := range vineyards {
		if set("barolo", "barbaresco", "chianti-classico", "etna")[v.Region] {
			s.vineyards.named[v.ID] = v
		}
	}
	if len(s.vineyards.named) != 46 {
		t.Fatal("named vineyard scope")
	}

	ws, err := s.buildWines(ps)
	if err != nil {
		t.Fatal(err)
	}
	s.content.wines = ws
	if len(ws.wineByID) != 1532 {
		t.Fatalf("Italian wines: %d", len(ws.wineByID))
	}
	for _, p := range ps {
		if len(p.Sources) == 0 || p.Accessed == "" {
			t.Fatalf("missing producer provenance: %s", p.ID)
		}
		if p.LonLat != nil && p.CoordEvidence == "" {
			t.Fatal("unsourced winery coordinate")
		}
	}
	for ref, want := range map[string]int{"origin:barolo": 190, "origin:barbaresco": 376, "origin:chianti-classico": 624, "origin:etna": 192, "origin:toscana": 103, "origin:terre-siciliane": 17} {
		r := get(t, s.Handler(), "/api/wines?place="+ref, false)
		var body PlaceWines
		if err := json.Unmarshal(r.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		if r.Code != 200 || len(body.Wines) != want {
			t.Fatalf("%s: status%d count%d", ref, r.Code, len(body.Wines))
		}
	}
	unknown := 0
	for _, w := range ws.wineByID {
		if w.Appellation == nil {
			unknown++
			if !strings.Contains(w.Note, "원산지 표기는") {
				t.Fatal("missing uncertainty note", w.ID)
			}
		}
		if w.SourceURL == "" || (w.Appellation != nil && (w.Appellation.Kind != "origin" || w.Appellation.Grade != "")) {
			t.Fatalf("invalid origin wine: %s", w.ID)
		}
	}
	if unknown != 21 {
		t.Fatal("unexpected unclassified wines", unknown)
	}
}

func TestOriginContextIsNotCertifiedBoundary(t *testing.T) {
	c := originFixture(t)
	for _, u := range c.Units {
		if u.ContextBoundary == nil {
			continue
		}
		if u.Boundary != nil {
			t.Fatal("municipal context replaced legal geometry")
		}
		u.ContextBoundary.Approx = false
		if validateOriginCatalog(c) == nil {
			t.Fatal("certified context accepted")
		}
		u.ContextBoundary.Approx = true
		u.ContextBoundary.Meaning = "geographical_unit"
		if validateOriginCatalog(c) == nil {
			t.Fatal("context relabeled as MGA")
		}
		return
	}
	t.Fatal("missing municipal context fixture")
}

func TestMappedOriginSearch(t *testing.T) {
	c := originFixture(t)
	s := &Server{origins: &c}
	for _, tc := range []struct{ query, kind, id string }{
		{"Rias Baixas", "origin", "rias-baixas"},
		{"Ribeiras do Mino", "origin-unit", "ribeira-sacra-ribeiras-do-mino"},
		{"val do salnes", "origin-unit", "rias-baixas-val-do-salnes"},
		{"Amandi", "origin-unit", "ribeira-sacra-amandi"},
	} {
		hits := s.Search(tc.query, 1)
		if len(hits) != 1 || hits[0].ID != tc.id || hits[0].Type != tc.kind || hits[0].Region != "galicia" || hits[0].BBox == nil {
			t.Errorf("%q: expected mapped %s %s, got %+v", tc.query, tc.kind, tc.id, hits)
		}
	}
}

// Names without a licensed boundary are still found. They frame their place, or their origin's, or nothing.
func TestNamesOnlySearch(t *testing.T) {
	c := originFixture(t)
	s := &Server{origins: &c}
	for _, tc := range []struct {
		query, kind, id, region string
		at                      *[2]float64
	}{
		{"Marlborough", "origin", "nz-marlborough", "marlborough", &[2]float64{173.95789, -41.51228}},
		{"Bannockburn", "origin", "nz-bannockburn", "central-otago", &[2]float64{169.15795, -45.08925}},
		{"Bottelary", "origin-unit", "za-stellenbosch-bottelary", "stellenbosch", &[2]float64{18.77778, -33.90781}},
		{"Devon Valley", "origin-unit", "za-stellenbosch-devon-valley", "stellenbosch", &[2]float64{18.86676, -33.93462}},
		{"Nieuwoudtville", "origin-unit", "za-western-cape-nieuwoudtville", "south-africa", nil}, // its province's point is 300 km away
		{"Cape South Coast", "origin", "za-cape-south-coast", "south-africa", nil},
	} {
		hits := s.searchOrigins(normalize(tc.query))
		i := slices.IndexFunc(hits, func(r Result) bool { return r.ID == tc.id })
		if i < 0 || hits[i].Type != tc.kind || hits[i].Region != tc.region {
			t.Errorf("%q: expected %s %s, got %+v", tc.query, tc.kind, tc.id, hits)
			continue
		}
		b := hits[i].BBox
		if (b == nil) != (tc.at == nil) || b != nil && (tc.at[0] < b[0] || tc.at[0] > b[2] || tc.at[1] < b[1] || tc.at[1] > b[3]) {
			t.Errorf("%q: frame %v", tc.query, b)
		}
	}
}
