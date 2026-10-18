package server

import "testing"

func TestSearchCruAndProducerAliases(t *testing.T) {
	s := openContent(t)
	for q, want := range map[string]string{
		"La Grande Rue Grand Cru":                              "la-grande-rue",
		"Charlemagne Grand Cru":                                "charlemagne",
		"Nicole Lamarche La Grande Rue Grand Cru":              "domaine-nicole-lamarche-la-grande-rue",
		"Bizot Charlemagne Grand Cru":                          "domaine-bizot-charlemagne-grand-cru",
		"Droin Valmur":                                         "domaine-jean-paul-benoit-droin-chablis-grand-cru-valmur",
		"Droin Chablis Grand Cru Valmur":                       "domaine-jean-paul-benoit-droin-chablis-grand-cru-valmur",
		"Jean Paul Benoît Droin Valmur":                        "domaine-jean-paul-benoit-droin-chablis-grand-cru-valmur",
		"Moingeon Blagny":                                      "domaine-moingeon-andre-et-fils-blagny-le-trezin",
		"Roumier Chambolle Musigny Premier Cru Les Amoureuses": "georges-roumier-chambolle-musigny-1er-cru-les-amoureuses",
		"Roumier Chambolle Musigny 1er Cru Les Amoureuses":     "georges-roumier-chambolle-musigny-1er-cru-les-amoureuses",
	} {
		t.Run(q, func(t *testing.T) {
			r := s.Search(q, 12)
			if len(r) == 0 || r[0].ID != want {
				t.Fatalf("%q: %+v", q, r)
			}
		})
	}
	for _, q := range []string{"Droin", "Moingeon", "Roumier", "La Grande Rue Grand Cru"} {
		for _, r := range s.Search(q, 12) {
			if r.Type == "wine" {
				t.Errorf("%q unexpectedly lists wine %s", q, r.ID)
			}
		}
	}
	for _, q := range []string{"Moingeon Blagny Grand Cru", "Droin Valmur Premier Cru", "Grand Cru"} {
		if r := s.Search(q, 12); len(r) > 0 {
			t.Errorf("%q unexpected results: %+v", q, r)
		}
	}
}
