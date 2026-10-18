package server

import (
	"encoding/json"
	"testing"
)

func TestRepresentativeWineCatalogs(t *testing.T) {
	h := openContent(t).Handler()
	for _, tc := range []struct {
		id    string
		count int
	}{
		{"domaine-jean-paul-benoit-droin", 16},
		{"bret-brothers", 11},
		{"domaine-la-soufrandiere", 8},
		{"domaine-montirius", 15},
		{"les-vignerons-createurs", 2},
		{"domaine-de-grangeneuve", 7},
	} {
		var p ProducerView
		if err := json.Unmarshal(body(t, get(t, h, "/api/producer/"+tc.id, true)), &p); err != nil {
			t.Fatal(err)
		}
		if len(p.Wines) != tc.count {
			t.Errorf("%s: got %d wines, want %d", tc.id, len(p.Wines), tc.count)
		}
	}
	for _, tc := range []struct{ id, colour, appellation string }{
		{"domaine-de-grangeneuve-v-viognier", "blanc", ""},
		{"domaine-de-grangeneuve-linitiale-h", "rouge", ""},
		{"domaine-de-grangeneuve-la-truffiere", "rouge", "rh:rh-2295"},
		{"domaine-jean-paul-benoit-droin-chablis-grand-cru-hommage-a-louis", "blanc", "climat:chablis-grand-cru"},
		{"les-vignerons-createurs-la-serigraphie", "blanc", "rh:rh-1293"},
	} {
		var r WineResponse
		if err := json.Unmarshal(body(t, get(t, h, "/api/wine/"+tc.id, true)), &r); err != nil {
			t.Fatal(err)
		}
		if r.Wine == nil {
			t.Fatalf("%s: missing wine", tc.id)
		}
		if r.Wine.Colour != tc.colour {
			t.Errorf("%s: colour %s", tc.id, r.Wine.Colour)
		}
		if tc.appellation == "" {
			if r.Wine.Appellation != nil {
				t.Errorf("%s: must not invent an appellation", tc.id)
			}
		} else if r.Wine.Appellation == nil || r.Wine.Appellation.Ref != tc.appellation {
			t.Errorf("%s: incorrect appellation", tc.id)
		}
	}
}
