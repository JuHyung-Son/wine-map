package server

import (
	"encoding/json"
	"testing"
)

// Real editorial data: preserve distinctions that names alone cannot resolve.
func TestCollectedWineLinks(t *testing.T) {
	s := openContent(t)
	h := s.Handler()
	for _, tc := range []struct{ id, place, role string }{
		{"domaine-ja-ferret-pouilly-fuisse-premier-cru-tournant-de-pouilly", "climat:pouilly-fuisse-premier-cru-les-reisses", ""},
		{"domaine-long-depaquit-chablis-grand-cru-moutonne", "climat:chablis-grand-cru", ""},
		{"olivier-leflaive-bourgogne-les-setilles", "climat:bourgogne", ""},
		{"tempo-dangelus", "bx:bx-bordeaux", ""},
		{"alter-ego", "bx:bx-margaux", ""},
		{"le-petit-lion-du-marquis-de-las-cases", "bx:bx-saint-julien", "second"},
		{"domaine-de-villaine-saint-aubin-1er-cru-les-perrieres", "climat:saint-aubin-premier-cru-les-frionnes", ""},
		{"domaine-de-villaine-rully-les-saint-jacques", "climat:rully", ""},
		{"domaine-de-montille-bourgogne-blanc-le-clos-du-chateau", "climat:bourgogne", ""},
		{"chateau-giscours-haut-medoc-giscours", "bx:bx-haut-medoc", ""},
		{"chateau-kirwan-charmes-de-kirwan", "bx:bx-margaux", "second"},
	} {
		t.Run(tc.id, func(t *testing.T) {
			var r WineResponse
			if err := json.Unmarshal(body(t, get(t, h, "/api/wine/"+tc.id, true)), &r); err != nil {
				t.Fatal(err)
			}
			if r.Wine == nil || r.Wine.Appellation == nil {
				t.Fatalf("missing wine or appellation: %+v", r)
			}
			if r.Wine.Appellation.Ref != tc.place || r.Wine.Role != tc.role {
				t.Errorf("unexpected link/role: %+v", r.Wine)
			}
		})
	}
	for label, producer := range map[string]string{"Le Petit Lion du Marquis de Las Cases 2020": "chateau-leoville-las-cases", "Pavillon Rouge du Château Margaux 2019": "chateau-margaux"} {
		r := s.ParseLabel(label)
		if r.Wine == nil || r.Chateau == nil || r.Chateau.ID != "ch-"+producer {
			t.Errorf("label %q: %+v", label, r)
		}
	}
}

func TestBlanchotLabelAlias(t *testing.T) {
	s := openContent(t)
	for _, label := range []string{
		"Domaine Laroche Chablis Grand Cru Les Blanchots 2022",
		"Laroche Blanchots", "Laroche Blanchot",
	} {
		r := s.ParseLabel(label)
		if r.Match == nil || r.Match.ID != "chablis-grand-cru-blanchot" || r.Wine == nil || r.Wine.ID != "domaine-laroche-chablis-grand-cru-les-blanchots" {
			t.Errorf("label %q: %+v", label, r)
		}
	}
	for _, query := range []string{"Les Blanchots", "Chablis Grand Cru Les Blanchots"} {
		results := s.Search(query, 5)
		if len(results) == 0 || results[0].ID != "chablis-grand-cru-blanchot" {
			t.Errorf("search %q: %+v", query, results)
		}
	}
}

func TestEnglishAppellationSearch(t *testing.T) {
	s := openContent(t)
	for _, query := range []string{"Burgundy", "Burgundy Hautes Cotes de Nuits"} {
		results := s.Search(query, 12)
		if len(results) == 0 {
			t.Fatalf("no result for %q", query)
		}
		if query != "Burgundy" && results[0].ID != "bourgogne-hautes-cotes-de-nuits" {
			t.Errorf("English alias: %+v", results[0])
		}
	}
}
