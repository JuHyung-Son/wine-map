package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"os"
	"path/filepath"
	"sort"
)

// Hand-maintained content (content/*.json in the repo): producers and their
// wines (wines.go), monopoles and owner counts, written stories. Every fact
// carries its source.

// Source is a cited page.
type Source struct {
	URL      string `json:"url"`
	Type     string `json:"type"` // official | domaine | secondary
	Accessed string `json:"accessed"`
}

// Owners is what is known about who owns a climat.
type Owners struct {
	ClimatID    string   `json:"climat_id"`
	Monopole    *bool    `json:"monopole"`
	Owner       *string  `json:"owner"`
	OwnersCount *int     `json:"owners_count"`
	OwnersNote  string   `json:"owners_note"`
	Sources     []Source `json:"sources"`
	Doubt       string   `json:"doubt"`
}

type content struct {
	wines
	owners map[string]*Owners
	// written texts: village cards, tour, history, etymology
	stories stories
}

func readContent(path string, v interface{}) (bool, error) {
	raw, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	} else if err != nil {
		return false, err
	}
	if err := json.Unmarshal(raw, v); err != nil {
		return false, fmt.Errorf("%s: %w", path, err)
	}
	return true, nil
}

// LoadContent reads the content files from dir. Missing files are skipped;
// a reference to an unknown place is an error, so a content edit cannot
// point at nothing.
func (s *Server) LoadContent(dir string) error {
	if err := s.loadNamedVineyards(dir); err != nil {
		return err
	}
	if err := s.loadNationalAVAs(dir); err != nil {
		return err
	}
	c := content{owners: map[string]*Owners{}}
	origins, err := loadOriginCatalog(dir)
	if err != nil {
		return err
	}
	s.origins = origins
	var producers []Producer
	if _, err := readContent(filepath.Join(dir, "producers.json"), &producers); err != nil {
		return err
	}
	w, err := s.buildWines(producers)
	if err != nil {
		return err
	}
	// Only explicit source-reviewed catalog relationships create producer links.
	for _, vineyard := range s.vineyards.named {
		if vineyard.ProducerID == "" {
			continue
		}
		producer, ok := w.views[vineyard.ProducerID]
		if !ok || producer.Region != vineyard.Region {
			return fmt.Errorf("vineyard %s has unknown or cross-region producer %s", vineyard.ID, vineyard.ProducerID)
		}
		place, err := s.placeIn("vineyard:"+vineyard.ID, vineyard.Region)
		if err != nil {
			return err
		}
		producer.Vineyards = append(producer.Vineyards, place)
	}
	if err := s.linkProducerVillages(&w); err != nil {
		return err
	}
	for _, producer := range w.views {
		sort.Slice(producer.Vineyards, func(i, j int) bool { return producer.Vineyards[i].Name < producer.Vineyards[j].Name })
	}
	c.wines = w
	var owners []Owners
	if _, err := readContent(filepath.Join(dir, "owners.json"), &owners); err != nil {
		return err
	}
	for i := range owners {
		o := &owners[i]
		if _, ok := s.byID[o.ClimatID]; !ok {
			return fmt.Errorf("owners.json: unknown climat %q", o.ClimatID)
		}
		c.owners[o.ClimatID] = o
	}
	if err := s.loadStories(dir, &c); err != nil {
		return err
	}
	s.content = c
	log.Printf("content: %d producers, %d wines, %d places with wines, %d climats with owner facts",
		len(c.producers), len(c.wineByID), len(c.byPlace), len(c.owners))
	return nil
}
