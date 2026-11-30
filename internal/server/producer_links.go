package server

import (
	"fmt"
	"sort"
	"strings"
)

// Ways onward from a producer whose cuvées are not catalogued: the
// appellations it lists in an official directory, the village AOC of its
// cellar commune and nearby producers that do have wines. None of these
// claim a cuvée, a vineyard holding or an ownership boundary.

// ProducedList is the appellation list a producer gives in an official
// directory (BIVB "Liste des appellations produites par le domaine").
type ProducedList struct {
	SourceURL string         `json:"source_url"`
	Accessed  string         `json:"accessed"`
	Items     []ProducedItem `json:"items"`
}

// ProducedItem is one listed appellation and colour; Place is set only when
// the label names exactly one map place.
type ProducedItem struct {
	Label  string `json:"label"`
	Colour string `json:"colour"`
	Place  string `json:"place,omitempty"`
}

// ProducedView is ProducedList with resolved places.
type ProducedView struct {
	SourceURL string             `json:"source_url"`
	Accessed  string             `json:"accessed"`
	Items     []ProducedItemView `json:"items"`
}

type ProducedItemView struct {
	Label  string `json:"label"`
	Colour string `json:"colour"`
	Place  *Place `json:"place,omitempty"`
}

const maxPeers = 6

func (s *Server) producedView(p *Producer) (*ProducedView, error) {
	l := p.Produced
	if l == nil {
		return nil, nil
	}
	if !strings.HasPrefix(l.SourceURL, "https://") || l.Accessed == "" || len(l.Items) == 0 {
		return nil, fmt.Errorf("produced appellations require an https source, access date and items")
	}
	v := &ProducedView{SourceURL: l.SourceURL, Accessed: l.Accessed}
	seen := map[string]bool{}
	for _, it := range l.Items {
		key := it.Label + "|" + it.Colour
		switch {
		case strings.TrimSpace(it.Label) == "":
			return nil, fmt.Errorf("produced appellation without label")
		case !wineColours[it.Colour]:
			return nil, fmt.Errorf("produced appellation %q: unknown colour %q", it.Label, it.Colour)
		case seen[key]:
			return nil, fmt.Errorf("duplicate produced appellation %q", key)
		}
		seen[key] = true
		iv := ProducedItemView{Label: it.Label, Colour: it.Colour}
		if it.Place != "" {
			pl, err := s.placeIn(it.Place, p.Region)
			if err != nil {
				return nil, fmt.Errorf("produced appellation %q: %v", it.Label, err)
			}
			iv.Place = &pl
		}
		v.Items = append(v.Items, iv)
	}
	return v, nil
}

// villageEntries: Burgundy village AOCs by folded name.
func (s *Server) villageEntries() map[string]*Entry {
	m := map[string]*Entry{}
	for i := range s.index.Entries {
		e := &s.index.Entries[i]
		if e.Grade == "village" && e.Kind != "aggregate" {
			m[normalize(e.Name)] = e
		}
	}
	return m
}

// producerVillages: the village AOC named like the cellar commune
// ("MEURSAULT" -> Meursault), else the village AOCs whose classified
// places lie in that commune ("FUISSE" -> Pouilly-Fuissé). byCommune
// marks the second, weaker link.
func (s *Server) producerVillages(village string, villages map[string]*Entry) (out []*Entry, byCommune bool) {
	n := normalize(village)
	if n == "" {
		return nil, false
	}
	if e := villages[n]; e != nil {
		return []*Entry{e}, false
	}
	seen := map[string]bool{}
	for i := range s.index.Entries {
		x := &s.index.Entries[i]
		for _, c := range x.Communes {
			if normalize(c) != n {
				continue
			}
			if e := villages[normalize(x.Village)]; e != nil && !seen[e.ID] {
				seen[e.ID] = true
				out = append(out, e)
			}
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out, len(out) > 0
}

// linkProducerVillages fills each Burgundy producer's village AOCs and the
// producers with wines in the same cellar commune.
func (s *Server) linkProducerVillages(ws *wines) error {
	villages := s.villageEntries()
	byCommune := map[string][]*ProducerView{}
	for i := range ws.producers {
		v := ws.views[ws.producers[i].ID]
		if v.Region == "burgundy" && len(v.Wines) > 0 {
			n := normalize(v.Village)
			byCommune[n] = append(byCommune[n], v)
		}
	}
	for _, list := range byCommune {
		sort.SliceStable(list, func(i, j int) bool {
			if len(list[i].Wines) != len(list[j].Wines) {
				return len(list[i].Wines) > len(list[j].Wines)
			}
			return list[i].Name < list[j].Name
		})
	}
	for i := range ws.producers {
		v := ws.views[ws.producers[i].ID]
		if v.Region != "burgundy" {
			continue
		}
		es, weak := s.producerVillages(v.Village, villages)
		for _, e := range es {
			pl, err := s.resolvePlace("climat:" + e.ID)
			if err != nil {
				return err
			}
			v.VillagePlaces = append(v.VillagePlaces, pl)
		}
		v.VillageByCommune = weak
		for _, o := range byCommune[normalize(v.Village)] {
			if o.ID != v.ID && len(v.Peers) < maxPeers {
				v.Peers = append(v.Peers, o.brief())
			}
		}
	}
	return nil
}

// sameVillage: a producer's cellar commune is the village AOC's name,
// ignoring case and accents ("MEURSAULT", "Meursault").
func sameVillage(producerVillage, village string) bool {
	return normalize(producerVillage) == normalize(village)
}
