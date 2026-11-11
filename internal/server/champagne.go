package server

import (
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

type champagneCommune struct {
	ID     string     `json:"id"`
	Name   string     `json:"name"`
	Status string     `json:"status"`
	BBox   [4]float64 `json:"bbox"`
}

// Only published commune files can be served; there is no upstream proxy.
type champagneData struct {
	dir      string
	indexGz  []byte
	ready    map[string]bool
	communes map[string]champagneCommune
	lieux    map[string]champagneLieu
}

type champagneLieu struct {
	ID   string     `json:"id"`
	Name string     `json:"name"`
	BBox [4]float64 `json:"bbox"`
}

func (s *Server) loadChampagne(dir string) error {
	var index struct {
		Communes []champagneCommune `json:"communes"`
	}
	dir = filepath.Join(dir, "champagne")
	ok, raw, err := readOptionalJSON(filepath.Join(dir, "index.json"), &index)
	if err != nil || !ok {
		return err
	}
	data := &champagneData{dir: dir, indexGz: gz(raw), ready: map[string]bool{}, communes: map[string]champagneCommune{}, lieux: map[string]champagneLieu{}}
	code := regexp.MustCompile(`^[0-9]{5}$`)
	for _, c := range index.Communes {
		if !code.MatchString(c.ID) {
			return fmt.Errorf("invalid Champagne commune %q", c.ID)
		}
		if c.Status != "ready" {
			continue
		}
		if _, err := os.Stat(filepath.Join(dir, c.ID+".json.gz")); err != nil {
			return err
		}
		data.ready[c.ID] = true
		data.communes[c.ID] = c
		var lieux []champagneLieu
		if _, _, err := readOptionalJSON(filepath.Join(dir, c.ID+".lieux.json"), &lieux); err != nil {
			return err
		}
		for _, l := range lieux {
			if !strings.HasPrefix(l.ID, c.ID+"-") || l.Name == "" || l.BBox[0] >= l.BBox[2] || l.BBox[1] >= l.BBox[3] || data.lieux[l.ID].ID != "" {
				return fmt.Errorf("invalid Champagne lieu %q", l.ID)
			}
			data.lieux[l.ID] = l
		}
	}
	s.champagne = data
	return nil
}
func (s *Server) handleChampagne(w http.ResponseWriter, r *http.Request) {
	if s.champagne == nil {
		http.NotFound(w, r)
		return
	}
	serveGz(w, r, s.champagne.indexGz)
}
func (s *Server) handleChampagneCommune(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if s.champagne == nil || !s.champagne.ready[id] {
		http.NotFound(w, r)
		return
	}
	raw, err := os.ReadFile(filepath.Join(s.champagne.dir, id+".json.gz"))
	if err != nil {
		http.Error(w, "Champagne data unavailable", http.StatusServiceUnavailable)
		return
	}
	serveGz(w, r, raw)
}
