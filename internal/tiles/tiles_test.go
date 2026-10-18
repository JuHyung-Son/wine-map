package tiles

import (
	"bytes"
	"math"
	"path/filepath"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/protomaps/go-pmtiles/pmtiles"
)

func TestWorldRoundTrip(t *testing.T) {
	x, y := LonLatToWorld(4.96, 47.16)
	lon, lat := WorldToLonLat(x, y)
	if math.Abs(lon-4.96) > 1e-9 || math.Abs(lat-47.16) > 1e-9 {
		t.Fatal(lon, lat)
	}
}

func TestPMTilesRoundTrip(t *testing.T) {
	dir := t.TempDir()
	w, err := NewWriter(dir, pmtiles.Png, pmtiles.NoCompression)
	if err != nil {
		t.Fatal(err)
	}
	// Enough tiles to force leaf directories, many sharing content.
	n := 0
	for x := uint32(0); x < 256; x++ {
		for y := uint32(0); y < 256; y++ {
			data := []byte{byte(x % 7), byte(y % 5)}
			if err := w.Add(Tile{8, x, y}, data); err != nil {
				t.Fatal(err)
			}
			n++
		}
	}
	if err := w.Add(Tile{3, 1, 2}, []byte("z3")); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, "t.pmtiles")
	w.Metadata = map[string]interface{}{"name": "t"}
	if err := w.Finish(path); err != nil {
		t.Fatal(err)
	}
	r, err := OpenReader(path)
	if err != nil {
		t.Fatal(err)
	}
	defer r.Close()
	for _, c := range [][2]uint32{{0, 0}, {13, 200}, {255, 255}} {
		b, err := r.Get(8, c[0], c[1])
		if err != nil || !bytes.Equal(b, []byte{byte(c[0] % 7), byte(c[1] % 5)}) {
			t.Fatalf("tile %v = %v %v", c, b, err)
		}
	}
	if b, _ := r.Get(3, 1, 2); string(b) != "z3" {
		t.Fatalf("z3 = %q", b)
	}
	if b, _ := r.Get(9, 0, 0); b != nil {
		t.Fatal("unexpected tile")
	}
	count := 0
	r.Each(func(Tile, uint32) { count++ })
	if count != n+1 {
		t.Fatalf("count %d", count)
	}
	m, err := r.Metadata()
	if err != nil || m["name"] != "t" {
		t.Fatal(m, err)
	}
	if r.Header.MinZoom != 3 || r.Header.MaxZoom != 8 {
		t.Fatal(r.Header.MinZoom, r.Header.MaxZoom)
	}
}

func TestTerrariumRoundTrip(t *testing.T) {
	v := make([]float32, TerrainSize*TerrainSize)
	for i := range v {
		v[i] = float32(i%900) + 0.37
	}
	v[0] = -12.5
	data, err := EncodeTerrarium(v)
	if err != nil {
		t.Fatal(err)
	}
	out, w, err := DecodeTerrarium(data)
	if err != nil || w != TerrainSize {
		t.Fatal(err, w)
	}
	for i := range v {
		if math.Abs(float64(out[i]-v[i])) > 0.05+1.0/256 {
			t.Fatalf("pixel %d: %v != %v", i, out[i], v[i])
		}
	}
}

func TestPushPullFill(t *testing.T) {
	w, h := 8, 8
	v := make([]float32, w*h)
	for i := range v {
		v[i] = noData
	}
	v[0], v[w*h-1] = 100, 200
	v = pushPull(v, w, h)
	for i, x := range v {
		if x < 100 || x > 200 {
			t.Fatalf("pixel %d = %v", i, x)
		}
	}
	if v[0] != 100 || v[w*h-1] != 200 {
		t.Fatal("known pixels changed")
	}
}

func TestBuildVectorClipsAndLabels(t *testing.T) {
	// A small square near Beaune, outer ring clockwise in y-down tile space.
	x0, y0 := LonLatToWorld(4.80, 47.03)
	x1, y1 := LonLatToWorld(4.82, 47.02)
	sq := orb.MultiPolygon{{{{x0, y0}, {x1, y0}, {x1, y1}, {x0, y1}, {x0, y0}}}}
	cx, cy := (x0+x1)/2, (y0+y1)/2
	v := &VectorLayers{
		PolyLayer: "aoc", LineLayer: "outline", PointLayer: "label",
		Polys:  []PolyFeature{{Geom: sq, Props: map[string]interface{}{"id": "a"}, MinZoom: 5}},
		Lines:  []LineFeature{{Geom: orb.MultiLineString{{{x0, y0}, {x1, y0}}}, Props: map[string]interface{}{"id": "a"}, MinZoom: 8}},
		Points: []PointFeature{{Geom: orb.Point{cx, cy}, Props: map[string]interface{}{"id": "a"}, MinZoom: 12}},
	}
	got := map[uint8]map[string]bool{}
	err := BuildVector(v, 5, 13, func(tl Tile, data []byte) error {
		layers, err := mvt.UnmarshalGzipped(data)
		if err != nil {
			return err
		}
		if got[tl.Z] == nil {
			got[tl.Z] = map[string]bool{}
		}
		for _, l := range layers {
			got[tl.Z][l.Name] = true
			if l.Name == "aoc" {
				for _, f := range l.Features {
					p := f.Geometry.(orb.Polygon)
					if ringArea(p[0]) <= 0 {
						t.Errorf("z%d exterior not clockwise (area %v)", tl.Z, ringArea(p[0]))
					}
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	if !got[5]["aoc"] || got[5]["outline"] || got[5]["label"] {
		t.Errorf("z5 layers %v", got[5])
	}
	if !got[13]["aoc"] || !got[13]["outline"] || !got[13]["label"] {
		t.Errorf("z13 layers %v", got[13])
	}
}
