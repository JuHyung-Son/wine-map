package server

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The joins on the real content: producer <-> wine <-> place.
func TestWinesJoin(t *testing.T) {
	s := openContent(t)
	h := s.Handler()

	// a blend: the wine lists its vineyards; each vineyard lists the wine
	var wr WineResponse
	json.Unmarshal(body(t, get(t, h, "/api/wine/romanee-conti-corton", true)), &wr)
	if wr.Wine == nil || wr.Wine.Appellation == nil || wr.Wine.Appellation.ID != "corton" || len(wr.Wine.Vineyards) != 3 {
		t.Fatalf("drc corton: %+v", wr.Wine)
	}
	if wr.Producer.ID != "domaine-de-la-romanee-conti" || len(wr.Siblings) == 0 || len(wr.SamePlace) != 4 {
		t.Errorf("drc corton: producer %+v, %d siblings, %d places", wr.Producer, len(wr.Siblings), len(wr.SamePlace))
	}
	var pw PlaceWines
	json.Unmarshal(body(t, get(t, h, "/api/wines?place=climat:corton-les-bressandes", true)), &pw)
	if pw.Place.Name == "" || !hasWine(pw.Wines, "romanee-conti-corton", "vineyard") {
		t.Errorf("bressandes: %+v", pw)
	}
	// a village wine named after its lieu-dit
	json.Unmarshal(body(t, get(t, h, "/api/wines?place=lieudit:ld-21412-en-luraule", true)), &pw)
	if !hasWine(pw.Wines, "joseph-drouhin-meursault-en-luraule", "vineyard") {
		t.Errorf("en luraule: %+v", pw.Wines)
	}
	// the other producers of a place
	json.Unmarshal(body(t, get(t, h, "/api/wine/georges-roumier-bonnes-mares-grand-cru", true)), &wr)
	if len(wr.SamePlace) != 1 || len(wr.SamePlace[0].Wines) == 0 {
		t.Errorf("bonnes-mares neighbours: %+v", wr.SamePlace)
	}
	for _, o := range wr.SamePlace[0].Wines {
		if o.Producer == "domaine-georges-roumier" {
			t.Errorf("own wine listed as a neighbour: %+v", o)
		}
	}
	for _, p := range []string{"/api/wine/nope", "/api/wines?place=climat:nope", "/api/wines?place=nope", "/api/wines"} {
		if r := get(t, h, p, false); r.Code != 404 {
			t.Errorf("%s: %d", p, r.Code)
		}
	}

	// search: a wine by producer + name, a distinctive wine name alone; a
	// bare place name stays the place
	for q, want := range map[string]string{
		"roumier amoureuses":  "georges-roumier-chambolle-musigny-1er-cru-les-amoureuses",
		"cuvee de l abeille":  "ponsot-gevrey-chambertin-cuvee-de-l-abeille",
		"rousseau chambertin": "armand-rousseau-chambertin-grand-cru",
	} {
		if res := s.Search(q, 5); len(res) == 0 || res[0].ID != want || res[0].Type != "wine" {
			t.Errorf("search %q: %+v", q, res)
		}
	}
	if res := s.Search("les amoureuses", 5); len(res) == 0 || res[0].Type != "" {
		t.Errorf("search les amoureuses: %+v", res)
	}
	if res := s.Search("roumier", 12); res[0].Type != "producer" || len(res) > 1 && res[1].Type == "wine" {
		t.Errorf("search roumier lists its wines: %+v", res)
	}

	// a climat name several villages share: the producer's wine decides
	if r := s.ParseLabel("Roumier Amoureuses"); r.Wine == nil || r.Wine.ID != "georges-roumier-chambolle-musigny-1er-cru-les-amoureuses" {
		t.Errorf("roumier amoureuses label: match %+v wine %+v", r.Match, r.Wine)
	}
	// a place-only query does not list wines through their producer
	for _, res := range s.Search("amoureuses", 8) {
		if res.Type == "wine" {
			t.Errorf("search amoureuses lists a wine: %+v", res)
		}
	}

	// a label naming a lieu-dit finds the producer's wine from it
	r := s.ParseLabel("Joseph Drouhin Meursault En Luraule 2020")
	if r.Wine == nil || r.Wine.ID != "joseph-drouhin-meursault-en-luraule" {
		t.Errorf("drouhin luraule label: %+v", r.Wine)
	}
}

func hasWine(ws []WineRef, id, via string) bool {
	for _, w := range ws {
		if w.ID == id && w.Via == via {
			return true
		}
	}
	return false
}

// writeContent puts a producers.json fixture in a temp dir.
func writeContent(t *testing.T, producers string) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "producers.json"), []byte(producers), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

// Test-only Bordeaux fixture (not real content): a château producer with
// its grand vin and second wine.
const bxFixture = `[{"id": "test-lafite", "region": "bordeaux", "kind": "chateau", "name": "Château Lafite Rothschild",
  "village": "Pauillac", "estate": "chateau:ch-chateau-lafite-rothschild", "site": "https://example.test", "sources": ["https://example.test"],
  "lonlat": null, "wines": [
  {"id": "test-lafite-gv", "name": "Château Lafite Rothschild", "role": "grand_vin", "colour": "rouge", "grapes": ["cabernet sauvignon", "merlot"], "appellation": "bx:bx-pauillac"},
  {"id": "test-lafite-carruades", "name": "Carruades de Lafite", "role": "second", "colour": "rouge", "appellation": "bx:bx-pauillac"}]}]`

func TestWinesBordeaux(t *testing.T) {
	s := openReal(t)
	if s.ext.bx == nil {
		t.Skip("no bordeaux data")
	}
	if err := s.LoadContent(writeContent(t, bxFixture)); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	var pw PlaceWines
	json.Unmarshal(body(t, get(t, h, "/api/wines?place=chateau:ch-chateau-lafite-rothschild", true)), &pw)
	if len(pw.Wines) != 2 || len(pw.Producers) != 1 || pw.Producers[0].Estate == nil {
		t.Errorf("lafite wines: %+v", pw)
	}
	json.Unmarshal(body(t, get(t, h, "/api/wines?place=bx:bx-pauillac", true)), &pw)
	if !hasWine(pw.Wines, "test-lafite-carruades", "appellation") {
		t.Errorf("pauillac wines: %+v", pw.Wines)
	}

	r := s.ParseLabel("Carruades de Lafite 2016")
	if r.Chateau == nil || r.Chateau.ID != "ch-chateau-lafite-rothschild" || r.Wine == nil || r.Wine.Role != "second" {
		t.Errorf("carruades label: chateau %+v wine %+v", r.Chateau, r.Wine)
	}
	if !strings.Contains(strings.Join(r.Notes, " "), "세컨드 와인") {
		t.Errorf("carruades notes: %v", r.Notes)
	}
	r = s.ParseLabel("Château Lafite Rothschild Pauillac 2010")
	if r.Wine == nil || r.Wine.ID != "test-lafite-gv" {
		t.Errorf("lafite label: %+v", r.Wine)
	}
	if res := s.Search("carruades", 5); len(res) == 0 || res[0].ID != "test-lafite-carruades" || res[0].BBox == nil {
		t.Errorf("search carruades: %+v", res)
	}
	// the estate is found as the château, not twice
	for _, res := range s.Search("lafite", 10) {
		if res.Type == "producer" {
			t.Errorf("estate listed as a producer: %+v", res)
		}
	}
}

func TestWinesRejectBadContent(t *testing.T) {
	s := openReal(t)
	ok := `{"id": "w", "name": "W", "colour": "rouge", "appellation": "climat:bonnes-mares"}`
	cases := map[string]string{
		"unknown place":  `{"id": "w", "name": "W", "colour": "rouge", "appellation": "climat:nope"}`,
		"unknown kind":   `{"id": "w", "name": "W", "colour": "rouge", "appellation": "napa:x"}`,
		"no kind":        `{"id": "w", "name": "W", "colour": "rouge", "vineyards": ["bonnes-mares"]}`,
		"other region":   `{"id": "w", "name": "W", "colour": "rouge", "appellation": "bx:bx-pauillac"}`,
		"bad colour":     `{"id": "w", "name": "W", "colour": "red", "appellation": "climat:bonnes-mares"}`,
		"bad role":       `{"id": "w", "name": "W", "colour": "rouge", "role": "first"}`,
		"duplicate wine": ok + "," + ok,
		"missing id":     `{"name": "W", "colour": "rouge"}`,
	}
	for name, wines := range cases {
		p := `[{"id": "p", "region": "burgundy", "kind": "domaine", "name": "P", "sources": ["https://example.test"], "wines": [` + wines + `]}]`
		if err := s.LoadContent(writeContent(t, p)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
	for name, p := range map[string]string{
		"unknown region": `[{"id": "p", "region": "unknown-region", "kind": "domaine", "name": "P", "wines": []}]`,
		"unknown kind":   `[{"id": "p", "region": "burgundy", "kind": "estate", "name": "P", "wines": []}]`,
		"no source":      `[{"id": "p", "region": "burgundy", "kind": "domaine", "name": "P", "wines": [{"id": "w", "name": "W", "colour": "rouge"}]}]`,
		"estate region":  `[{"id": "p", "region": "burgundy", "kind": "domaine", "name": "P", "estate": "chateau:ch-chateau-lafite-rothschild", "wines": []}]`,
	} {
		if err := s.LoadContent(writeContent(t, p)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

func TestWineClassificationRequiresSource(t *testing.T) {
	_, err := (&Server{}).buildWines([]Producer{{
		ID: "p", Name: "Producer", Region: "bordeaux", Kind: "chateau",
		Sources: []string{"https://example.test"},
		Wines: []Wine{{
			ID: "w", Name: "Wine", Colour: "rouge", Appellation: "bx:bx-medoc",
			Classification: &WineClassification{Label: "Cru Bourgeois", Vintages: "2023–2027"},
		}},
	}})
	if err == nil || !strings.Contains(err.Error(), "classification requires") {
		t.Fatalf("expected rejection of unsourced classification, got %v", err)
	}
}

func TestWineSourceProvenance(t *testing.T) {
	s := openReal(t)
	fixture := `[{"id":"p","name":"P","region":"burgundy","kind":"domaine","sources":["https://example.test"],"source_type":"secondary","wines":[{"id":"w","name":"Bonnes-Mares","colour":"rouge","appellation":"climat:bonnes-mares"},{"id":"official","name":"Official","colour":"rouge","source_type":"official"}]}]`
	if err := s.LoadContent(writeContent(t, fixture)); err != nil {
		t.Fatal(err)
	}
	var p ProducerView
	json.Unmarshal(body(t, get(t, s.Handler(), "/api/producer/p", true)), &p)
	if len(p.Wines) != 2 || p.Wines[0].SourceType != "secondary" || p.Wines[1].SourceType != "official" {
		t.Fatalf("provenance not inherited or overridden: %+v", p)
	}
	var pw PlaceWines
	json.Unmarshal(body(t, get(t, s.Handler(), "/api/wines?place=climat:bonnes-mares", true)), &pw)
	if len(pw.Wines) != 1 || pw.Wines[0].SourceType != "secondary" {
		t.Fatalf("place provenance: %+v", pw)
	}
	if err := s.LoadContent(writeContent(t, strings.Replace(fixture, `"secondary"`, `"unverified"`, 1))); err == nil {
		t.Fatal("invalid source type accepted")
	}
}

func TestMichelinRosterCoverage(t *testing.T) {
	s := openContent(t)
	raw, err := os.ReadFile("../../docs/michelin-coverage-2026-10-18.json")
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Producers []struct {
			ID          string `json:"producer_id"`
			Region      string `json:"region"`
			Wines       int    `json:"wine_count"`
			LinkedWines int    `json:"linked_wine_count"`
		} `json:"producers"`
	}
	if err := json.Unmarshal(raw, &manifest); err != nil {
		t.Fatal(err)
	}
	counts := map[string]int{}
	seen := map[string]bool{}
	for _, row := range manifest.Producers {
		if seen[row.ID] {
			t.Errorf("duplicate selected producer %s", row.ID)
		}
		seen[row.ID] = true
		counts[row.Region]++
		if row.Wines == 0 {
			t.Errorf("selected producer has no collected wines: %s", row.ID)
		}
		var p ProducerView
		json.Unmarshal(body(t, get(t, s.Handler(), "/api/producer/"+row.ID, true)), &p)
		if p.ID != row.ID || len(p.Wines) != row.Wines {
			t.Errorf("roster %s: got %s, wines %d want %d", row.ID, p.ID, len(p.Wines), row.Wines)
		}
		linked := 0
		for _, w := range p.Wines {
			if w.Appellation != nil || len(w.Vineyards) > 0 {
				linked++
			}
		}
		if linked != row.LinkedWines {
			t.Errorf("roster %s: linked wines %d want %d", row.ID, linked, row.LinkedWines)
		}
	}
	if counts["burgundy"] != 94 || counts["bordeaux"] != 83 {
		t.Fatalf("roster counts: %v", counts)
	}
}

func TestMichelinFollowupAppellations(t *testing.T) {
	s := openContent(t)
	for id, want := range map[string]string{
		"meo-camuzet-clos-saint-philibert":                    "bourgogne-hautes-cotes-de-nuits",
		"chateau-cos-d-estournel-cos-d-estournel-blanc":       "bx-bordeaux",
		"chateau-lynch-bages-blanc-de-lynch-bages":            "bx-bordeaux",
		"chateau-duhart-milon-le-blanc-de-duhart-milon":       "bx-bordeaux",
		"chateau-mangot-l-autre-mangot":                       "bx-saint-emilion",
		"domaine-charles-audoin-coteaux-bourguignon-rouge":    "coteaux-bourguignons",
		"domaine-benoit-chevallier-coteaux-bourguignon-rouge": "coteaux-bourguignons",
	} {
		var wr WineResponse
		if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/wine/"+id, true)), &wr); err != nil {
			t.Fatal(err)
		}
		if wr.Wine == nil || wr.Wine.Appellation == nil || wr.Wine.Appellation.ID != want {
			t.Errorf("%s: expected appellation %s, got %+v", id, want, wr.Wine)
		}
	}
}

func TestUnknownWineColour(t *testing.T) {
	if !wineColours["unknown"] || wineColours["guessed-red"] {
		t.Fatal("unverified brands need explicit unknown colour, not an inferred red")
	}
}
