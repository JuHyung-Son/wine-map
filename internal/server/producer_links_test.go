package server

import (
	"encoding/json"
	"strings"
	"testing"
)

// A directory producer without wines still leads somewhere: its village
// AOC, producers with wines in the same commune, and the village card.
func TestProducerWithoutWinesLinksOnward(t *testing.T) {
	s := openContent(t)
	h := s.Handler()

	var p ProducerView
	json.Unmarshal(body(t, get(t, h, "/api/producer/domaine-ampeau-robert-et-fils", true)), &p)
	if p.Village != "MEURSAULT" || len(p.Wines) != 0 {
		t.Fatalf("fixture changed: %q, %d wines", p.Village, len(p.Wines))
	}
	if len(p.VillagePlaces) != 1 || p.VillagePlaces[0].Ref != "climat:meursault" || p.VillageByCommune {
		t.Errorf("village: %+v by commune %v", p.VillagePlaces, p.VillageByCommune)
	}
	if len(p.Peers) == 0 || len(p.Peers) > maxPeers {
		t.Fatalf("peers: %+v", p.Peers)
	}
	for _, o := range p.Peers {
		if o.ID == p.ID || o.Wines == 0 || !sameVillage(o.Village, "Meursault") {
			t.Errorf("peer %+v", o)
		}
	}

	// a cellar commune that is not itself a village AOC
	json.Unmarshal(body(t, get(t, h, "/api/producer/domaine-bayon-pichon", true)), &p)
	if !p.VillageByCommune || len(p.VillagePlaces) == 0 || p.VillagePlaces[0].ID != "pouilly-fuisse" {
		t.Errorf("fuissé: %+v by commune %v", p.VillagePlaces, p.VillageByCommune)
	}

	// the village card lists producers whatever the case of their commune
	var v VillageCard
	json.Unmarshal(body(t, get(t, h, "/api/village/meursault", true)), &v)
	found := false
	for _, d := range v.Domaines {
		found = found || d.ID == "domaine-ampeau-robert-et-fils"
	}
	if !found {
		t.Errorf("meursault card misses MEURSAULT producers (%d domaines)", len(v.Domaines))
	}
}

func TestProducedAppellations(t *testing.T) {
	s := openReal(t)
	producer := func(produced string) string {
		return `[{"id": "p", "region": "burgundy", "kind": "domaine", "name": "P", "village": "Vougeot", "sources": ["https://example.test"], "wines": [], "produced": ` + produced + `}]`
	}
	ok := `{"source_url": "https://www.vins-bourgogne.fr/x", "accessed": "2026-11-30", "items": [
		{"label": "CLOS DE VOUGEOT", "colour": "rouge", "place": "climat:clos-de-vougeot"},
		{"label": "BOURGOGNE GRAND ORDINAIRE", "colour": "blanc"}]}`
	if err := s.LoadContent(writeContent(t, producer(ok))); err != nil {
		t.Fatal(err)
	}
	v := s.content.views["p"]
	if v.Produced == nil || len(v.Produced.Items) != 2 || v.Produced.Items[0].Place == nil || v.Produced.Items[0].Place.Name != "Clos de Vougeot" || v.Produced.Items[1].Place != nil {
		t.Fatalf("produced: %+v", v.Produced)
	}
	raw, _ := json.Marshal(v)
	if !strings.Contains(string(raw), `"produced":{"source_url"`) || !strings.Contains(string(raw), `"name":"Clos de Vougeot"`) {
		t.Errorf("produced view not served: %s", raw)
	}
	for name, bad := range map[string]string{
		"http source":   `{"source_url": "http://x", "accessed": "2026-11-30", "items": [{"label": "A", "colour": "rouge"}]}`,
		"no date":       `{"source_url": "https://x", "items": [{"label": "A", "colour": "rouge"}]}`,
		"no items":      `{"source_url": "https://x", "accessed": "2026-11-30", "items": []}`,
		"bad colour":    `{"source_url": "https://x", "accessed": "2026-11-30", "items": [{"label": "A", "colour": "red"}]}`,
		"unknown place": `{"source_url": "https://x", "accessed": "2026-11-30", "items": [{"label": "A", "colour": "rouge", "place": "climat:nope"}]}`,
		"duplicate":     `{"source_url": "https://x", "accessed": "2026-11-30", "items": [{"label": "A", "colour": "rouge"}, {"label": "A", "colour": "rouge"}]}`,
	} {
		if err := s.LoadContent(writeContent(t, producer(bad))); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
