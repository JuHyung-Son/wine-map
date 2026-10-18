package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestRemainingVillageStyles(t *testing.T) {
	s := openContent(t)
	h := s.Handler()
	n := 0
	for _, e := range s.index.Entries {
		if e.Grade == "premier" && e.Climat != "" && !hasHangul(e.Ko) {
			t.Errorf("premier climat missing Korean reading: %s", e.ID)
		}
	}
	for _, e := range s.index.Entries {
		if e.Kind != "app" || e.Grade != "village" {
			continue
		}
		var v VillageCard
		if err := json.Unmarshal(body(t, get(t, h, "/api/village/"+e.ID, true)), &v); err != nil {
			t.Fatal(err)
		}
		if v.Style == nil || v.Style.Text == "" || len(v.Style.Sources) == 0 {
			t.Errorf("missing style: %s", e.ID)
		}
		n++
	}
	if n < 44 {
		t.Fatalf("incomplete village fixture: %d", n)
	}
	for _, tc := range []struct{ name, ko string }{
		{"Les Fournières", "레 푸르니에르"}, {"Basses Mourottes", "바스 무로트"}, {"Clos des Ursules", "클로 데 쥐르쉴"}, {"Les Quarts", "레 카르"},
	} {
		if got := koName(&Entry{Climat: tc.name, Grade: "premier"}); got != tc.ko {
			t.Errorf("%s = %s", tc.name, got)
		}
	}
	for _, id := range []string{"domaine-comte-senard", "domaine-genot-boulanger"} {
		var p ProducerView
		if err := json.Unmarshal(body(t, get(t, h, "/api/producer/"+id, true)), &p); err != nil {
			t.Fatal(err)
		}
		if p.LonLat == nil || p.CoordSrc != "ban-housenumber" || !strings.Contains(p.CoordEvidence, "not a verified cellar entrance") {
			t.Errorf("address evidence missing: %s", id)
		}
	}
	var c ClimatResponse
	if err := json.Unmarshal(body(t, get(t, h, "/api/climat/corton-clos-des-meix", true)), &c); err != nil {
		t.Fatal(err)
	}
	if c.Owners == nil || c.Owners.Monopole == nil || !*c.Owners.Monopole || c.Owners.Owner == nil || *c.Owners.Owner != "Domaine Comte Senard" {
		t.Fatalf("monopole missing: %+v", c.Owners)
	}
}
