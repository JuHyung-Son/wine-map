package server

import (
	"encoding/json"
	"testing"
)

func TestOwnerEnrichmentPreservesUnknowns(t *testing.T) {
	s := openContent(t)
	for _, tc := range []struct {
		id       string
		monopole bool
		count    int // -1 means unknown
	}{
		{"gevrey-chambertin-premier-cru-clos-du-chapitre", true, -1},
		{"la-grande-rue", true, 1},
		{"gevrey-chambertin-premier-cru-clos-saint-jacques", false, 5},
	} {
		t.Run(tc.id, func(t *testing.T) {
			var c ClimatResponse
			if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/climat/"+tc.id, true)), &c); err != nil {
				t.Fatal(err)
			}
			o := c.Owners
			if o == nil {
				t.Fatal("missing owner information")
			}
			if o.Owner != nil {
				t.Fatalf("unverified owner must remain null: %q", *o.Owner)
			}
			if o.Monopole == nil || *o.Monopole != tc.monopole {
				t.Fatalf("monopole: %v", o.Monopole)
			}
			if tc.count == -1 {
				if o.OwnersCount != nil {
					t.Fatal("unverified owner count must remain null")
				}
			} else if o.OwnersCount == nil || *o.OwnersCount != tc.count {
				t.Fatalf("owner count: %v", o.OwnersCount)
			}
			if len(o.Sources) == 0 {
				t.Fatal("missing sources")
			}
			for _, source := range o.Sources {
				if source.Type != "official" {
					t.Fatalf("source: %+v", source)
				}
			}
		})
	}
}
