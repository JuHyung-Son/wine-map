package main

import (
	"compress/gzip"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"testing"
	"winemap/internal/aoc"
	"winemap/internal/l93"

	"winemap/internal/geo"
	"winemap/internal/shp"
)

func sq(x0, y0, x1, y1 float64) shp.Ring {
	return shp.Ring{{X: x0, Y: y0}, {X: x0, Y: y1}, {X: x1, Y: y1}, {X: x1, Y: y0}, {X: x0, Y: y0}}
}

// Clipping a lieu-dit to the premier cru area keeps only the overlap, as
// clockwise outer rectangles whose outline is one closed boundary.
func TestChablisClip(t *testing.T) {
	area := cellSet{}
	fillCells(area, []shp.Ring{sq(0, 0, 100, 100)}, nil) // the 1er area
	got := cellSet{}
	fillCells(got, []shp.Ring{sq(50, 50, 200, 200)}, func(i, j int) bool { return area[[2]int{i, j}] })
	if want := (50 / chablisCell) * (50 / chablisCell); float64(len(got)) != want {
		t.Fatalf("%d cells, want %v", len(got), want)
	}
	rings := cellRings(got)
	if a := geo.Area(rings); math.Abs(a-2500) > 1e-6 {
		t.Errorf("area %v", a)
	}
	for _, r := range rings {
		if geo.SignedArea(r) >= 0 {
			t.Fatalf("ring not clockwise: %v", r)
		}
	}
	if o := geo.Outline(rings); len(o) != 1 {
		t.Errorf("outline has %d parts", len(o))
	}
}

func TestChablisAttachedClimatInsideExistingUmbrella(t *testing.T) {
	dir := t.TempDir()
	content := `{"climats":[{"name":"Vaulorent","principal":"Fourchaume","lieux_dits":[{"insee":"89068","commune":"Chablis","cadastre":"Les Quatre Chemins"}]}]}`
	path := filepath.Join(dir, "climats.json")
	if err := os.WriteFile(path, []byte(content), 0600); err != nil {
		t.Fatal(err)
	}
	// A two-hectare lieu-dit wholly inside the existing umbrella.
	ring := sq(760000, 6748000, 760100, 6748200)
	coords := [][]float64{}
	for _, p := range ring {
		lon, lat := l93.ToLonLat(p.X, p.Y)
		coords = append(coords, []float64{lon, lat})
	}
	data := map[string]interface{}{"type": "FeatureCollection", "features": []interface{}{map[string]interface{}{"type": "Feature", "properties": map[string]string{"commune": "89068", "nom": "LES QUATRE CHEMINS"}, "geometry": map[string]interface{}{"type": "Polygon", "coordinates": [][][]float64{coords}}}}}
	raw, _ := json.Marshal(data)
	f, err := os.Create(filepath.Join(dir, "lieux_dits-89.json.gz"))
	if err != nil {
		t.Fatal(err)
	}
	z := gzip.NewWriter(f)
	if _, err = z.Write(raw); err != nil {
		t.Fatal(err)
	}
	if err = z.Close(); err != nil {
		t.Fatal(err)
	}
	if err = f.Close(); err != nil {
		t.Fatal(err)
	}
	entries := []*aoc.Entry{{ID: chablisAggregate}, {ID: chablisAggregate + "-fourchaume", Climat: "Fourchaume", Parent: chablisAggregate, Grade: aoc.Premier, GradeKey: "premier", Drawn: true}}
	geoms := []entryGeom{{rings: []shp.Ring{sq(759000, 6747000, 761000, 6749000)}}, {rings: []shp.Ring{ring}}}
	got, _, err := addChablisClimats(path, dir, entries, geoms)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 3 || got[2].Name != "Vaulorent" || !got[2].Approx || got[2].Rank <= got[1].Rank {
		t.Fatalf("attached climat lost or below umbrella: %+v", got)
	}
}
