package main

import (
	"fmt"
	"log"
	"os"
	"path/filepath"

	"winemap/internal/server"
	"winemap/internal/tiles"
)

// buildVineyards packs the features served by /api/us-vineyards into
// <out>/vineyards.pmtiles. The server's own loader reads and validates the
// sources, so tiles and API cannot disagree on names, IDs or labels.
func buildVineyards(dataDir, contentDir, out string) error {
	if _, err := os.Stat(filepath.Join(dataDir, "us-vineyards")); err != nil {
		return err
	}
	features, hash, err := server.VineyardFeatures(dataDir, contentDir)
	if err != nil {
		return err
	}
	if len(features) == 0 {
		return fmt.Errorf("no vineyards under %s", dataDir)
	}
	if err := os.MkdirAll(filepath.Dir(out), 0o755); err != nil {
		return err
	}
	n, err := tiles.WriteVineyards(out, features, map[string]interface{}{
		"attribution":                   server.VineyardAttribution,
		server.VineyardContentHashField: hash,
	})
	if err != nil {
		return err
	}
	st, err := os.Stat(out)
	if err != nil {
		return err
	}
	log.Printf("vineyards: %d features, %d tiles, %.1f MB -> %s", len(features), n, float64(st.Size())/1e6, out)
	return nil
}
