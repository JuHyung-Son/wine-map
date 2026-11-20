package aoc

import (
	"strings"
	"testing"
)

func TestFranceCatalog(t *testing.T) {
	catalog, err := FranceCatalog()
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]bool{}
	alsaceGrandsCrus := 0
	cassisVerifiedMissing := false
	for _, r := range catalog {
		got[r.ID] = true
		for _, e := range r.Entries {
			if r.ID == "alsace" && strings.HasPrefix(e.Name, "Alsace Grand Cru ") {
				alsaceGrandsCrus++
			}
			if r.ID == "provence" && e.Name == "Cassis" {
				cassisVerifiedMissing = len(e.INAOIDs) == 0 && e.Note != nil
			}
		}
	}
	for _, id := range []string{"alsace", "beaujolais", "loire", "jura", "languedoc", "roussillon", "provence", "sud-ouest", "savoie", "corse"} {
		if !got[id] {
			t.Errorf("missing region %s", id)
		}
	}
	if alsaceGrandsCrus != 51 || !cassisVerifiedMissing {
		t.Fatalf("Alsace Grand Cru coverage = %d; Cassis explicit missing boundary = %t", alsaceGrandsCrus, cassisVerifiedMissing)
	}
}

func TestFranceCatalogRejectsAmbiguousDenomination(t *testing.T) {
	catalog, err := FranceCatalog()
	if err != nil {
		t.Fatal(err)
	}
	duplicate := catalog[0].Entries[0]
	duplicate.ID += "-duplicate"
	catalog[0].Entries = append(catalog[0].Entries, duplicate)
	if err := validateFranceCatalog(catalog); err == nil {
		t.Fatal("duplicate INAO selector accepted")
	}
}
