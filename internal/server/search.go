package server

import (
	"sort"
	"strings"

	"winemap/internal/aoc"
)

// searchKey holds the folded strings an entry can be found by.
type searchKey struct {
	entry *Entry
	keys  []string // folded: name, climat, official, aliases
	ko    string   // koFold of the Korean reading
	koVil string   // koFold of the village's reading, when the entry has none
	words []string // distinct words of keys, for typo matching
	name  []string // words of the display name
}

// Result is one search hit.
type Result struct {
	Vineyards []string `json:"vineyards,omitempty"`
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Ko        string   `json:"ko,omitempty"`
	Grade     string   `json:"grade"`
	Category  string   `json:"category,omitempty"`
	Village   string   `json:"village"`
	Region    string   `json:"region"`
	Score     float64  `json:"score"`
	// Type is empty for Burgundy climats; "lieudit", "bx" (Bordeaux
	// appellation) or "chateau" otherwise, with BBox to frame it.
	Type string      `json:"type,omitempty"`
	Note string      `json:"note,omitempty"`
	BBox *[4]float64 `json:"bbox,omitempty"`
}

func (s *Server) buildSearch() {
	s.folded = make([]searchKey, 0, len(s.index.Entries))
	for i := range s.index.Entries {
		e := &s.index.Entries[i]
		k := searchKey{entry: e, name: strings.Fields(normalize(e.Name))}
		seen := map[string]bool{}
		for _, v := range append([]string{e.Name, e.Climat, e.Official}, e.Aliases...) {
			if v == "" {
				continue
			}
			n := normalize(v)
			k.keys = append(k.keys, n)
			// English users know Bourgogne as Burgundy; preserve the original name.
			if strings.Contains(n, "bourgogne") {
				k.keys = append(k.keys, strings.ReplaceAll(n, "bourgogne", "burgundy"))
			}
			for _, w := range strings.Fields(n) {
				if !seen[w] {
					seen[w] = true
					k.words = append(k.words, w)
				}
			}
		}
		// Korean: the entry's own reading, else its village's (so 쥬브레
		// also finds the Gevrey premiers, ranked below the village)
		if e.Ko != "" {
			k.ko = koFold(e.Ko)
		} else if v := koNames[e.Village]; v != "" {
			k.koVil = koFold(v)
		}
		s.folded = append(s.folded, k)
	}
}

func (s *Server) result(e *Entry, score float64) Result {
	return Result{ID: e.ID, Name: e.Name, Ko: e.Ko, Grade: e.Grade, Village: e.Village, Region: e.Region, Score: score}
}

var normalizeReplacer = strings.NewReplacer("í", "i", "ñ", "n", "-", " ", "'", " ", "’", " ", ".", " ", ",", " ", "«", " ", "»", " ", "\"", " ", "“", " ", "”", " ")

// normalize folds accents and treats hyphens/apostrophes as spaces.
func normalize(s string) string {
	f := aoc.Fold(s)
	f = normalizeReplacer.Replace(f)
	return strings.Join(strings.Fields(f), " ")
}

var gradeBoost = map[string]float64{"grand": 3, "premier": 2, "village": 1.5, "regional": 0}

// Search ranks entries by how well q matches their names: exact name,
// prefix, word prefix, then substring; Korean readings likewise. When
// nothing matches, words within a small edit distance count (typos).
// Higher grades break ties.
func (s *Server) Search(q string, limit int) []Result {
	var out []Result
	if hasHangul(q) {
		out = s.searchKo(koFold(q))
		out = append(out, s.searchExtras("", koFold(q))...)
		out = append(out, s.searchWines("", koFold(q))...)
		if len(out) == 0 {
			out = s.searchKoTypo(koFold(q))
		}
	} else {
		words, cru := stripCru(foldWords(q))
		nq := strings.Join(words, " ")
		if nq == "" {
			return []Result{}
		}
		out = s.searchLatin(nq)
		out = append(out, s.searchExtras(nq, "")...)
		out = append(out, s.searchWines(nq, "")...)
		if len(out) == 0 {
			out = s.searchTypo(strings.Fields(nq))
		}
		if cru != "" {
			filtered := out[:0]
			for _, r := range out {
				if (r.Type == "" || r.Region == "burgundy") && r.Grade == cru {
					filtered = append(filtered, r)
				}
			}
			// Burgundy cru qualifiers must not reinterpret Bordeaux or Champagne searches.
			original := normalize(q)
			for _, r := range append(s.searchExtras(original, ""), s.searchWines(original, "")...) {
				if r.Region != "burgundy" {
					filtered = append(filtered, r)
				}
			}
			out = filtered
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Score != out[j].Score {
			return out[i].Score > out[j].Score
		}
		return out[i].Name < out[j].Name
	})
	if len(out) > limit {
		out = out[:limit]
	}
	if out == nil {
		out = []Result{}
	}
	return out
}

func (s *Server) finish(e *Entry, best float64) float64 {
	if !e.Drawn {
		best -= 10
	}
	return best + gradeBoost[e.Grade]
}

func (s *Server) searchLatin(nq string) []Result {
	words := strings.Fields(nq)
	var out []Result
	for _, k := range s.folded {
		best := 0.0
		for i, key := range k.keys {
			sc := 0.0
			switch {
			case key == nq:
				sc = 100
			case strings.HasPrefix(key, nq):
				sc = 80
			case strings.Contains(" "+key, " "+nq):
				sc = 60
			case strings.Contains(key, nq):
				sc = 40
			default:
				// every query word must start a word of the key
				all := true
				for _, w := range words {
					if !strings.Contains(" "+key, " "+w) {
						all = false
						break
					}
				}
				if all {
					sc = 30
				}
			}
			if i > 0 {
				sc -= 2 // prefer the display name
			}
			if sc > best {
				best = sc
			}
		}
		if best > 0 {
			out = append(out, s.result(k.entry, s.finish(k.entry, best)))
		}
	}
	return out
}

func (s *Server) searchKo(fq string) []Result {
	if fq == "" {
		return nil
	}
	var out []Result
	for _, k := range s.folded {
		sc := 0.0
		switch {
		case k.ko == "":
		case k.ko == fq:
			sc = 100
		case strings.HasPrefix(k.ko, fq):
			sc = 80
		case strings.Contains(k.ko, fq):
			sc = 60
		case k.koVil != "" && strings.HasPrefix(k.koVil, fq):
			sc = 20
		}
		if sc > 0 {
			out = append(out, s.result(k.entry, s.finish(k.entry, sc)))
		}
	}
	return out
}

// searchTypo matches when every query word is within edit distance of a
// word of the entry: 1 for 4-6 letters, 2 for longer words.
func (s *Server) searchTypo(words []string) []Result {
	var out []Result
	for _, k := range s.folded {
		cost := 0
		ok := true
		for _, w := range words {
			max := typoMax(w)
			best := max + 1
			for _, kw := range k.words {
				if d := editDistance(w, kw, max); d < best {
					best = d
				}
			}
			if best > max {
				ok = false
				break
			}
			cost += best
		}
		if !ok {
			continue
		}
		sc := 25 - float64(cost)*3
		// the query reads as the display name itself ("meursalt" → Meursault)
		if len(k.name) == len(words) && fuzzyAll(words, k.name) {
			sc += 5
		}
		out = append(out, s.result(k.entry, s.finish(k.entry, sc)))
	}
	return out
}

// typoMax is the edit distance a query word of this length may be off by.
func typoMax(w string) int {
	switch n := len([]rune(w)); {
	case n >= 7:
		return 2
	case n >= 4:
		return 1
	}
	return 0
}

// fuzzyAll reports whether every query word is close to one of words.
func fuzzyAll(query, words []string) bool {
	for _, q := range query {
		ok := false
		for _, w := range words {
			if editDistance(q, w, typoMax(q)) <= typoMax(q) {
				ok = true
				break
			}
		}
		if !ok {
			return false
		}
	}
	return true
}

// searchKoTypo allows one syllable off in a Korean reading (탕/탱), two
// for long ones.
func (s *Server) searchKoTypo(fq string) []Result {
	n := len([]rune(fq))
	max := 0
	switch {
	case n >= 7:
		max = 2
	case n >= 3:
		max = 1
	}
	if max == 0 {
		return nil
	}
	var out []Result
	for _, k := range s.folded {
		if k.ko == "" {
			continue
		}
		if d := editDistance(fq, k.ko, max); d <= max {
			out = append(out, s.result(k.entry, s.finish(k.entry, 25-float64(d)*3)))
		}
	}
	return out
}

// editDistance is the Damerau (adjacent swap) Levenshtein distance,
// giving up early with max+1 once it cannot stay within max.
func editDistance(a, b string, max int) int {
	ra, rb := []rune(a), []rune(b)
	if d := len(ra) - len(rb); d > max || -d > max {
		return max + 1
	}
	prev2 := make([]int, len(rb)+1)
	prev := make([]int, len(rb)+1)
	cur := make([]int, len(rb)+1)
	for j := range prev {
		prev[j] = j
	}
	for i := 1; i <= len(ra); i++ {
		cur[0] = i
		rowMin := cur[0]
		for j := 1; j <= len(rb); j++ {
			c := 1
			if ra[i-1] == rb[j-1] {
				c = 0
			}
			v := min(prev[j]+1, cur[j-1]+1, prev[j-1]+c)
			if i > 1 && j > 1 && ra[i-1] == rb[j-2] && ra[i-2] == rb[j-1] {
				v = min(v, prev2[j-2]+1)
			}
			cur[j] = v
			rowMin = min(rowMin, v)
		}
		if rowMin > max {
			return max + 1
		}
		prev2, prev, cur = prev, cur, prev2
	}
	return prev[len(rb)]
}
