package server

import (
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestRegionalTours(t *testing.T) {
	raw, err := os.ReadFile(filepath.Join("..", "..", "content", "regional-tours.json"))
	if err != nil {
		t.Fatal(err)
	}
	s := new(Server)
	dir := writeStories(t, map[string]string{"regional-tours.json": string(raw)})
	if err := s.loadStories(dir, &s.content); err != nil {
		t.Fatal(err)
	}
	read := func(path string) []RegionalStop {
		t.Helper()
		w := httptest.NewRecorder()
		s.handleTour(w, httptest.NewRequest("GET", path, nil))
		var stops []RegionalStop
		if err := json.Unmarshal(w.Body.Bytes(), &stops); err != nil {
			t.Fatal(err)
		}
		return stops
	}
	stops := read("/api/tour?region=galicia")
	if len(stops) != 20 || stops[1].Title["en"] != "Rías Baixas DO" || stops[3].Title["ko"] != "Val do Salnés" || stops[10].Title["ja"] != "Monterrei DO" || stops[18].Title["en"] != "Ribeiro DO" {
		t.Fatal("missing or reordered regional slides")
	}
	if stops[1].LookAt.Heading != 333.1121485785316 || stops[3].LookAt.Range != 72541.80080512539 || stops[10].LookAt.Tilt != 45.01009836073239 {
		t.Fatal("lost KML camera values")
	}
	for _, stop := range stops {
		if err := stop.validate(); err != nil || stop.Sources[0].URL != "https://b2w.wine" {
			t.Fatalf("invalid sourced stop: %v", stop)
		}
	}
	for _, path := range []string{"/api/tour", "/api/tour?region=other"} {
		if out := read(path); out == nil || len(out) != 0 {
			t.Fatalf("%s should be empty", path)
		}
	}
}

func TestRegionalToursRejectMissingFields(t *testing.T) {
	for name, edit := range map[string]func(*RegionalStop){
		"missing translation": func(s *RegionalStop) { delete(s.Text, "es") },
		"no credit":           func(s *RegionalStop) { s.Credit = "" },
		"invalid source":      func(s *RegionalStop) { s.Sources[0].URL = "about:blank" },
		"bad camera":          func(s *RegionalStop) { s.LookAt.Range = 0 },
	} {
		t.Run(name, func(t *testing.T) {
			labels := map[string]string{"ko": "가", "en": "A", "ja": "あ", "fr": "À", "it": "È", "es": "Ñ"}
			x := RegionalStop{Title: labels, Text: labels, Credit: "Editor", Sources: []Source{{URL: "https://example.org", Type: "secondary", Accessed: "2026-12-16"}}, LookAt: LookAt{Longitude: -7, Latitude: 42, Range: 12000}}
			if err := x.validate(); err != nil {
				t.Fatal(err)
			}
			edit(&x)
			raw, err := json.Marshal(map[string][]RegionalStop{"region": {x}})
			if err != nil {
				t.Fatal(err)
			}
			dir := writeStories(t, map[string]string{"regional-tours.json": string(raw)})
			s := new(Server)
			if err := s.loadStories(dir, &s.content); err == nil {
				t.Fatal("accepted invalid stop")
			}
		})
	}
}
