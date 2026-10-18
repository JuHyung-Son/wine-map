package aoc

import "testing"

func TestRhoneCatalog(t *testing.T) {
	entries := RhoneCatalog()
	if len(entries) != 54 {
		t.Fatalf("catalog count %d", len(entries))
	}
	seen := map[string]bool{}
	missing := 0
	for _, e := range entries {
		if seen[e.ID] || e.ID == "" || e.SourceURL == "" || e.Ko == "" || e.Accessed == "" {
			t.Fatalf("invalid entry %+v", e)
		}
		seen[e.ID] = true
		if e.DenomID == "" {
			missing++
		}
		if e.Name == "Laudun" && e.Category != "cru" {
			t.Fatal("Laudun is a cru, not a named village")
		}
		if e.BBox != nil {
			t.Fatal("catalog must not invent boundaries")
		}
	}
	if missing != 2 {
		t.Fatalf("expected Visan and Duché d'Uzès without parcel geometry: %d", missing)
	}
}

func TestGroupRhone(t *testing.T) {
	attrs := []map[string]string{
		{"id_denom": "1349", "denom": "Laudun", "type_prod": "Vins", "nomcom": "Laudun-l'Ardoise"},
		{"id_denom": "1349", "denom": "Laudun", "type_prod": "Vins", "nomcom": "Laudun-l'Ardoise"},
		{"id_denom": "2518", "denom": "Beaujolais", "type_prod": "Vins"},
	}
	entries, mapping, err := GroupRhone(attrs)
	if err != nil {
		t.Fatal(err)
	}
	if mapping[0] != mapping[1] || mapping[2] != -1 || len(entries[mapping[0]].Communes) != 1 {
		t.Fatalf("bad grouping: %v", mapping)
	}
	attrs[0]["denom"] = "Changed name"
	if _, _, err := GroupRhone(attrs); err == nil {
		t.Fatal("silent denomination change")
	}
}
