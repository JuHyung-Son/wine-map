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
	want := map[string]struct {
		kind, inao string
	}{
		"corbieres": {kind: "appellation", inao: "1307"}, "minervois": {kind: "appellation", inao: "1331"},
		"saint-chinian": {kind: "appellation", inao: "1701"}, "saint-chinian-berlou": {kind: "geographical-denomination", inao: "1332"},
		"saint-chinian-roquebrun": {kind: "geographical-denomination", inao: "1700"}, "faugeres": {kind: "appellation", inao: "1329"},
		"fitou": {kind: "appellation", inao: "1330"}, "la-clape": {kind: "appellation", inao: "2011"},
		"picpoul-de-pinet": {kind: "appellation", inao: "1897"}, "limoux": {kind: "appellation", inao: "1292"},
		"cabardes": {kind: "appellation", inao: "1333"}, "malepere": {kind: "appellation", inao: "1769"},
		"bergerac":                {kind: "appellation", inao: "63"},
		"cotes-de-bergerac":       {kind: "appellation", inao: "65"},
		"gaillac":                 {kind: "appellation", inao: "93"},
		"gaillac-premieres-cotes": {kind: "appellation", inao: "95"},
		"fronton":                 {kind: "appellation", inao: "85"},
		"rivesaltes":              {kind: "appellation", inao: "1404"},
		"muscat-de-rivesaltes":    {kind: "appellation", inao: "1397"},
	}
	var languedoc int
	for _, r := range catalog {
		if r.ID == "languedoc" {
			languedoc = len(r.Entries)
		}
		for _, e := range r.Entries {
			spec, ok := want[e.ID]
			if !ok {
				continue
			}
			if e.Kind != spec.kind || len(e.INAOIDs) != 1 || e.INAOIDs[0] != spec.inao || e.INAODenom != "" {
				t.Errorf("%s: kind %s ids %v denom %q", e.ID, e.Kind, e.INAOIDs, e.INAODenom)
			}
			delete(want, e.ID)
		}
	}
	if languedoc != 16 || len(want) != 0 {
		t.Fatalf("languedoc entries = %d, unresolved %+v", languedoc, want)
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

// Every Alsace Grand Cru and Beaujolais cru carries its sourced short facts (commune, size, rule)
// and a source for that unit, not just the regional list.
func TestFranceCruFacts(t *testing.T) {
	catalog, err := FranceCatalog()
	if err != nil {
		t.Fatal(err)
	}
	crus := map[string]bool{"Brouilly": true, "Chénas": true, "Chiroubles": true, "Côte de Brouilly": true, "Fleurie": true,
		"Juliénas": true, "Morgon": true, "Moulin-à-Vent": true, "Régnié": true, "Saint-Amour": true}
	counts := map[string]int{}
	for _, r := range catalog {
		for _, e := range r.Entries {
			grandCru := r.ID == "alsace" && strings.HasPrefix(e.Name, "Alsace Grand Cru ")
			cru := r.ID == "beaujolais" && crus[e.Name]
			if !grandCru && !cru {
				continue
			}
			counts[r.ID]++
			if len(e.INAOIDs) == 0 || e.Note == nil || !strings.Contains(e.Note.En, "INAO open boundary covers about") {
				t.Errorf("%s: missing boundary or facts", e.ID)
			}
			if r.SourceURL == e.SourceURL {
				t.Errorf("%s: source is the regional list, not the unit", e.ID)
			}
		}
	}
	if counts["alsace"] != 51 || counts["beaujolais"] != 10 {
		t.Fatalf("cru facts = %v", counts)
	}
}
