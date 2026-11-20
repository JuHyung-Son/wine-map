package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/tiles"
)

func franceTestServer(t *testing.T) *Server {
	t.Helper()
	s := &Server{ext: extras{vectors: map[string]*tiles.Reader{}, vectorAttrs: map[string]string{}}}
	t.Cleanup(s.closeExtras)
	return s
}

func franceFixture(t *testing.T) franceIndex {
	t.Helper()
	catalog, err := aoc.FranceCatalog()
	if err != nil {
		t.Fatal(err)
	}
	index := franceIndex{Source: aoc.FranceBoundarySource, SourceFile: "fixture", License: "Licence Ouverte"}
	for _, r := range catalog {
		reg := franceRegion{ID: r.ID, Name: r.Name, SourceURL: r.SourceURL}
		for _, e := range r.Entries {
			out := franceEntry{FranceEntry: e, Region: r.ID}
			if len(e.INAOIDs) > 0 {
				out.BoundaryRows = 1
				out.BBox, out.Center = &[4]float64{7, 48, 7.02, 48.02}, &[2]float64{7.01, 48.01}
			}
			reg.Entries = append(reg.Entries, out)
		}
		index.Regions = append(index.Regions, reg)
	}
	return index
}

func writeFranceIndex(t *testing.T, dir string, index franceIndex) {
	t.Helper()
	raw, err := json.Marshal(index)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "france.json"), raw, 0o600); err != nil {
		t.Fatal(err)
	}
}

func writeFranceArchive(t *testing.T, dir, source string) {
	t.Helper()
	w, err := tiles.NewWriter(dir, pmtiles.Mvt, pmtiles.Gzip)
	if err != nil {
		t.Fatal(err)
	}
	w.Metadata = map[string]interface{}{"name": "france", "attribution": franceAttribution(source)}
	if err := w.Add(tiles.Tile{Z: 6, X: 33, Y: 22}, []byte{0x1f, 0x8b}); err != nil {
		t.Fatal(err)
	}
	if err := w.Finish(filepath.Join(dir, "france.pmtiles")); err != nil {
		t.Fatal(err)
	}
}

func TestFranceHTTP(t *testing.T) {
	dir := t.TempDir()
	index := franceFixture(t)
	writeFranceIndex(t, dir, index)
	writeFranceArchive(t, dir, index.SourceFile)
	s := franceTestServer(t)
	if err := s.loadFrance(dir); err != nil {
		t.Fatal(err)
	}
	h := s.Handler()
	for _, tc := range []struct {
		path   string
		status int
	}{
		{"/api/france", http.StatusOK},
		{"/api/wines?place=fr:cassis", http.StatusOK},
		{"/api/wines?place=fr:unknown", http.StatusNotFound},
		{"/tiles/france/6/33/22.mvt", http.StatusOK},
		{"/tiles/france/6/0/0.mvt", http.StatusNoContent},
		{"/tiles/france/6/90/3.mvt", http.StatusBadRequest},
		{"/tiles/france/tile.json", http.StatusOK},
	} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", tc.path, nil))
		if rec.Code != tc.status {
			t.Fatalf("%s: %d want %d: %s", tc.path, rec.Code, tc.status, rec.Body)
		}
		if tc.path == "/tiles/france/6/33/22.mvt" &&
			(rec.Header().Get("Content-Encoding") != "gzip" || !bytes.Equal(rec.Body.Bytes(), []byte{0x1f, 0x8b})) {
			t.Fatal("tile must be served without changing its compression")
		}
	}
	for _, tc := range []struct {
		query, id, region string
		boundary          bool
	}{
		{"Cassis", "cassis", "provence", false},
		{"Schlossberg", "alsace-grand-cru-schlossberg", "alsace", true},
		{"Alsace Grand Cru Schlossberg", "alsace-grand-cru-schlossberg", "alsace", true},
		{"알자스", "alsace-aoc", "alsace", true},
		{"アルザス", "alsace-aoc", "alsace", true},
	} {
		if !slices.ContainsFunc(s.Search(tc.query, 200), func(result Result) bool {
			return result.ID == tc.id && result.Type == "fr" && result.Region == tc.region && (result.BBox != nil) == tc.boundary
		}) {
			t.Errorf("%q: missing %s result", tc.query, tc.id)
		}
	}
}

func TestFranceWithoutOptionalMap(t *testing.T) {
	s := franceTestServer(t)
	if err := s.loadFrance(t.TempDir()); err != nil {
		t.Fatal(err)
	}
	res := httptest.NewRecorder()
	s.Handler().ServeHTTP(res, httptest.NewRequest("GET", "/api/france", nil))
	if res.Code != 200 || !bytes.Contains(res.Body.Bytes(), []byte(`"regions":[]`)) {
		t.Fatal(res.Body.String())
	}
	if results := s.Search("Cassis", 10); len(results) != 0 {
		t.Fatalf("optional map entries unexpectedly searchable: %#v", results)
	}
	res = httptest.NewRecorder()
	s.Handler().ServeHTTP(res, httptest.NewRequest("GET", "/tiles/france/6/33/22.mvt", nil))
	if res.Code != http.StatusNotFound {
		t.Fatalf("absent archive: got %d", res.Code)
	}
	p := Producer{ID: "fixture", Region: "provence", Kind: "domaine", Name: "Fixture", Sources: []string{"https://example.test"},
		Wines: []Wine{{ID: "fixture-wine", Name: "Fixture wine", Colour: "blanc", Appellation: "fr:cassis"}}}
	w, err := s.buildWines([]Producer{p})
	if err != nil {
		t.Fatal(err)
	}
	place := w.wineByID["fixture-wine"].Appellation
	if place == nil || place.Region != "provence" || place.BBox != nil || place.Point != nil || len(w.byPlace["fr:cassis"]) != 1 {
		t.Fatalf("bad fallback wine/place links: %+v", place)
	}
	p.Region = "rhone"
	if _, err := s.buildWines([]Producer{p}); err == nil {
		t.Fatal("accepted an unverified cross-region wine association")
	}
}

func TestFranceValidation(t *testing.T) {
	for _, kind := range []string{"missing archive", "missing index", "wrong version", "stale rendered name", "invented boundary", "duplicate region"} {
		t.Run(kind, func(t *testing.T) {
			dir := t.TempDir()
			index := franceFixture(t)
			source := index.SourceFile
			switch kind {
			case "wrong version":
				source = "different"
			case "stale rendered name":
				index.Regions[0].Entries[0].Name += " Old"
			case "invented boundary":
				for i, r := range index.Regions {
					for j, e := range r.Entries {
						if e.ID == "cassis" {
							index.Regions[i].Entries[j].BBox = &[4]float64{5, 43, 6, 44}
						}
					}
				}
			case "duplicate region":
				index.Regions[1] = index.Regions[0]
			}
			if kind != "missing index" {
				writeFranceIndex(t, dir, index)
			}
			if kind != "missing archive" {
				writeFranceArchive(t, dir, source)
			}
			if err := franceTestServer(t).loadFrance(dir); err == nil {
				t.Fatal("accepted invalid map assets")
			}
		})
	}
}
