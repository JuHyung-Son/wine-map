package server

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestCortonRepresentativeWines(t *testing.T) {
	h := openContent(t).Handler()
	for _, tc := range []struct {
		id, app, colour string
		vineyards       []string
	}{
		{"domaine-comte-senard-corton-clos-des-meix", "climat:corton-clos-des-meix", "rouge", []string{}},
		{"domaine-comte-senard-corton-les-paulands", "climat:corton-les-paulands", "rouge", []string{}},
		{"domaine-gaston-et-pierre-ravaut-corton", "climat:corton", "rouge", []string{"climat:corton-les-bressandes", "climat:corton-hautes-mourottes"}},
		{"capitain-gagnerot-corton-les-grandes-lolieres", "climat:corton-les-grandes-lolieres", "rouge", []string{}},
		{"capitain-gagnerot-corton-les-marechaudes", "climat:corton-les-marechaudes", "rouge", []string{}},
		{"domaine-louis-lequin-corton-les-languettes", "climat:corton-les-languettes", "rouge", []string{}},
		{"domaine-jean-fery-corton-les-chaumes", "climat:corton-les-chaumes", "rouge", []string{}},
		{"domaine-vincent-bouzereau-corton-les-fietres", "climat:corton-les-fietres", "rouge", []string{}},
		{"domaine-raymond-et-damien-jacob-corton-les-carrieres", "climat:corton-les-carrieres", "rouge", []string{}},
		{"domaine-genot-boulanger-corton-les-combes", "climat:corton-les-combes", "rouge", []string{}},
		{"louis-jadot-corton-pougets-rouge", "climat:corton-les-pougets", "rouge", []string{}},
		{"bouchard-pere-fils-le-corton-rouge", "climat:corton-le-corton", "rouge", []string{}},
		{"domaine-ramonet-hospices-de-beaune-corton-vergennes-blanc", "climat:corton", "blanc", []string{"climat:corton-les-vergennes"}},
	} {
		t.Run(tc.id, func(t *testing.T) {
			var r WineResponse
			if err := json.Unmarshal(body(t, get(t, h, "/api/wine/"+tc.id, true)), &r); err != nil {
				t.Fatal(err)
			}
			if r.Wine == nil {
				t.Fatal("missing wine")
			}
			w := r.Wine
			if w.Appellation == nil || w.Appellation.Ref != tc.app || w.Colour != tc.colour || w.Ko == "" || w.SourceURL == "" || len(w.Grapes) == 0 {
				t.Fatalf("invalid wine: %+v", w)
			}
			var refs []string
			for _, v := range w.Vineyards {
				refs = append(refs, v.Ref)
			}
			if !slices.Equal(refs, tc.vineyards) {
				t.Fatalf("vineyards: %v", refs)
			}
			for _, ref := range append([]string{tc.app}, tc.vineyards...) {
				var c ClimatResponse
				if err := json.Unmarshal(body(t, get(t, h, "/api/climat/"+ref[len("climat:"):], true)), &c); err != nil {
					t.Fatal(err)
				}
				if !slices.ContainsFunc(c.Wines, func(w WineRef) bool { return w.ID == tc.id }) {
					t.Fatalf("missing reverse link %s", ref)
				}
			}
		})
	}
	for _, id := range []string{"corton-basses-mourottes", "corton-la-toppe-au-vert", "corton-les-moutottes", "corton-le-meix-lallemand"} {
		var c ClimatResponse
		if err := json.Unmarshal(body(t, get(t, h, "/api/climat/"+id, true)), &c); err != nil {
			t.Fatal(err)
		}
		if len(c.Wines) != 0 {
			t.Fatalf("unverified target linked: %s", id)
		}
	}
}
