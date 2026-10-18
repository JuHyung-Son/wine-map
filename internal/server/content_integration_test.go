package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestIntegratedContentPreservesEvidenceLimits(t *testing.T) {
	s := openContent(t)
	h := s.Handler()
	var p ProducerView
	if err := json.Unmarshal(body(t, get(t, h, "/api/producer/domaine-du-comte-liger-belair", true)), &p); err != nil {
		t.Fatal(err)
	}
	if p.LonLat == nil || *p.LonLat != [2]float64{4.95479, 47.16075} || p.CoordSrc != "wikidata" {
		t.Fatalf("approved château location missing: %+v", p.Producer)
	}
	if !strings.Contains(p.CoordEvidence, "not a verified cellar entrance") || !strings.Contains(p.CoordEvidence, "no reference statement") {
		t.Fatal("location evidence limits were lost")
	}
	for _, tc := range []struct{ id, appellation string }{
		// A named cuvée does not establish a precise parcel or a higher grade.
		{"louis-michel-et-fils-chablis-premier-cru-vaulorent", "climat:chablis-premier-cru"},
		{"domaine-ja-ferret-pouilly-fuisse-tete-de-cru-clos-des-prouges", "climat:pouilly-fuisse"},
		// The inferred Clavoillon/Clavaillon crosswalk remains unapplied.
		{"leflaive-puligny-montrachet-1er-cru-clavoillon", "climat:puligny-montrachet-premier-cru"},
	} {
		var r WineResponse
		if err := json.Unmarshal(body(t, get(t, h, "/api/wine/"+tc.id, true)), &r); err != nil {
			t.Fatal(err)
		}
		if r.Wine == nil || r.Wine.Appellation == nil || r.Wine.Appellation.Ref != tc.appellation {
			t.Errorf("%s: unexpected appellation: %+v", tc.id, r.Wine)
		}
	}
}
