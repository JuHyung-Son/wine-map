package server

import (
	"encoding/json"
	"fmt"
	"github.com/paulmach/orb"
	"net/http"
	"path/filepath"
	"strings"

	"winemap/internal/aoc"
)

func (s *Server) loadRhone(dir string) error {
	var data aoc.RhoneIndex
	ok, _, err := readOptionalJSON(filepath.Join(dir, "rhone.json"), &data)
	if err != nil || !ok {
		return err
	}
	if s.ext.archives["rhone"] == nil {
		return fmt.Errorf("rhone.json requires rhone.pmtiles")
	}
	if err := validateRhoneOutlines(&data); err != nil {
		return err
	}
	s.ext.rhByID = map[string]*aoc.RhoneEntry{}
	for i := range data.Entries {
		e := &data.Entries[i]
		if e.ID == "" || e.Name == "" || e.SourceURL == "" || s.ext.rhByID[e.ID] != nil {
			return fmt.Errorf("invalid Rhône entry %q", e.ID)
		}
		s.ext.rhByID[e.ID] = e
	}
	for i := range data.LieuxDits {
		e := &data.LieuxDits[i]
		if e.ID == "" || e.Category != "lieudit" || e.BBox == nil || s.ext.rhByID[e.ID] != nil || s.ext.rhByID[e.Parent] == nil {
			return fmt.Errorf("invalid Rhône lieu-dit %q", e.ID)
		}
		s.ext.rhByID[e.ID] = e
	}
	if len(data.LieuxDits) > 0 && s.ext.archives["rhone-lieuxdits"] == nil {
		return fmt.Errorf("rhône lieux-dits require vector archive")
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return err
	}
	s.ext.rh = &data
	s.ext.rhoneGz = gz(raw)
	return nil
}

func (s *Server) handleRhone(w http.ResponseWriter, r *http.Request) { serveGz(w, r, s.ext.rhoneGz) }

func (s *Server) searchRhone(nq, fq string) []Result {
	var out []Result
	if s.ext.rh == nil {
		return out
	}
	for _, e := range s.ext.rhByID {
		score := 0.0
		if nq != "" {
			score = max(latinScore(normalize(e.Name), nq), latinScore(normalize(e.Official), nq))
		} else if fq != "" {
			score = latinScore(koFold(e.Ko), fq)
		}
		if score <= 0 {
			continue
		}
		// Prefer an appellation over an equally matching cadastral road/name.
		if e.Category == "lieudit" {
			score -= 5
		}
		note := ""
		if e.Category == "lieudit" {
			note = strings.Join(e.Communes, ", ")
		}
		if e.BBox == nil {
			note = "필지 경계 미제공"
		}
		out = append(out, Result{ID: e.ID, Name: e.Name, Ko: e.Ko, Region: "rhone", Type: "rh", Category: e.Category, Score: score, Note: note, BBox: e.BBox})
	}
	return out
}

func (s *Server) handleRhoneDetail(w http.ResponseWriter, r *http.Request) {
	e := s.ext.rhByID[r.PathValue("id")]
	if e == nil {
		http.NotFound(w, r)
		return
	}
	var geol []GeolBrief
	if s.ext.geology != nil {
		geol = s.geologyOf(s.ext.geology.Climats[e.ID])
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, map[string]interface{}{"entry": e, "geol": geol})
}

// Reject incomplete data migrations rather than silently dropping Rhône selection boundaries.
func validateRhoneOutlines(data *aoc.RhoneIndex) error {
	if data.Outlines == nil {
		return fmt.Errorf("missing Rhône display outlines: run uv run scripts/build_rhone_outlines.py after rebuilding rhone.json")
	}
	expected := map[string]bool{}
	for _, entry := range data.Entries {
		if entry.BBox != nil {
			expected[entry.ID] = true
		}
	}
	seen := map[string]bool{}
	for _, feature := range data.Outlines.Features {
		if feature == nil {
			return fmt.Errorf("missing Rhône display outline")
		}
		id, _ := feature.Properties["id"].(string)
		line, ok := feature.Geometry.(orb.LineString)
		url, _ := feature.Properties["source_url"].(string)
		if !expected[id] || seen[id] || !ok || len(line) < 4 || line[0] != line[len(line)-1] ||
			feature.Properties["approx"] != true || feature.Properties["meaning"] != "display-summary" || url == "" {
			return fmt.Errorf("invalid Rhône display outline %q", id)
		}
		seen[id] = true
	}
	if len(seen) != len(expected) {
		return fmt.Errorf("missing Rhône display outlines: %d of %d", len(seen), len(expected))
	}
	return nil
}
