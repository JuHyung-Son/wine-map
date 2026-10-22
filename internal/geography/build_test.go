package geography

import (
	"github.com/paulmach/orb/encoding/mvt"
	"os"
	"path/filepath"
	"testing"
	"winemap/internal/tiles"
)

func TestBuildPreservesIdentityAndSeparateOutlines(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "input.json")
	out := filepath.Join(dir, "out.pmtiles")
	raw := `{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"id":"test","name":"Test","approx":true,"source_properties":{"large":"omitted"}},"geometry":{"type":"Polygon","coordinates":[[[15,37.8],[15.02,37.8],[15.02,37.82],[15,37.82],[15,37.8]]]}},{"type":"Feature","properties":{"id":"test","name":"Test"},"geometry":{"type":"Point","coordinates":[15.01,37.81]}}]}`
	if err := os.WriteFile(src, []byte(raw), 0600); err != nil {
		t.Fatal(err)
	}
	if err := Build(src, out); err != nil {
		t.Fatal(err)
	}
	r, err := tiles.OpenReader(out)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	if r.Header.MinZoom != 7 || r.Header.MaxZoom != 14 {
		t.Fatalf("zoom range: %+v", r.Header)
	}
	x, y, _, _ := tiles.Range(14, 15.01, 37.81, 15.01, 37.81)
	data, err := r.Get(14, x, y)
	if err != nil {
		t.Fatal(err)
	}
	layers, err := mvt.UnmarshalGzipped(data)
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, l := range layers {
		seen[l.Name] = true
		for _, f := range l.Features {
			if f.Properties["id"] != "test" {
				t.Fatal("identity lost")
			}
			if _, ok := f.Properties["source_properties"]; ok {
				t.Fatal("repeated provenance")
			}
		}
	}
	for _, name := range []string{"areas", "outlines", "labels"} {
		if !seen[name] {
			t.Fatal("missing", name)
		}
	}
	if err := os.WriteFile(src, []byte(`{"type":"FeatureCollection","features":[]}`), 0600); err != nil {
		t.Fatal(err)
	}
	if Build(src, out) == nil {
		t.Fatal("empty input accepted")
	}
}
