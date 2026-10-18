package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"math"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"winemap/internal/aoc"
	"winemap/internal/geo"
	"winemap/internal/shp"
)

// The INAO file names only 10 Chablis premier cru climats; the others are
// drawn from content/chablis-premier-cru.json (cahier des charges grouping
// -> cadastre lieux-dits), clipped to the INAO Chablis 1er Cru area.

const (
	chablisAggregate = "chablis-premier-cru"
	chablisCell      = 5.0 // m, clipping grid
	// a climat whose lieux-dits hold less premier cru land than this was
	// matched to the wrong lieu-dit
	minChablisHa = 1.0
)

type chablisDoc struct {
	Climats []struct {
		Principal string   `json:"principal"`
		Attached  []string `json:"attached"`
		LieuxDits []struct {
			Insee    string `json:"insee"`
			Commune  string `json:"commune"`
			Cadastre string `json:"cadastre"`
		} `json:"lieux_dits"`
	} `json:"climats"`
}

// cellSet is a set of chablisCell grid cells.
type cellSet map[[2]int]bool

// fillCells adds the cells whose centre is inside rings (even-odd) and
// for which keep (if set) is true.
func fillCells(set cellSet, rings []shp.Ring, keep func(i, j int) bool) {
	b := geo.RingsBounds(rings)
	j0 := int(math.Ceil(b.MinY/chablisCell - 0.5))
	j1 := int(math.Floor(b.MaxY/chablisCell - 0.5))
	var buf []float64
	for j := j0; j <= j1; j++ {
		xs := geo.Spans(rings, (float64(j)+0.5)*chablisCell, buf)
		buf = xs
		for k := 0; k+1 < len(xs); k += 2 {
			for i := int(math.Ceil(xs[k]/chablisCell - 0.5)); i <= int(math.Floor(xs[k+1]/chablisCell-0.5)); i++ {
				if keep == nil || keep(i, j) {
					set[[2]int{i, j}] = true
				}
			}
		}
	}
}

// cellRings turns cells into clockwise rectangles, one per run of a row.
func cellRings(set cellSet) []shp.Ring {
	rows := map[int][]int{}
	for c := range set {
		rows[c[1]] = append(rows[c[1]], c[0])
	}
	var out []shp.Ring
	for j, is := range rows {
		sort.Ints(is)
		y0, y1 := float64(j)*chablisCell, float64(j+1)*chablisCell
		for a := 0; a < len(is); {
			b := a
			for b+1 < len(is) && is[b+1] == is[b]+1 {
				b++
			}
			x0, x1 := float64(is[a])*chablisCell, float64(is[b]+1)*chablisCell
			out = append(out, shp.Ring{{X: x0, Y: y0}, {X: x0, Y: y1}, {X: x1, Y: y1}, {X: x1, Y: y0}, {X: x0, Y: y0}})
			a = b + 1
		}
	}
	return out
}

// addChablisClimats adds the attached climat names as aliases of the INAO
// climats and appends the missing principal climats with their geometry.
func addChablisClimats(contentPath, cadastreDir string, entries []*aoc.Entry, geoms []entryGeom) ([]*aoc.Entry, []entryGeom, error) {
	raw, err := os.ReadFile(contentPath)
	if errors.Is(err, fs.ErrNotExist) {
		log.Printf("chablis: %s not found, skipped", contentPath)
		return entries, geoms, nil
	} else if err != nil {
		return nil, nil, err
	}
	var doc chablisDoc
	if err := json.Unmarshal(raw, &doc); err != nil {
		return nil, nil, fmt.Errorf("%s: %w", contentPath, err)
	}
	agg, tmpl := -1, -1
	existing := map[string]int{}
	for i, e := range entries {
		switch {
		case e.ID == chablisAggregate:
			agg = i
		case e.Parent == chablisAggregate && e.Climat != "":
			existing[bareKey(e.Climat)] = i
			tmpl = i
		}
	}
	if agg < 0 || tmpl < 0 {
		return nil, nil, fmt.Errorf("chablis: INAO %s or its climats not found", chablisAggregate)
	}
	// the premier cru area not already claimed by an INAO climat
	area := cellSet{}
	fillCells(area, geoms[agg].rings, nil)
	for _, i := range existing {
		claimed := cellSet{}
		fillCells(claimed, geoms[i].rings, nil)
		for c := range claimed {
			delete(area, c)
		}
	}
	var feats []gjFeature
	added := 0
	for _, c := range doc.Climats {
		var aliases []string
		for _, a := range c.Attached {
			aliases = append(aliases, "Chablis premier cru "+a)
		}
		if i, ok := existing[bareKey(c.Principal)]; ok {
			entries[i].Aliases = append(entries[i].Aliases, aliases...)
			continue
		}
		if len(c.LieuxDits) == 0 {
			log.Printf("chablis: %s has no lieu-dit, skipped", c.Principal)
			continue
		}
		if feats == nil {
			if feats, err = readFeatures(filepath.Join(cadastreDir, "lieux_dits-89.json.gz")); err != nil {
				return nil, nil, err
			}
		}
		want := map[string]bool{}
		communes := map[string]bool{}
		for _, l := range c.LieuxDits {
			want[l.Insee+"|"+nameKey(l.Cadastre)] = true
			communes[strings.ToUpper(aoc.Fold(l.Commune))] = true
		}
		cells := cellSet{}
		found := 0
		for _, f := range feats {
			insee, _ := f.Properties["commune"].(string)
			name, _ := f.Properties["nom"].(string)
			if !want[insee+"|"+nameKey(name)] {
				continue
			}
			p, err := polygons(f)
			if err != nil {
				return nil, nil, err
			}
			found++
			fillCells(cells, toL93Rings(p), func(i, j int) bool { return area[[2]int{i, j}] })
		}
		if len(cells) == 0 {
			log.Printf("chablis: %s: no premier cru land in its %d lieux-dits, skipped", c.Principal, found)
			continue
		}
		if ha := float64(len(cells)) * chablisCell * chablisCell / 1e4; ha < minChablisHa {
			log.Printf("chablis: %s: only %.2f ha of premier cru land in its %d lieux-dits (lieu-dit match doubtful), skipped", c.Principal, ha, found)
			continue
		}
		e := *entries[tmpl]
		e.Approx = true
		e.ID = chablisAggregate + "-" + aoc.Slug(c.Principal)
		e.Name, e.Climat = c.Principal, c.Principal
		e.Official = "Chablis premier cru " + c.Principal
		e.Aliases = aliases
		e.Communes = nil
		for k := range communes {
			e.Communes = append(e.Communes, k)
		}
		sort.Strings(e.Communes)
		rings := cellRings(cells)
		entries = append(entries, &e)
		geoms = append(geoms, entryGeom{rings: rings, records: [][]shp.Ring{rings}})
		added++
		log.Printf("chablis: %s %.1f ha from %d lieux-dits", c.Principal, float64(len(cells))*chablisCell*chablisCell/1e4, found)
	}
	log.Printf("chablis: %d premier cru climats added", added)
	return entries, geoms, nil
}
