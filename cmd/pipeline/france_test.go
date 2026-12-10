package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/paulmach/orb"
	"github.com/paulmach/orb/encoding/mvt"
	"github.com/paulmach/orb/maptile"

	"winemap/internal/aoc"
	"winemap/internal/tiles"
)

func TestFranceDenominationScope(t *testing.T) {
	saumur := aoc.FranceEntry{INAODenom: "Saumur"}
	for _, tt := range []struct {
		product, denomination string
		want                  bool
	}{
		{"Vins", "Saumur", true},
		{"Vins", "Saumur (mousseux)", false},
		{"Fruits", "Saumur", false},
	} {
		if got := franceMatches(saumur, map[string]string{"type_prod": tt.product, "denom": tt.denomination}); got != tt.want {
			t.Errorf("%s %s: %t, want %t", tt.product, tt.denomination, got, tt.want)
		}
	}
}

func TestFranceArchive(t *testing.T) {
	dir := os.Getenv("WINEMAP_FRANCE_TEST_DIR")
	if dir == "" {
		t.Skip("set WINEMAP_FRANCE_TEST_DIR to the output of pipeline france")
	}
	raw, err := os.ReadFile(filepath.Join(dir, "france.json"))
	if err != nil {
		t.Fatal(err)
	}
	var index franceIndex
	if err := json.Unmarshal(raw, &index); err != nil {
		t.Fatal(err)
	}
	archive, err := tiles.OpenReader(filepath.Join(dir, "france.pmtiles"))
	if err != nil {
		t.Fatal(err)
	}
	defer archive.Close()
	var maxSize uint32
	var maxTile tiles.Tile
	archive.Each(func(tile tiles.Tile, size uint32) {
		if size > maxSize {
			maxSize, maxTile = size, tile
		}
	})
	// 460 KiB is the early warning; 512 KiB is the failure. The 2026-11-30
	// Languedoc build peaked near 425 KiB, so the warning should fire before
	// the next edition reaches the limit.
	if maxSize > 460*1024 {
		t.Logf("warning: tile %+v has %d compressed bytes, above 460 KiB; the limit is 512 KiB", maxTile, maxSize)
	}
	if maxSize > 512*1024 {
		t.Errorf("tile %+v has %d compressed bytes, over 512 KiB", maxTile, maxSize)
	}
	for _, tile := range []tiles.Tile{{Z: 10, X: 519, Y: 377}, {Z: 11, X: 1038, Y: 754}} {
		data, err := archive.Get(tile.Z, tile.X, tile.Y)
		if err != nil || len(data) == 0 {
			t.Fatalf("no overview coverage at %+v: %v", tile, err)
		}
		layers, err := mvt.UnmarshalGzipped(data)
		if err != nil {
			t.Fatal(err)
		}
		hasAreas := false
		for _, layer := range layers {
			hasAreas = hasAreas || layer.Name == "areas" && len(layer.Features) > 0
			if layer.Name == "outlines" {
				t.Errorf("overview tile %+v should not transmit detailed outlines", tile)
			}
		}
		if !hasAreas {
			t.Errorf("overview tile %+v lost its fills", tile)
		}
	}
	catalog, err := aoc.FranceCatalog()
	if err != nil {
		t.Fatal(err)
	}
	if len(index.Regions) != len(catalog) {
		t.Fatalf("index regions %d, want %d", len(index.Regions), len(catalog))
	}
	for n, region := range index.Regions {
		if region.ID != catalog[n].ID || len(region.Entries) != len(catalog[n].Entries) {
			t.Fatalf("bad index coverage for %s", region.ID)
		}
		for i, entry := range region.Entries {
			want := catalog[n].Entries[i]
			if entry.ID != want.ID {
				t.Fatalf("index ID %s, want %s", entry.ID, want.ID)
			}
			if len(want.INAOIDs) == 0 {
				if entry.BBox != nil || entry.Center != nil || entry.BoundaryRows != 0 {
					t.Fatalf("invented geometry for %s", entry.ID)
				}
				continue
			}
			if entry.BBox == nil || entry.Center == nil || entry.BoundaryRows <= 0 {
				t.Fatalf("no geometry for %s", entry.ID)
			}
			tile := maptile.At(orb.Point(*entry.Center), 13)
			data, err := archive.Get(13, tile.X, tile.Y)
			if err != nil || len(data) == 0 {
				t.Fatalf("no tile for %s: %v", entry.ID, err)
			}
			layers, err := mvt.UnmarshalGzipped(data)
			if err != nil {
				t.Fatal(err)
			}
			found := map[string]bool{}
			for _, layer := range layers {
				for _, feature := range layer.Features {
					if feature.Properties["id"] == entry.ID && feature.Properties["region"] == region.ID {
						found[layer.Name] = true
						grandCru := region.ID == "alsace" && strings.HasPrefix(entry.Name, "Alsace Grand Cru ")
						if actual, ok := feature.Properties["grand_cru"].(bool); !ok || actual != grandCru {
							t.Errorf("%s in %s: grand_cru = %v, want %t", entry.ID, layer.Name, feature.Properties["grand_cru"], grandCru)
						}
						if actual, ok := feature.Properties["area"].(float64); !ok || actual <= 0 {
							t.Errorf("%s in %s: invalid picking area %v", entry.ID, layer.Name, feature.Properties["area"])
						}
					}
				}
			}
			if !found["areas"] || !found["labels"] {
				t.Errorf("%s: missing polygon or label in %v", entry.ID, tile)
			}
		}
	}
}
