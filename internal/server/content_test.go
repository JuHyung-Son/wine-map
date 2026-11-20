package server

import (
	"encoding/json"
	"strings"
	"testing"
)

const contentDir = "../../content"

func openContent(t *testing.T) *Server {
	t.Helper()
	s := openReal(t)
	if err := s.LoadContent(contentDir); err != nil {
		t.Fatal(err)
	}
	if len(s.content.producers) == 0 {
		t.Skip("no content/producers.json")
	}
	return s
}

func TestContentAPI(t *testing.T) {
	s := openContent(t)
	h := s.Handler()
	var list []ProducerBrief
	json.Unmarshal(body(t, get(t, h, "/api/producers", true)), &list)
	if len(list) != len(s.content.producers) {
		t.Fatalf("producers: %d", len(list))
	}
	var p ProducerView
	json.Unmarshal(body(t, get(t, h, "/api/producer/domaine-georges-roumier", true)), &p)
	if len(p.Wines) == 0 {
		t.Fatalf("roumier: %+v", p)
	}
	if r := get(t, h, "/api/producer/nope", false); r.Code != 404 {
		t.Errorf("unknown producer: %d", r.Code)
	}
	// the climat panel carries owners and the wines from it
	var c ClimatResponse
	json.Unmarshal(body(t, get(t, h, "/api/climat/romanee-conti", true)), &c)
	if c.Owners == nil || c.Owners.Monopole == nil || !*c.Owners.Monopole {
		t.Errorf("romanée-conti owners: %+v", c.Owners)
	}
	found := false
	for _, r := range c.Wines {
		found = found || r.Producer == "domaine-de-la-romanee-conti"
	}
	if !found {
		t.Errorf("romanée-conti wines: %+v", c.Wines)
	}
	json.Unmarshal(body(t, get(t, h, "/api/climat/clos-de-vougeot", true)), &c)
	if c.Owners == nil || c.Owners.Monopole == nil || *c.Owners.Monopole || len(c.Wines) < 2 {
		t.Errorf("clos de vougeot: owners %+v, %d cuvées", c.Owners, len(c.Wines))
	}
}

func TestContentLabelAndSearch(t *testing.T) {
	s := openContent(t)
	cases := []struct {
		label, producer, climat string
		wine                    bool
	}{
		{"Domaine Georges Roumier Chambolle-Musigny 1er Cru Les Amoureuses 2019", "domaine-georges-roumier", "chambolle-musigny-premier-cru-les-amoureuses", true},
		{"Roumier Bonnes-Mares Grand Cru", "domaine-georges-roumier", "bonnes-mares", true},
		{"Armand Rousseau Chambertin", "domaine-armand-rousseau", "chambertin", true},
		{"Domaine Leflaive Puligny-Montrachet 1er Cru Les Pucelles", "domaine-leflaive", "puligny-montrachet-premier-cru-les-pucelles", true},
		{"Domaine Leflaive Corton", "domaine-leflaive", "corton", false},
		{"Domaine Ponsot", "domaine-ponsot", "", false},
	}
	for _, c := range cases {
		r := s.ParseLabel(c.label)
		if r.Producer == nil || r.Producer.ID != c.producer {
			t.Errorf("%q: producer %+v", c.label, r.Producer)
			continue
		}
		got := ""
		if r.Match != nil {
			got = r.Match.ID
		}
		if got != c.climat {
			t.Errorf("%q: climat %q, want %q", c.label, got, c.climat)
		}
		if (r.Wine != nil) != c.wine {
			t.Errorf("%q: wine %+v", c.label, r.Wine)
		}
		for _, p := range r.Parts {
			if p.Role == "unknown" {
				t.Errorf("%q: unknown part %q", c.label, p.Text)
			}
		}
	}
	// a vineyard named like the domaine stays a vineyard
	if r := s.ParseLabel("Romanée-Conti Grand Cru 2015"); r.Producer != nil || r.Match == nil || r.Match.ID != "romanee-conti" {
		t.Errorf("romanée-conti label: producer %+v match %+v", r.Producer, r.Match)
	}
	if res := s.Search("roumier", 5); len(res) == 0 || res[0].Type != "producer" {
		t.Errorf("search roumier: %+v", res)
	}
}

// The Chablis premier cru climats added from the cahier des charges.
func TestChablisPremierCru(t *testing.T) {
	s := openReal(t)
	for _, id := range []string{"chablis-premier-cru-montee-de-tonnerre", "chablis-premier-cru-vaillons", "chablis-premier-cru-montmains", "chablis-premier-cru-butteaux"} {
		e, ok := s.byID[id]
		if !ok {
			t.Errorf("%s missing", id)
			continue
		}
		if !e.Approx || e.AreaHa < 20 || e.Parent != "chablis-premier-cru" {
			t.Errorf("%s: approx %v, %.1f ha, parent %s", id, e.Approx, e.AreaHa, e.Parent)
		}
	}
	// An attached climat retains its own identity, not the umbrella name.
	r := s.ParseLabel("Chablis 1er Cru Butteaux")
	if r.Match == nil || r.Match.ID != "chablis-premier-cru-butteaux" {
		t.Errorf("butteaux: %+v", r.Match)
	}
	var results struct {
		Results []Result `json:"results"`
	}
	if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/search?q=Butteaux", true)), &results); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, result := range results.Results {
		found = found || result.ID == "chablis-premier-cru-butteaux" && result.Type == ""
	}
	if !found {
		t.Errorf("butteaux missing as a distinct climat search result: %+v", results.Results)
	}
	if r := s.ParseLabel("Chablis Premier Cru Montée de Tonnerre"); r.Match == nil || !strings.HasSuffix(r.Match.ID, "montee-de-tonnerre") {
		t.Errorf("montée de tonnerre: %+v", r.Match)
	}
}
