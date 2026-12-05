package server

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"winemap/internal/tiles"
)

// franceTerrainName limits archive names to region ids (beaujolais, ...).
var franceTerrainName = regexp.MustCompile(`^[a-z][a-z-]*$`)

// loadFranceTerrain opens the optional per-region terrain archives in
// <dataDir>/france-terrain/<region>.pmtiles (IGN RGE ALTI 5 m, display
// only). A data version without the directory serves 404 for every region.
func (s *Server) loadFranceTerrain(dataDir string) error {
	s.franceTerrain = map[string]terrainArchive{}
	files, err := filepath.Glob(filepath.Join(dataDir, "france-terrain", "*.pmtiles"))
	if err != nil {
		return err
	}
	for _, f := range files {
		name := strings.TrimSuffix(filepath.Base(f), ".pmtiles")
		if !franceTerrainName.MatchString(name) {
			continue
		}
		rd, err := tiles.OpenReader(f)
		if err != nil {
			if os.IsNotExist(err) {
				continue
			}
			s.closeFranceTerrain()
			return err
		}
		s.franceTerrain[name] = terrainArchive{Reader: rd, overzoom: newLRU(256)}
	}
	return nil
}

func (s *Server) closeFranceTerrain() {
	for name, t := range s.franceTerrain {
		t.Close()
		delete(s.franceTerrain, name)
	}
}

func (s *Server) handleFranceTerrain(w http.ResponseWriter, r *http.Request) {
	t, ok := s.franceTerrain[r.PathValue("region")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	t.serve(w, r)
}
