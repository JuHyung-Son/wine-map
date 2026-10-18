package server

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestRhoneRepresentativeWines(t *testing.T) {
	h := openContent(t).Handler()
	for _, tc := range []struct{ id, producer, app, colour, style string }{
		{"chateau-dorsan-chusclan", "chateau-dorsan", "rh:rh-1348", "rouge", ""},
		{"chateau-de-fontsegugne-gadagne", "chateau-de-fontsegugne", "rh:rh-2527", "rouge", ""},
		{"domaine-la-cabotte-garance", "domaine-la-cabotte", "rh:rh-1708", "rouge", ""},
		{"vignolis-exuberance", "vignolis", "rh:rh-2863", "rouge", ""},
		{"cave-la-comtadine-domaine-jas-de-pierre-puymeras", "cave-la-comtadine", "rh:rh-1710", "rouge", ""},
		{"terroir-daronton-roaix-rouge", "terroir-daronton", "rh:rh-1351", "rouge", ""},
		{"terroir-daronton-sablet-rouge", "terroir-daronton", "rh:rh-1354", "rouge", ""},
		{"terroir-daronton-seguret-rouge", "terroir-daronton", "rh:rh-1358", "rouge", ""},
		{"terroir-daronton-vaison-la-romaine-rouge", "terroir-daronton", "rh:rh-2828", "rouge", ""},
		{"terroir-daronton-visan-rouge", "terroir-daronton", "rh:rh-cotesdurhonevillagesvisan", "rouge", ""},
		{"domaine-de-la-chesnay-rochegude", "domaine-de-la-chesnay", "rh:rh-1352", "rouge", ""},
		{"les-vignerons-de-valleon-tethys", "les-vignerons-de-valleon", "rh:rh-1353", "rouge", ""},
		{"les-vignerons-de-valleon-cella-sancti", "les-vignerons-de-valleon", "rh:rh-1357", "rouge", ""},
		{"domaine-saladin-fan-de-lune", "domaine-saladin", "rh:rh-2841", "rouge", ""},
		{"domaine-sainte-anne-les-rouvieres", "domaine-sainte-anne", "rh:rh-1355", "rouge", ""},
		{"cave-de-saint-maurice-le-marquis-de-la-charce", "cave-de-saint-maurice", "rh:rh-1356", "rouge", ""},
		{"domaine-les-grands-bois-philippine", "domaine-les-grands-bois", "rh:rh-2826", "rouge", ""},
		{"domaine-des-gravennes-terre-dhistoire", "domaine-des-gravennes", "rh:rh-2827", "rouge", ""},
		{"clos-bellane-rouge", "clos-bellane", "rh:rh-1359", "rouge", ""},
		{"domaine-de-cousignac-parcelle-nord-rouge", "domaine-de-cousignac", "rh:rh-1374", "rouge", ""},
		{"m-chapoutier-laudun-joseph-viola-blanc", "m-chapoutier", "rh:rh-1349", "blanc", ""},
		{"m-chapoutier-soledre-rouge", "m-chapoutier", "rh:rh-ducheduzes", "rouge", ""},
		{"domaine-du-trapadis-rasteau-vin-doux-naturel-grenat-rouge", "domaine-du-trapadis", "rh:rh-1403", "rouge", "sweet"},
	} {
		t.Run(tc.id, func(t *testing.T) {
			var r WineResponse
			if err := json.Unmarshal(body(t, get(t, h, "/api/wine/"+tc.id, true)), &r); err != nil {
				t.Fatal(err)
			}
			w := r.Wine
			if w == nil || w.Producer != tc.producer || w.Appellation == nil || w.Appellation.Ref != tc.app || w.Colour != tc.colour || w.Style != tc.style {
				t.Fatalf("unexpected wine: %+v", w)
			}
			if w.SourceURL == "" || w.SourceType != "official" || w.Ko == "" {
				t.Fatal("missing source or Korean name")
			}
			if len(w.Vineyards) > 0 || w.Monopole != nil {
				t.Fatal("unexpected ownership or vineyard link")
			}
			var place struct {
				Wines []WineRef `json:"wines"`
			}
			if err := json.Unmarshal(body(t, get(t, h, "/api/wines?place="+tc.app, true)), &place); err != nil {
				t.Fatal(err)
			}
			if !slices.ContainsFunc(place.Wines, func(w WineRef) bool { return w.ID == tc.id && w.Producer == tc.producer }) {
				t.Fatal("missing reverse appellation link")
			}
		})
	}
}
