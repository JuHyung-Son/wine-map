package server

import (
	"encoding/json"
	"slices"
	"testing"
)

func TestBurgundyFiveWines(t *testing.T) {
	h := openContent(t).Handler()
	for _, tc := range []struct {
		id, producer, appellation, colour string
		grapes                            []string
	}{
		{"domaine-nicole-lamarche-la-grande-rue", "domaine-nicole-lamarche", "la-grande-rue", "rouge", []string{"Pinot Noir"}},
		{"domaine-bizot-charlemagne-grand-cru", "domaine-bizot", "charlemagne", "blanc", []string{"Chardonnay"}},
		{"domaine-bertagna-vougeot-le-village-rouge", "domaine-bertagna", "vougeot", "rouge", []string{"Pinot Noir"}},
		{"domaine-bertagna-vougeot-le-village-blanc", "domaine-bertagna", "vougeot", "blanc", []string{"Chardonnay"}},
		{"domaine-moingeon-andre-et-fils-blagny-le-trezin", "domaine-moingeon-andre-et-fils", "blagny", "rouge", []string{"Pinot Noir"}},
		{"domaine-jean-paul-benoit-droin-chablis-grand-cru-valmur", "domaine-jean-paul-benoit-droin", "chablis-grand-cru-valmur", "blanc", []string{"Chardonnay"}},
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
			if w.SourceURL == "" || (w.SourceType != "official" && w.SourceType != "secondary") || w.Ko == "" {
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
