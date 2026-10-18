package server

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestFourAppellationWines(t *testing.T) {
	h := openContent(t).Handler()
	for _, tc := range []struct {
		id, producer, appellation, colour string
		grapes                            []string
	}{
		{"domaine-felix-irancy-la-grande-cote-est", "domaine-felix", "irancy", "rouge", []string{"Pinot Noir"}},
		{"domaine-felix-irancy-cuvee-saint-fereol", "domaine-felix", "irancy", "rouge", []string{"Pinot Noir"}},
		{"domaine-felix-irancy-palotte", "domaine-felix", "irancy", "rouge", []string{"Pinot Noir", "C\u00e9sar"}},
		{"domaine-felix-saint-bris", "domaine-felix", "saint-bris", "blanc", []string{"Sauvignon Blanc"}},
		{"domaine-felix-saint-bris-cuvee-sainte-claire", "domaine-felix", "saint-bris", "blanc", []string{"Sauvignon Blanc"}},
		{"domaine-la-croix-montjoie-vezelay-limpatiente", "domaine-la-croix-montjoie", "vezelay", "blanc", []string{"Chardonnay"}},
		{"domaine-la-croix-montjoie-vezelay-lelegante", "domaine-la-croix-montjoie", "vezelay", "blanc", []string{"Chardonnay"}},
		{"domaine-la-croix-montjoie-vezelay-la-voluptueuse", "domaine-la-croix-montjoie", "vezelay", "blanc", []string{"Chardonnay"}},
		{"domaine-la-croix-montjoie-vezelay-en-merlutte", "domaine-la-croix-montjoie", "vezelay", "blanc", []string{"Chardonnay"}},
		{"domaine-joseph-drouhin-cote-de-beaune-rouge", "domaine-joseph-drouhin", "cote-de-beaune", "rouge", []string{"Pinot Noir"}},
		{"domaine-joseph-drouhin-cote-de-beaune-blanc", "domaine-joseph-drouhin", "cote-de-beaune", "blanc", []string{"Chardonnay"}},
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
			if w.Producer != tc.producer || w.Appellation == nil || w.Appellation.Ref != "climat:"+tc.appellation || w.Colour != tc.colour || !slices.Equal(w.Grapes, tc.grapes) {
				t.Fatalf("unexpected wine: %+v", w)
			}
			if w.SourceURL == "" || w.SourceType != "official" || w.Ko == "" {
				t.Fatal("missing source or Korean name")
			}
			if len(w.Vineyards) > 0 || w.Monopole != nil {
				t.Fatal("must not invent parcel ownership or vineyard links")
			}
			var place ClimatResponse
			if err := json.Unmarshal(body(t, get(t, h, "/api/climat/"+tc.appellation, true)), &place); err != nil {
				t.Fatal(err)
			}
			if !slices.ContainsFunc(place.Wines, func(w WineRef) bool { return w.ID == tc.id && w.Producer == tc.producer }) {
				t.Fatal("wine missing from appellation panel")
			}
		})
	}
}
