package server

import (
	"encoding/json"
	"testing"
)

func TestSainteFoySearchWithoutInventedBoundary(t *testing.T) {
	s := openContent(t)
	var r struct {
		Results []Result `json:"results"`
	}
	if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/search?q=Sainte-Foy", true)), &r); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, v := range r.Results {
		if v.ID == "bx-cotes-de-bordeaux-sainte-foy" {
			found = true
			if v.BBox != nil {
				t.Fatal("invented search boundary")
			}
		}
	}
	if !found {
		t.Fatalf("Sainte-Foy missing from search: %+v", r.Results)
	}
	e := s.ext.bxByID["bx-cotes-de-bordeaux-sainte-foy"]
	if e == nil || e.BBox != nil || e.Center != nil || e.AreaHa != nil || e.Drawn || e.SourceURL == "" {
		t.Fatalf("invalid missing-boundary metadata: %+v", e)
	}
	p, err := s.resolvePlace("bx:bx-cotes-de-bordeaux-sainte-foy")
	if err != nil || p.BBox != nil {
		t.Fatalf("place: %+v %v", p, err)
	}
}
