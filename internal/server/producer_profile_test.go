package server

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestProducerProfileValidation(t *testing.T) {
	s := openReal(t)
	valid := `{"text_ko":"생산자 소개","sources":[{"url":"https://example.test/story","type":"official","accessed":"2026-10-21"}]}`
	for _, profile := range []string{valid, `null`} {
		fixture := `[{"id":"p","name":"P","region":"burgundy","kind":"domaine","sources":["https://example.test"],"profile":` + profile + `,"wines":[]}]`
		if err := s.LoadContent(writeContent(t, fixture)); err != nil {
			t.Fatal(err)
		}
		var p ProducerView
		if err := json.Unmarshal(body(t, get(t, s.Handler(), "/api/producer/p", true)), &p); err != nil {
			t.Fatal(err)
		}
		if profile != `null` && (p.Profile == nil || p.Profile.Text != "생산자 소개") {
			t.Fatal("profile missing from API")
		}
	}
	for _, profile := range []string{
		`{"text_ko":" ","sources":[]}`, `{"text_ko":"unsourced","sources":[]}`,
		strings.Replace(valid, "https://example.test/story", "javascript:alert(1)", 1),
		strings.Replace(valid, "official", "unverified", 1),
		strings.Replace(valid, "2026-10-21", "", 1),
	} {
		fixture := `[{"id":"p","name":"P","region":"burgundy","kind":"domaine","sources":["https://example.test"],"profile":` + profile + `,"wines":[]}]`
		if err := s.LoadContent(writeContent(t, fixture)); err == nil {
			t.Fatalf("accepted invalid profile %s", profile)
		}
	}
}

func TestPrioratContentCoverage(t *testing.T) {
	s := openContent(t)
	producers, wines, positioned, withWines := 0, 0, 0, 0
	for _, p := range s.content.producers {
		if p.Region != "priorat" {
			continue
		}
		producers++
		if p.Profile == nil || p.Profile.Text == "" || len(p.Profile.Sources) == 0 {
			t.Fatalf("missing sourced profile %s", p.ID)
		}
		if p.LonLat != nil {
			positioned++
			if p.CoordEvidence == "" {
				t.Fatalf("missing coordinate evidence %s", p.ID)
			}
		}
		if len(p.Wines) > 0 {
			withWines++
		}
		for _, w := range p.Wines {
			wines++
			if w.SourceURL == "" || w.SourceType == "" {
				t.Fatalf("missing wine source %s", w.ID)
			}
		}
	}
	if producers != 114 || wines != 474 || positioned != 107 || withWines != 111 {
		t.Fatalf("coverage producers=%d wines=%d positioned=%d catalogues=%d", producers, wines, positioned, withWines)
	}
}
