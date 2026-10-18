package server

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeStories(t *testing.T, files map[string]string) string {
	t.Helper()
	dir := t.TempDir()
	for name, body := range files {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

const src = `[{"url":"https://example.org","type":"secondary","accessed":"2026-10-17"}]`

func TestStoriesAPI(t *testing.T) {
	s := openReal(t)
	dir := writeStories(t, map[string]string{
		"villages.json":  `[{"climat_id":"vosne-romanee","text_ko":"마을","sources":` + src + `}]`,
		"etymology.json": `[{"climat_id":"bonnes-mares","text_ko":"유래","sources":` + src + `}]`,
		"tour.json":      `[{"climat_id":"chambertin","text_ko":"a","sources":` + src + `},{"climat_id":"la-tache","text_ko":"b","sources":` + src + `}]`,
		"history.json": `[{"year":1936,"title_ko":"AOC","text_ko":"x","climat_ids":[],"sources":` + src + `},
		                  {"year":1110,"title_ko":"시토회","text_ko":"y","climat_ids":["clos-de-vougeot"],"sources":` + src + `}]`,
	})
	if err := s.LoadContent(dir); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()

	var tour []TourStop
	json.Unmarshal(body(t, get(t, h, "/api/tour", true)), &tour)
	if len(tour) != 2 || tour[0].Name != "Chambertin" || tour[0].Center[0] == 0 {
		t.Errorf("tour: %+v", tour)
	}
	var hist []Event
	json.Unmarshal(body(t, get(t, h, "/api/history", true)), &hist)
	if len(hist) != 2 || hist[0].Year != 1110 {
		t.Errorf("history not sorted: %+v", hist)
	}
	var v VillageCard
	json.Unmarshal(body(t, get(t, h, "/api/village/vosne-romanee", true)), &v)
	if v.Style == nil || len(v.Grands) < 6 || v.Premiers == 0 {
		t.Errorf("vosne card: style %v, %d grands, %d 1er", v.Style, len(v.Grands), v.Premiers)
	}
	if r := get(t, h, "/api/village/la-tache", false); r.Code != 404 {
		t.Errorf("grand cru as village: %d", r.Code)
	}
	var c ClimatResponse
	json.Unmarshal(body(t, get(t, h, "/api/climat/bonnes-mares", true)), &c)
	if c.Etymology == nil || c.Etymology.Text != "유래" {
		t.Errorf("etymology: %+v", c.Etymology)
	}
}

func TestStoriesEmpty(t *testing.T) {
	s := openReal(t)
	if err := s.LoadContent(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	for _, p := range []string{"/api/tour", "/api/history"} {
		if b := strings.TrimSpace(string(body(t, get(t, h, p, true)))); b != "[]" {
			t.Errorf("%s: %s", p, b)
		}
	}
}

func TestStoriesRejectBadContent(t *testing.T) {
	cases := map[string]map[string]string{
		"unknown climat": {"tour.json": `[{"climat_id":"nope","text_ko":"a","sources":` + src + `}]`},
		"no source":      {"villages.json": `[{"climat_id":"vosne-romanee","text_ko":"a","sources":[]}]`},
		"history climat": {"history.json": `[{"year":1,"title_ko":"a","climat_ids":["nope"],"sources":` + src + `}]`},
	}
	for name, files := range cases {
		s := openReal(t)
		if err := s.LoadContent(writeStories(t, files)); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
