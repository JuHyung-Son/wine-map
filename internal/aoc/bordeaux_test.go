package aoc

import "testing"

func TestBordeauxRetainsOfficialDenominationWithoutGeometry(t *testing.T) {
	entries, _, unknown := GroupBordeaux(nil)
	if len(unknown) > 0 || len(entries) != 1 {
		t.Fatalf("missing catalog-only entry: %v %v", entries, unknown)
	}
	e := entries[0]
	if e.ID != "bx-cotes-de-bordeaux-sainte-foy" || e.Drawn || e.SourceURL == "" || e.Parent != "bx-cotes-de-bordeaux" {
		t.Fatalf("invalid catalog entry: %+v", e)
	}
}
