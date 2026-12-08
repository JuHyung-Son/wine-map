package server

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/geojson"
)

func prioratFixture(t *testing.T, invalid bool) string {
	t.Helper()
	d := prioratData{Accessed: "2026-10-21", SourceURL: "https://gis2.moval.es/doqpriorat/visor/", Usage: "user-approved", Boundaries: geojson.NewFeatureCollection()}
	for i := 0; i < 481; i++ {
		e := PrioratPlace{ID: fmt.Sprintf("priorat-village-%d", i), Name: fmt.Sprintf("Village %d", i), Kind: "village"}
		if i >= 12 {
			e.ID = fmt.Sprintf("priorat-paratge-%d", i)
			e.Name = fmt.Sprintf("Paratge %d", i)
			e.Kind = "paratge"
		}
		f := geojson.NewFeature(orb.Polygon{{{.8, 41.2}, {.81, 41.2}, {.81, 41.21}, {.8, 41.2}}})
		f.Properties["id"], f.Properties["name"], f.Properties["kind"] = e.ID, e.Name, e.Kind
		d.Entries = append(d.Entries, e)
		d.Boundaries.Append(f)
	}
	if invalid {
		d.Boundaries.Features[0].Properties["id"] = "different"
	}
	dir := t.TempDir()
	raw, err := json.Marshal(d)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "priorat.json"), raw, 0600); err != nil {
		t.Fatal(err)
	}
	return dir
}
func TestPriorat(t *testing.T) {
	s := &Server{}
	if err := s.loadPriorat(t.TempDir()); err != nil || s.priorat != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	s.handlePriorat(w, httptest.NewRequest("GET", "/api/priorat", nil))
	if w.Code != 404 {
		t.Fatal(w.Code)
	}
	if err := s.loadPriorat(prioratFixture(t, false)); err != nil {
		t.Fatal(err)
	}
	if got := s.searchPriorat("village 0", ""); len(got) != 1 || got[0].Type != "priorat" {
		t.Fatal(got)
	}
	if got := s.searchPriorat("", koFold("프리오랏")); len(got) != 12 {
		t.Fatal(got)
	}
	if got := s.searchPriorat("", koFold("미등록지역")); len(got) != 0 {
		t.Fatal(got)
	}
	p, err := s.resolvePlace("priorat:priorat-village-0")
	if err != nil || p.Region != "priorat" || p.BBox == nil || p.BBox[0] != .8 {
		t.Fatal(p, err)
	}
	w = httptest.NewRecorder()
	s.handlePriorat(w, httptest.NewRequest("GET", "/api/priorat", nil))
	if w.Code != 200 {
		t.Fatal(w.Code)
	}
	if err := (&Server{}).loadPriorat(prioratFixture(t, true)); err == nil {
		t.Fatal("accepted mismatched geometry identity")
	}
}

func TestPrioratParcelsUseSharedViewport(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "us-vineyards"), 0755); err != nil {
		t.Fatal(err)
	}
	fc := geojson.NewFeatureCollection()
	fc.ExtraMembers = geojson.Properties{"usage": "user-approved"}
	f := geojson.NewFeature(orb.Polygon{{{.8, 41.2}, {.81, 41.2}, {.81, 41.21}, {.8, 41.2}}})
	f.Properties = geojson.Properties{"id": "priorat-parcel-1", "name": "", "region": "priorat", "source": "doq-priorat", "source_url": "https://gis2.moval.es/doqpriorat/visor/"}
	fc.Append(f)
	path := filepath.Join(dir, "us-vineyards", "priorat.geojson")
	write := func() {
		raw, _ := json.Marshal(fc)
		if err := os.WriteFile(path, raw, 0600); err != nil {
			t.Fatal(err)
		}
	}
	write()
	s := &Server{}
	if err := s.loadUSVineyards(dir); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		bbox  string
		count int
	}{{".79,41.19,.82,41.22", 1}, {"-123,44,-122,45", 0}, {"NaN,41,.82,42", -1}} {
		w := httptest.NewRecorder()
		s.handleUSVineyardViewport(w, httptest.NewRequest("GET", "/api/us-vineyards?bbox="+tc.bbox, nil))
		if tc.count < 0 {
			if w.Code != 400 {
				t.Fatal(w.Code)
			}
			continue
		}
		var got geojson.FeatureCollection
		if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
			t.Fatal(err)
		}
		if len(got.Features) != tc.count {
			t.Fatal(len(got.Features), tc)
		}
	}
	fc.ExtraMembers["usage"] = "unknown"
	write()
	if err := s.loadUSVineyards(dir); err == nil {
		t.Fatal("accepted unapproved source")
	}
}

func TestPrioratClassification(t *testing.T) {
	// Pipeline output is gitignored. Other build tests skip when it is absent
	// so a clean checkout (CI) does not panic on a nil catalog.
	if _, err := os.Stat(filepath.Join(buildDir, "priorat.json")); os.IsNotExist(err) {
		t.Skip("no build output; run the pipeline first")
	}
	s := &Server{}
	if err := s.loadPriorat(buildDir); err != nil {
		t.Fatal(err)
	}
	if s.priorat == nil || s.priorat.Boundaries == nil {
		t.Fatal("priorat data missing")
	}
	if len(s.priorat.Entries) != 488 || len(s.priorat.Boundaries.Features) != 569 {
		t.Fatal("classification missing")
	}
	counts := map[int]int{}
	for _, e := range s.priorat.Entries {
		counts[e.Level]++
	}
	for level, want := range map[int]int{1: 1, 2: 12, 3: 469, 4: 3, 5: 3} {
		if counts[level] != want {
			t.Fatal(level, counts)
		}
	}
	lines := 0
	for _, f := range s.priorat.Boundaries.Features {
		if _, ok := f.Geometry.(orb.MultiLineString); ok {
			lines++
		}
	}
	if lines != 20 {
		t.Fatal("invalid source polygons must be outline-only", lines)
	}
	if len(s.searchPriorat("coma blanca", "")) == 0 {
		t.Fatal("classified vineyard not searchable")
	}
	for _, name := range []string{"limits.png", "exclusion_zone.png", "../display.json"} {
		req := httptest.NewRequest("GET", "/api/priorat-raster/test", nil)
		req.SetPathValue("name", name)
		w := httptest.NewRecorder()
		s.handlePrioratRaster(w, req)
		want := 200
		if name == "../display.json" {
			want = 404
		}
		if w.Code != want {
			t.Fatal(name, w.Code)
		}
	}
}

func TestPrioratServedCompressedAndRevalidated(t *testing.T) {
	s := &Server{}
	if err := s.loadPriorat(prioratFixture(t, false)); err != nil {
		t.Fatal(err)
	}
	get := func(hdr map[string]string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", "/api/priorat", nil)
		for k, v := range hdr {
			r.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		s.handlePriorat(w, r)
		return w
	}
	plain := get(nil)
	if plain.Code != 200 || plain.Header().Get("Content-Encoding") != "" || plain.Header().Get("Cache-Control") != "public, max-age=300" || plain.Header().Get("ETag") == "" {
		t.Fatal(plain.Code, plain.Header())
	}
	zipped := get(map[string]string{"Accept-Encoding": "gzip"})
	if zipped.Header().Get("Content-Encoding") != "gzip" || zipped.Header().Get("Vary") != "Accept-Encoding" || zipped.Header().Get("ETag") != plain.Header().Get("ETag") {
		t.Fatal(zipped.Header())
	}
	zr, err := gzip.NewReader(zipped.Body)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := io.ReadAll(zr)
	if err != nil || !bytes.Equal(raw, plain.Body.Bytes()) {
		t.Fatal("gzip body differs from plain body", err)
	}
	if got := get(map[string]string{"If-None-Match": plain.Header().Get("ETag")}); got.Code != 304 || got.Body.Len() != 0 {
		t.Fatal(got.Code)
	}
	if got := get(map[string]string{"If-None-Match": `"stale"`}); got.Code != 200 {
		t.Fatal(got.Code)
	}
}
