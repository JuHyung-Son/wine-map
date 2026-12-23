package server

import (
	"bytes"
	"encoding/json"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/protomaps/go-pmtiles/pmtiles"

	"winemap/internal/aoc"
	"winemap/internal/tiles"
)

func franceTestServer(t *testing.T) *Server {
	t.Helper()
	s := &Server{ext: extras{archives: map[string]*tiles.Reader{}, archiveAttrs: map[string]string{}}}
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
		{"Saumur Puy-Notre-Dame", "loire-saumur-puy-notre-dame", "loire", false},
		{"Bergerac", "bergerac", "sud-ouest", true},
		{"Côtes de Bergerac", "cotes-de-bergerac", "sud-ouest", true},
		{"Gaillac", "gaillac", "sud-ouest", true},
		{"Gaillac premières côtes", "gaillac-premieres-cotes", "sud-ouest", true},
		{"Fronton", "fronton", "sud-ouest", true},
		{"Rivesaltes", "rivesaltes", "roussillon", true},
		{"Muscat de Rivesaltes", "muscat-de-rivesaltes", "roussillon", true},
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

func withoutFranceEntries(index franceIndex, ids ...string) franceIndex {
	drop := map[string]bool{}
	for _, id := range ids {
		drop[id] = true
	}
	for i, region := range index.Regions {
		kept := region.Entries[:0]
		for _, entry := range region.Entries {
			if !drop[entry.ID] {
				kept = append(kept, entry)
			}
		}
		index.Regions[i].Entries = kept
	}
	return index
}

func loadFranceLogged(t *testing.T, index franceIndex) (*Server, string, error) {
	t.Helper()
	var buf bytes.Buffer
	log.SetOutput(&buf)
	t.Cleanup(func() { log.SetOutput(os.Stderr) })
	dir := t.TempDir()
	writeFranceIndex(t, dir, index)
	writeFranceArchive(t, dir, index.SourceFile)
	server := franceTestServer(t)
	err := server.loadFrance(dir)
	return server, buf.String(), err
}

func TestFranceCodeBeforeData(t *testing.T) {
	pending := []string{
		"corbieres", "minervois", "saint-chinian", "saint-chinian-berlou", "saint-chinian-roquebrun",
		"faugeres", "fitou", "la-clape", "picpoul-de-pinet", "limoux", "cabardes", "malepere",
		"bergerac", "cotes-de-bergerac", "gaillac", "gaillac-premieres-cotes", "fronton", "rivesaltes", "muscat-de-rivesaltes",
	}
	server, logged, err := loadFranceLogged(t, withoutFranceEntries(franceFixture(t), pending...))
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range pending {
		entry := server.france.places[id]
		if entry.ID != id || entry.BBox != nil || entry.Center != nil || entry.BoundaryRows != 0 {
			t.Fatalf("%s still has a boundary: %+v", id, entry)
		}
		if !strings.Contains(logged, id) {
			t.Errorf("warning log omitted %s: %s", id, logged)
		}
	}
	if !strings.Contains(logged, "warning: france.json has no boundary yet") {
		t.Fatalf("missing boundary warning: %s", logged)
	}
	kept := server.france.places["pic-saint-loup"]
	if kept.BBox == nil || kept.BoundaryRows == 0 {
		t.Fatal("an existing appellation lost its boundary")
	}
	body := franceAPI(t, server)
	if !bytes.Contains(body, []byte(`"name":"Corbières"`)) || !bytes.Contains(body, []byte(`"id":"corbieres"`)) {
		t.Fatalf("pending appellation missing from the list: %s", body)
	}
}

func TestFranceDataWithNewCode(t *testing.T) {
	server, logged, err := loadFranceLogged(t, franceFixture(t))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(logged, "no boundary yet") {
		t.Fatalf("complete archive warned about a missing boundary: %s", logged)
	}
	for id := range franceBoundaryPending {
		entry := server.france.places[id]
		if entry.BBox == nil || entry.BoundaryRows == 0 {
			t.Fatalf("%s has no boundary in the new archive", id)
		}
	}
}

func TestFranceRejectsRealMismatches(t *testing.T) {
	for _, kind := range []string{"dropped existing", "unknown entry", "renamed pending", "changed selector"} {
		t.Run(kind, func(t *testing.T) {
			index := franceFixture(t)
			switch kind {
			case "dropped existing":
				index = withoutFranceEntries(index, "pic-saint-loup")
			case "unknown entry":
				for i, region := range index.Regions {
					if region.ID != "languedoc" {
						continue
					}
					extra := region.Entries[0]
					extra.ID = "not-a-real-aoc"
					extra.Name = "Not a real AOC"
					index.Regions[i].Entries = append(region.Entries, extra)
				}
			case "renamed pending":
				for i, region := range index.Regions {
					for j, entry := range region.Entries {
						if entry.ID == "corbieres" {
							index.Regions[i].Entries[j].Name = "Corbieres old"
						}
					}
				}
			case "changed selector":
				for i, region := range index.Regions {
					for j, entry := range region.Entries {
						if entry.ID == "limoux" {
							index.Regions[i].Entries[j].INAOIDs = []string{"1291"}
						}
					}
				}
			}
			if _, _, err := loadFranceLogged(t, index); err == nil {
				t.Fatal("accepted a real mismatch")
			}
		})
	}
}

func franceAPI(t *testing.T, server *Server) []byte {
	t.Helper()
	rec := httptest.NewRecorder()
	server.Handler().ServeHTTP(rec, httptest.NewRequest("GET", "/api/france", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/api/france: %d %s", rec.Code, rec.Body)
	}
	return rec.Body.Bytes()
}
