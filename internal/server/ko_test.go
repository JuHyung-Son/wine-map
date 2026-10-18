package server

import "testing"

func TestAppellationKoreanCoverage(t *testing.T) {
	s := openReal(t)
	count := 0
	for _, e := range s.index.Entries {
		if !e.Drawn || !(e.Grade == "regional" || e.Kind == "app" && (e.Grade == "village" || e.Grade == "grand")) {
			continue
		}
		count++
		if !hasHangul(e.Ko) {
			t.Errorf("Burgundy appellation missing Korean: %s", e.Name)
		}
	}
	if count == 0 {
		t.Fatal("no Burgundy appellations checked")
	}
	for _, q := range []string{"부르고뉴 시트리", "마콩 빌라주", "마콩 뱅젤"} {
		hits := s.Search(q, 10)
		if len(hits) == 0 {
			t.Errorf("Korean search has no results: %s", q)
		}
	}
}
