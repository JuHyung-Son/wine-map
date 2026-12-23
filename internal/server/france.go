package server

import (
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/tiles"
)

// franceBoundaryPending lists additions that may precede a rebuilt archive.
// All other missing or unknown entries still fail validation.
var franceBoundaryPending = map[string]bool{
	"corbieres": true, "minervois": true, "saint-chinian": true,
	"saint-chinian-berlou": true, "saint-chinian-roquebrun": true,
	"faugeres": true, "fitou": true, "la-clape": true, "picpoul-de-pinet": true,
	"limoux": true, "cabardes": true, "malepere": true,
	"bergerac": true, "cotes-de-bergerac": true, "gaillac": true, "gaillac-premieres-cotes": true, "fronton": true,
	"rivesaltes": true, "muscat-de-rivesaltes": true,
}

type franceEntry struct {
	aoc.FranceEntry
	Region       string      `json:"region"`
	BoundaryRows int         `json:"boundary_rows"`
	BBox         *[4]float64 `json:"bbox,omitempty"`
	Center       *[2]float64 `json:"center,omitempty"`
}

type franceRegion struct {
	ID        string         `json:"id"`
	Name      aoc.FranceText `json:"name"`
	SourceURL string         `json:"source_url"`
	Entries   []franceEntry  `json:"entries"`
}

type franceIndex struct {
	Source     string         `json:"source"`
	SourceFile string         `json:"source_file"`
	License    string         `json:"license"`
	Regions    []franceRegion `json:"regions"`
}

type franceData struct {
	index   franceIndex
	regions map[string]aoc.FranceRegion
	places  map[string]franceEntry
}

func (s *Server) loadFrance(dir string) error {
	catalog, err := aoc.FranceCatalog()
	if err != nil {
		return err
	}
	f := franceData{
		index:   franceIndex{Regions: []franceRegion{}},
		regions: map[string]aoc.FranceRegion{}, places: map[string]franceEntry{},
	}
	for _, region := range catalog {
		f.regions[region.ID] = region
		for _, entry := range region.Entries {
			f.places[entry.ID] = franceEntry{FranceEntry: entry, Region: region.ID}
		}
	}
	// The embedded names allow sourced wine content to load ahead of the optional map.
	indexFile := filepath.Join(dir, "france.json")
	tileFile := filepath.Join(dir, "france.pmtiles")
	var built franceIndex
	hasIndex, err := readContent(indexFile, &built)
	if err != nil {
		return err
	}
	_, tileErr := os.Stat(tileFile)
	if tileErr != nil && !errors.Is(tileErr, os.ErrNotExist) {
		return tileErr
	}
	if hasIndex != (tileErr == nil) {
		return fmt.Errorf("france.json and france.pmtiles must be installed together")
	}
	if !hasIndex {
		s.france = f
		return nil
	}
	if built.Source != aoc.FranceBoundarySource || built.License != "Licence Ouverte" ||
		built.SourceFile == "" || built.SourceFile != filepath.Base(built.SourceFile) ||
		len(built.Regions) != len(catalog) {
		return fmt.Errorf("france.json: invalid source or region count")
	}
	f.index.Source, f.index.SourceFile, f.index.License = built.Source, built.SourceFile, built.License
	seenRegions := map[string]bool{}
	var pendingMissing, unexpectedMissing []string
	for _, region := range built.Regions {
		trusted := f.regions[region.ID]
		if trusted.ID == "" || seenRegions[region.ID] {
			return fmt.Errorf("france.json: invalid region %q", region.ID)
		}
		seenRegions[region.ID] = true
		indexed := map[string]franceEntry{}
		for _, entry := range region.Entries {
			if _, dup := indexed[entry.ID]; dup {
				return fmt.Errorf("france.json: invalid appellation or boundary %q", entry.ID)
			}
			indexed[entry.ID] = entry
		}
		served := franceRegion{ID: trusted.ID, Name: trusted.Name, SourceURL: trusted.SourceURL}
		for _, expected := range trusted.Entries {
			entry, ok := indexed[expected.ID]
			if !ok {
				if franceBoundaryPending[expected.ID] {
					pendingMissing = append(pendingMissing, expected.ID)
				} else {
					unexpectedMissing = append(unexpectedMissing, expected.ID)
				}
				served.Entries = append(served.Entries, franceEntry{FranceEntry: expected, Region: region.ID})
				continue
			}
			delete(indexed, expected.ID)
			if entry.Region != region.ID || entry.Name != expected.Name || entry.Kind != expected.Kind ||
				entry.INAODenom != expected.INAODenom || !slices.Equal(entry.INAOIDs, expected.INAOIDs) ||
				!validFranceBoundary(entry, len(expected.INAOIDs) > 0) {
				return fmt.Errorf("france.json: invalid appellation or boundary %q", entry.ID)
			}
			entry.FranceEntry = expected
			served.Entries = append(served.Entries, entry)
			f.places[entry.ID] = entry
		}
		if len(indexed) > 0 {
			extra := make([]string, 0, len(indexed))
			for id := range indexed {
				extra = append(extra, id)
			}
			slices.Sort(extra)
			return fmt.Errorf("france.json: unknown appellation %s", strings.Join(extra, ", "))
		}
		f.index.Regions = append(f.index.Regions, served)
	}
	if len(seenRegions) != len(catalog) {
		return fmt.Errorf("france.json: invalid source or region count")
	}
	if len(unexpectedMissing) > 0 {
		slices.Sort(unexpectedMissing)
		return fmt.Errorf("france.json: missing appellation %s", strings.Join(unexpectedMissing, ", "))
	}
	if len(pendingMissing) > 0 {
		slices.Sort(pendingMissing)
		log.Printf("warning: france.json has no boundary yet for %s", strings.Join(pendingMissing, ", "))
	}
	rd, err := tiles.OpenReader(tileFile)
	if err != nil {
		return fmt.Errorf("france.pmtiles: %w", err)
	}
	md, err := rd.Metadata()
	if err != nil || rd.Header.TileType != pmtiles.Mvt || rd.Header.TileCompression != pmtiles.Gzip ||
		md["name"] != "france" || md["attribution"] != franceAttribution(built.SourceFile) {
		rd.Close()
		return fmt.Errorf("france.pmtiles: invalid vector archive or source version")
	}
	s.ext.archives["france"], s.ext.archiveAttrs["france"] = rd, franceAttribution(built.SourceFile)
	s.france = f
	return nil
}

func franceAttribution(sourceFile string) string {
	return "INAO (Licence Ouverte; reference boundaries) – " + sourceFile
}

func validFranceBoundary(e franceEntry, hasBoundary bool) bool {
	if !hasBoundary {
		return e.BoundaryRows == 0 && e.BBox == nil && e.Center == nil
	}
	if e.BoundaryRows <= 0 || e.BBox == nil || e.Center == nil {
		return false
	}
	b, c := *e.BBox, *e.Center
	return b[0] >= -6 && b[1] >= 41 && b[2] <= 10 && b[3] <= 52 && b[0] < b[2] && b[1] < b[3] &&
		b[0] <= c[0] && c[0] <= b[2] && b[1] <= c[1] && c[1] <= b[3]
}

func (s *Server) handleFrance(w http.ResponseWriter, r *http.Request) {
	index := s.france.index
	index.Regions = nonNil(index.Regions)
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, index)
}

func (s *Server) searchFrance(nq, fq string) []Result {
	if nq == "" && fq == "" {
		return nil
	}
	var out []Result
	for _, region := range s.france.index.Regions {
		regionScore := 0.0
		if fq != "" {
			regionScore = latinScore(koFold(region.Name.Ko), fq)
		} else {
			regionScore = max(latinScore(normalize(region.Name.En), nq), latinScore(normalize(region.Name.Ja), nq))
		}
		for _, entry := range region.Entries {
			sc := regionScore - 30
			if nq != "" {
				name := normalize(entry.Name)
				sc = max(sc, wordsScore(name, nq))
				// Short Grand Cru names ("Schlossberg") remain easy to find.
				if short, ok := strings.CutPrefix(name, "alsace grand cru "); ok {
					sc = max(sc, wordsScore(short, nq)-1)
				}
			}
			if sc > 0 {
				out = append(out, Result{ID: entry.ID, Name: entry.Name, Type: "fr", Category: entry.Kind,
					Region: entry.Region, Village: region.Name.Ko, BBox: entry.BBox, Score: sc})
			}
		}
	}
	return out
}
