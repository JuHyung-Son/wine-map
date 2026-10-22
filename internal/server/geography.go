package server

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"winemap/internal/tiles"
)

// Fixed names only; missing optional archives are never silently substituted.
func (s *Server) loadGeography(dir string) error {
	s.geography = map[string]*tiles.Reader{}
	for _, name := range []string{"piemonte-mga", "italy-geographical-units", "etna-contrada-reference"} {
		path := filepath.Join(dir, "geography", name+".pmtiles")
		if _, err := os.Stat(path); os.IsNotExist(err) {
			continue
		}
		reader, err := tiles.OpenReader(path)
		if err != nil {
			return fmt.Errorf("geography %s: %w", name, err)
		}
		s.geography[name] = reader
	}
	return nil
}
func (s *Server) handleGeography(w http.ResponseWriter, r *http.Request) {
	reader := s.geography[r.PathValue("name")]
	if reader == nil {
		http.NotFound(w, r)
		return
	}
	z, x, y, ok := parseZXY(r)
	if !ok || z < 7 || z > 14 {
		http.Error(w, "bad tile", http.StatusBadRequest)
		return
	}
	data, err := reader.Get(z, x, y)
	if err != nil {
		http.Error(w, "tile read failed", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=86400")
	if len(data) == 0 {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Content-Type", "application/vnd.mapbox-vector-tile")
	w.Header().Set("Content-Encoding", "gzip")
	w.Write(data)
}
