package server

import (
	"fmt"
	"net/http"
	"net/url"
	"path/filepath"
	"sort"
	"time"
)

// Written content (content/{villages,tour,history,etymology}.json): short
// Korean texts, each with the pages it was taken from.

// Story is a sourced text attached to one climat (village card, tour stop,
// name etymology).
type Story struct {
	ClimatID string   `json:"climat_id"`
	Text     string   `json:"text_ko"`
	Sources  []Source `json:"sources"`
}

// RegionalStop has its own camera and text, not a reference to a Burgundy climat.
type RegionalStop struct {
	Title   map[string]string `json:"title"`
	Text    map[string]string `json:"text"`
	LookAt  LookAt            `json:"look_at"`
	Credit  string            `json:"credit"`
	Sources []Source          `json:"sources"`
}

type LookAt struct {
	Longitude float64 `json:"longitude"`
	Latitude  float64 `json:"latitude"`
	Range     float64 `json:"range"`
	Tilt      float64 `json:"tilt"`
	Heading   float64 `json:"heading"`
}

func (s RegionalStop) validate() error {
	for _, lang := range []string{"ko", "en", "ja"} {
		if s.Title[lang] == "" || s.Text[lang] == "" {
			return fmt.Errorf("missing %s title or text", lang)
		}
	}
	a := s.LookAt
	if a.Longitude < -180 || a.Longitude > 180 || a.Latitude < -85 || a.Latitude > 85 || a.Range <= 0 || a.Tilt < 0 || a.Tilt > 90 || a.Heading < -360 || a.Heading > 360 {
		return fmt.Errorf("invalid LookAt")
	}
	if s.Credit == "" || len(s.Sources) == 0 {
		return fmt.Errorf("missing credit or sources")
	}
	for _, source := range s.Sources {
		u, err := url.Parse(source.URL)
		_, dateErr := time.Parse(time.DateOnly, source.Accessed)
		if err != nil || u.Scheme != "https" || u.Host == "" || dateErr != nil || (source.Type != "official" && source.Type != "secondary") {
			return fmt.Errorf("invalid tour source")
		}
	}
	return nil
}

// Event is one entry of the history timeline.
type Event struct {
	Year      int      `json:"year"`
	YearLabel string   `json:"year_label"`
	Title     string   `json:"title_ko"`
	Text      string   `json:"text_ko"`
	ClimatIDs []string `json:"climat_ids"`
	Sources   []Source `json:"sources"`
}

// TourStop is a tour stop with the climat's name and centre for the map.
type TourStop struct {
	Story
	Name   string     `json:"name"`
	Center [2]float64 `json:"center"`
	BBox   [4]float64 `json:"bbox"`
}

// VillageCard is /api/village/{id}.
type VillageCard struct {
	ID       string          `json:"id"`
	Name     string          `json:"name"`
	Style    *Story          `json:"style,omitempty"`
	Grands   []Brief         `json:"grands"`
	Premiers int             `json:"premiers"`
	Lieux    int             `json:"lieux"`
	Domaines []ProducerBrief `json:"domaines"`
	ElevMin  float64         `json:"elev_min"`
	ElevMax  float64         `json:"elev_max"`
	BBox     [4]float64      `json:"bbox"`
}

type stories struct {
	villages      map[string]*Story
	etymology     map[string]*Story
	tour          []TourStop
	regionalTours map[string][]RegionalStop
	history       []Event
}

// loadStories reads the story files; missing files are skipped and an
// unknown climat id or an unsourced text is an error.
func (s *Server) loadStories(dir string, c *content) error {
	st := stories{villages: map[string]*Story{}, etymology: map[string]*Story{}}
	check := func(file string, x Story) error {
		if _, ok := s.byID[x.ClimatID]; !ok {
			return fmt.Errorf("%s: unknown climat %q", file, x.ClimatID)
		}
		if x.Text == "" || len(x.Sources) == 0 {
			return fmt.Errorf("%s: %s has no text or no source", file, x.ClimatID)
		}
		return nil
	}
	for file, into := range map[string]map[string]*Story{"villages.json": st.villages, "etymology.json": st.etymology} {
		var list []Story
		if _, err := readContent(filepath.Join(dir, file), &list); err != nil {
			return err
		}
		for i := range list {
			if err := check(file, list[i]); err != nil {
				return err
			}
			into[list[i].ClimatID] = &list[i]
		}
	}
	var tour []Story
	if _, err := readContent(filepath.Join(dir, "tour.json"), &tour); err != nil {
		return err
	}
	for _, x := range tour {
		if err := check("tour.json", x); err != nil {
			return err
		}
		e := s.byID[x.ClimatID]
		st.tour = append(st.tour, TourStop{Story: x, Name: e.Name, Center: e.Center, BBox: e.BBox})
	}
	if _, err := readContent(filepath.Join(dir, "regional-tours.json"), &st.regionalTours); err != nil {
		return err
	}
	for region, stops := range st.regionalTours {
		for i, stop := range stops {
			if err := stop.validate(); err != nil {
				return fmt.Errorf("regional-tours.json: %s stop %d: %w", region, i+1, err)
			}
		}
	}
	if _, err := readContent(filepath.Join(dir, "history.json"), &st.history); err != nil {
		return err
	}
	for _, ev := range st.history {
		if ev.Title == "" || len(ev.Sources) == 0 {
			return fmt.Errorf("history.json: %d %q has no title or no source", ev.Year, ev.Title)
		}
		for _, id := range ev.ClimatIDs {
			if _, ok := s.byID[id]; !ok {
				return fmt.Errorf("history.json: %d: unknown climat %q", ev.Year, id)
			}
		}
	}
	sort.SliceStable(st.history, func(i, j int) bool { return st.history[i].Year < st.history[j].Year })
	c.stories = st
	return nil
}

func (s *Server) handleTour(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=300")
	if region := r.URL.Query().Get("region"); region != "" {
		writeJSON(w, r, nonNil(s.content.stories.regionalTours[region]))
		return
	}
	writeJSON(w, r, nonNil(s.content.stories.tour))
}

func (s *Server) handleHistory(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, nonNil(s.content.stories.history))
}

func nonNil[T any](v []T) []T {
	if v == nil {
		return []T{}
	}
	return v
}

// handleVillage: the village AOC with its climats, counted from the data,
// plus the written style card when there is one.
func (s *Server) handleVillage(w http.ResponseWriter, r *http.Request) {
	e, ok := s.byID[r.PathValue("id")]
	if !ok || e.Grade != "village" {
		http.Error(w, "unknown village", http.StatusNotFound)
		return
	}
	v := VillageCard{ID: e.ID, Name: e.Name, Style: s.content.stories.villages[e.ID],
		Grands: []Brief{}, Domaines: []ProducerBrief{}, ElevMin: e.ElevMin, ElevMax: e.ElevMax, BBox: e.BBox}
	for i := range s.index.Entries {
		x := &s.index.Entries[i]
		if x.Village != e.Name || x.ID == e.ID || x.Kind == "aggregate" {
			continue
		}
		switch x.Grade {
		case "grand":
			v.Grands = append(v.Grands, Brief{x.ID, x.Name, x.Grade})
		case "premier":
			v.Premiers++
		}
	}
	v.Lieux = len(s.villageLieux(e.ID))
	for _, p := range s.content.producers {
		if p.Region == "burgundy" && sameVillage(p.Village, e.Name) {
			v.Domaines = append(v.Domaines, s.content.views[p.ID].brief())
		}
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, v)
}
