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
	if err := Build(src, out, 7); err != nil {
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
	if Build(src, out, 7) == nil {
		t.Fatal("empty input accepted")
	}
}

// layersAt reads the tile at a point and returns its features by layer.
func layersAt(t *testing.T, path string, z uint8, lon, lat float64) map[string][]map[string]interface{} {
	t.Helper()
	r, err := tiles.OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	x, y, _, _ := tiles.Range(z, lon, lat, lon, lat)
	data, err := r.Get(z, x, y)
	if err != nil {
		t.Fatal(err)
	}
	layers, err := mvt.UnmarshalGzipped(data)
	if err != nil {
		t.Fatal(err)
	}
	found := map[string][]map[string]interface{}{}
	for _, l := range layers {
		for _, f := range l.Features {
			found[l.Name] = append(found[l.Name], f.Properties)
		}
	}
	return found
}

func TestBuildKeepsBordeauxRolesAndRockGroups(t *testing.T) {
	dir := t.TempDir()
	src, out := filepath.Join(dir, "input.json"), filepath.Join(dir, "out.pmtiles")
	square := `{"type":"Polygon","coordinates":[[[-0.6,44.8],[-0.5,44.8],[-0.5,44.9],[-0.6,44.9],[-0.6,44.8]]]}`
	raw := `{"type":"FeatureCollection","features":[
{"type":"Feature","properties":{"id":"bx","name":"Bordeaux","role":"hit","r":"bordeaux","t":0,"s":20,"note":"dropped"},"geometry":` + square + `},
{"type":"Feature","properties":{"id":"bx","name":"Bordeaux","role":"outline","r":"bordeaux","t":0,"s":20},"geometry":{"type":"MultiLineString","coordinates":[[[-0.6,44.8],[-0.5,44.9]]]}},
{"type":"Feature","properties":{"name":"clay","group":"soil"},"geometry":` + square + `}]}`
	if err := os.WriteFile(src, []byte(raw), 0600); err != nil {
		t.Fatal(err)
	}
	if err := Build(src, out, 3); err != nil {
		t.Fatal(err)
	}
	got := layersAt(t, out, 3, -0.55, 44.85)
	if len(got["areas"]) != 2 || len(got["outlines"]) != 1 {
		t.Fatalf("areas %v, outlines %v", got["areas"], got["outlines"])
	}
	hit, line := got["areas"][0], got["outlines"][0]
	if hit["role"] != "hit" || hit["r"] != "bordeaux" || hit["s"] != 20.0 || hit["note"] != nil || line["role"] != "outline" {
		t.Fatalf("hit %v, line %v", hit, line)
	}
	if got["areas"][1]["group"] != "soil" {
		t.Fatalf("rock unit %v", got["areas"][1])
	}
}

func TestBuildRejectsUnusableInput(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "input.json")
	for name, feature := range map[string]string{
		"projected": `{"type":"Feature","properties":{"id":"a","name":"A"},"geometry":{"type":"Point","coordinates":[500000,5400000]}}`,
		"no id":     `{"type":"Feature","properties":{"name":"A"},"geometry":{"type":"Point","coordinates":[15.6,48.5]}}`,
	} {
		if err := os.WriteFile(src, []byte(`{"type":"FeatureCollection","features":[`+feature+`]}`), 0600); err != nil {
			t.Fatal(err)
		}
		if Build(src, filepath.Join(dir, "out.pmtiles"), 7) == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
