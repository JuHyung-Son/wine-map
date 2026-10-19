package server

import "testing"

func TestUSContentPlaceReferences(t *testing.T) {
	s := &Server{ava: &avaData{Entries: []AVA{{ID: "ava-test", Name: "Test AVA", Region: "napa", BBox: [4]float64{-123, 38, -122, 39}}}}, vineyards: &vineyardData{named: map[string]NamedVineyard{"named-test": {ID: "named-test", Name: "Test Vineyard", Region: "sonoma", Note: "Verified description", Grapes: []string{"Chardonnay"}, Planted: "1999"}}}}
	for ref, region := range map[string]string{"ava:ava-test": "napa", "vineyard:named-test": "sonoma"} {
		p, err := s.resolvePlace(ref)
		if err != nil || p.Region != region || p.Name == "" {
			t.Fatalf("%s: %+v %v", ref, p, err)
		}
		if p.Kind == "vineyard" && p.BBox != nil {
			t.Fatal("invented vineyard location")
		}
	}
	for _, ref := range []string{"ava:unknown", "vineyard:unknown"} {
		if _, err := s.resolvePlace(ref); err == nil {
			t.Fatalf("accepted %s", ref)
		}
	}
}

func TestUSProducerCrossRegionVineyard(t *testing.T) {
	s := &Server{vineyards: &vineyardData{named: map[string]NamedVineyard{"named-cix": {ID: "named-cix", Name: "CIX", Region: "sonoma"}}}}
	if p, err := s.placeIn("vineyard:named-cix", "napa"); err != nil || p.Region != "sonoma" {
		t.Fatalf("Napa producer may source Sonoma without relabeling it: %+v %v", p, err)
	}
	if _, err := s.placeIn("vineyard:named-cix", "bourgogne"); err == nil {
		t.Fatal("accepted unrelated region")
	}
	if _, err := s.placeIn("vineyard:missing", "napa"); err == nil {
		t.Fatal("accepted missing vineyard")
	}
}

func TestUSVineyardProducerQueryRanking(t *testing.T) {
	s := &Server{vineyards: &vineyardData{named: map[string]NamedVineyard{"named-test": {ID: "named-test", Name: "Test Vineyard", Region: "sonoma", Producer: "Martinelli", Aliases: []string{"마르티넬리"}}}}}
	direct := s.searchVineyards("test vineyard", "")
	indirect := s.searchVineyards("martinelli", "")
	if len(direct) != 1 || len(indirect) != 1 || direct[0].Score <= indirect[0].Score || indirect[0].Score >= 99.5 {
		t.Fatal("producer match must not outrank exact producer")
	}
}
