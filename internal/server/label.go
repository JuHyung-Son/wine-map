package server

import (
	"sort"
	"strings"
	"unicode"

	"winemap/internal/aoc"
)

// LabelPart is one recognised piece of a label, in label order.
type LabelPart struct {
	Text string `json:"text"`
	// village | grade | climat | appellation | term | year | unknown
	Role string `json:"role"`
	Note string `json:"note,omitempty"`
}

// LabelResult is /api/label: what a Burgundy label says.
type LabelResult struct {
	Input      string      `json:"input"`
	Match      *Result     `json:"match,omitempty"`
	Parts      []LabelPart `json:"parts"`
	Notes      []string    `json:"notes"`
	Candidates []Result    `json:"candidates"`
	// optional layers: the lieu-dit a village label names, the lieux-dits
	// of a village appellation, and Bordeaux châteaux/appellations
	LieuDit   *LieuDit  `json:"lieudit,omitempty"`
	LieuxDits []LdBrief `json:"lieuxdits,omitempty"`
	Chateau   *Chateau  `json:"chateau,omitempty"`
	Bordeaux  *BxEntry  `json:"bordeaux,omitempty"`
	// the producer the label names, and the wine the label reads as (its
	// wine from the matched place, or a Bordeaux château's wine)
	Producer *LabelProducer `json:"producer,omitempty"`
	Wine     *WineRef       `json:"wine,omitempty"`
}

// labelKey is one way an entry can be written on a label, as folded words
// without the "premier cru" / "grand cru" mention.
type labelKey struct {
	entry *Entry
	words []string
	// short keys are a climat name alone ("Les Charmes"): several villages
	// may share them
	short bool
	// "premier" / "grand" when the official name carried that mention
	cru string
}

// label tokens: the original piece and its folded form
type token struct {
	orig, fold string
	start, end int // byte offsets in the label
}

func isSep(r rune) bool { return unicode.IsSpace(r) || strings.ContainsRune("-'’.,;:/()\"", r) }

func tokenize(s string) []token {
	var out []token
	start := -1
	for i, r := range s + " " {
		switch {
		case isSep(r) && start >= 0:
			out = append(out, token{s[start:i], aoc.Fold(s[start:i]), start, i})
			start = -1
		case !isSep(r) && start < 0:
			start = i
		}
	}
	return out
}

func foldWords(s string) []string { return strings.Fields(normalize(s)) }

// stripCru drops the premier/grand cru words of a folded official name
// and reports which one it was.
func stripCru(w []string) ([]string, string) {
	out := make([]string, 0, len(w))
	cru := ""
	for i := 0; i < len(w); i++ {
		if i+1 < len(w) && (w[i] == "premier" || w[i] == "1er" || w[i] == "grand") && w[i+1] == "cru" {
			cru = map[string]string{"1er": "premier"}[w[i]]
			if cru == "" {
				cru = w[i]
			}
			i++
			continue
		}
		out = append(out, w[i])
	}
	return out, cru
}

func (s *Server) buildLabelKeys() {
	for i := range s.index.Entries {
		e := &s.index.Entries[i]
		add := func(v string, short bool) {
			w, cru := stripCru(foldWords(v))
			if len(w) == 0 {
				return
			}
			s.labelKeys = append(s.labelKeys, labelKey{e, w, short, cru})
			// labels often drop the article: "Corton Bressandes"
			var bare []string
			for _, x := range w {
				if x != "les" && x != "le" && x != "la" {
					bare = append(bare, x)
				}
			}
			if len(bare) > 0 && len(bare) < len(w) {
				s.labelKeys = append(s.labelKeys, labelKey{e, bare, short, cru})
			}
		}
		add(e.Official, false)
		for _, a := range e.Aliases {
			add(a, false)
		}
		if e.Climat != "" {
			add(e.Climat, true)
			if e.Village != "" {
				add(e.Village+" "+e.Climat, false)
			}
		}
		// "Clos de Vougeot ou Clos Vougeot": each half is a key
		if strings.Contains(e.Official, " ou ") {
			for _, half := range strings.Split(e.Official, " ou ") {
				add(half, false)
			}
		}
	}
}

// words a label carries that are not place names
var labelTerms = map[string]string{
	"vieilles vignes": "오래된 포도나무. 법적 기준이 없는 생산자 표기입니다.",
	"vieille vigne":   "오래된 포도나무. 법적 기준이 없는 생산자 표기입니다.",
	"monopole":        "한 생산자가 클리마 전체를 소유한다는 뜻입니다.",
	"cuvee":           "생산자가 붙인 퀴베(배합) 이름입니다.",
	"pinot noir":      "품종: 피노 누아 (부르고뉴 레드의 주 품종)",
	"chardonnay":      "품종: 샤르도네 (부르고뉴 화이트의 주 품종)",
	"gamay":           "품종: 가메",
	"rouge":           "레드 와인",
	"blanc":           "화이트 와인",
}

var labelStop = map[string]bool{
	"appellation": true, "controlee": true, "protegee": true, "origine": true, "aoc": true, "aop": true,
	"mis": true, "en": true, "bouteille": true, "au": true, "domaine": true, "par": true, "a": true, "vin": true,
	"de": true, "du": true, "des": true, "la": true, "le": true, "les": true, "et": true, "produit": true, "france": true,
}

func isYear(s string) bool {
	if len(s) != 4 || (s[:2] != "19" && s[:2] != "20") {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

// ParseLabel reads a label such as "Gevrey-Chambertin 1er Cru Les
// Cazetiers 2019": it finds the most specific INAO name the label spells
// out, labels each piece (village, grade, climat…) and explains how the
// label is built. A bare climat name that several villages share gives
// candidates instead of a match.
func (s *Server) ParseLabel(q string) LabelResult {
	res := LabelResult{Input: q, Parts: []LabelPart{}, Notes: []string{}, Candidates: []Result{}}
	toks := tokenize(q)
	if len(toks) == 0 {
		return res
	}

	// roles, by token index; mark the producer, grade words and years first
	role := make([]string, len(toks))
	prod, ps, pe := s.findProducer(toks)
	for i := ps; i < pe; i++ {
		role[i] = "producer"
	}
	hasPremier, hasGrand := false, false
	var core []int // token indexes that may be place names
	for i := 0; i < len(toks); i++ {
		if role[i] == "producer" {
			continue
		}
		f := toks[i].fold
		next := ""
		if i+1 < len(toks) {
			next = toks[i+1].fold
		}
		switch {
		case (f == "1er" || f == "premier" || f == "1" && next == "er") && (next == "cru" || next == "er"):
			hasPremier = true
			role[i] = "grade"
			j := i + 1
			if f == "1" {
				j++ // "1 er cru"
			}
			for ; j < len(toks) && j <= i+2 && (toks[j].fold == "cru" || toks[j].fold == "er"); j++ {
				role[j] = "grade"
			}
			i = j - 1
		case f == "1er":
			hasPremier = true
			role[i] = "grade"
		case f == "grand" && next == "cru":
			hasGrand = true
			role[i], role[i+1] = "grade", "grade"
			i++
		case isYear(f):
			role[i] = "year"
		default:
			core = append(core, i)
		}
	}
	words := make([]string, len(core))
	for i, ti := range core {
		words[i] = toks[ti].fold
	}

	// longest key spelled out as consecutive words
	type hit struct {
		k          *labelKey
		start, end int // in words
	}
	var best []hit
	bestLen := 0
	for ki := range s.labelKeys {
		k := &s.labelKeys[ki]
		n := len(k.words)
		if n < bestLen || n > len(words) {
			continue
		}
		for st := 0; st+n <= len(words); st++ {
			if equalWords(words[st:st+n], k.words) {
				if n > bestLen {
					best, bestLen = best[:0], n
				}
				best = append(best, hit{k, st, st + n})
				break
			}
		}
	}

	// rank equally long hits: grade agreeing with the label, then drawn,
	// then full keys; a village (no "1er") beats its premier area
	pref := func(k *labelKey) int {
		e := k.entry
		p := 0
		// the official name says "grand/premier cru" but the label does not
		if k.cru == "grand" && !hasGrand || k.cru == "premier" && !hasPremier {
			p -= 6
		}
		switch {
		case hasPremier && e.Grade == "premier", hasGrand && e.Grade == "grand":
			p += 8
		case !hasPremier && e.Kind == "aggregate":
			p -= 8
		case hasPremier && e.Grade == "village":
			p -= 4
		}
		if e.Drawn {
			p += 2
		}
		return p
	}
	sort.SliceStable(best, func(i, j int) bool {
		pi, pj := pref(best[i].k), pref(best[j].k)
		if best[i].k.short != best[j].k.short {
			return !best[i].k.short
		}
		return pi > pj
	})
	if b, ok := s.parseBordeaux(q, toks, bestLen); ok {
		return b
	}
	var m *Entry
	var span hit
	ambiguous := false
	if len(best) > 0 {
		span = best[0]
		// a climat name without its village is ambiguous when other names
		// start with the same words ("Charmes": Charmes-Chambertin, Meursault…)
		if span.k.short {
			var close []Result
			for _, r := range s.Search(strings.Join(span.k.words, " "), 8) {
				if r.Score >= 55 && r.Type == "" {
					close = append(close, r)
				}
			}
			// the producer the label names makes one of them: "Roumier Amoureuses"
			var byProducer *Entry
			if len(close) > 1 && prod != nil {
				var mine []Result
				for _, c := range close {
					for _, w := range s.content.byPlace["climat:"+c.ID] {
						if w.Producer == prod.ID {
							mine = append(mine, c)
							break
						}
					}
				}
				if len(mine) == 1 {
					byProducer = s.byID[mine[0].ID]
				}
			}
			if byProducer != nil {
				m = byProducer
			} else if len(close) > 1 {
				res.Candidates = close
				ambiguous = true
			} else {
				m = span.k.entry
			}
		} else {
			m = span.k.entry
		}
	}
	if m == nil && len(res.Candidates) == 0 && len(words) > 0 {
		// nothing spelled out: names that contain the label's words
		res.Candidates = append(res.Candidates, s.Search(strings.Join(words, " "), 8)...)
	}
	if m == nil && len(res.Candidates) > 0 {
		for _, ti := range core {
			role[ti] = "climat"
		}
	}

	// place roles inside the matched span
	if m != nil {
		r := s.result(m, 0)
		res.Match = &r
		vil := foldWords(m.Village)
		for i := span.start; i < span.end; i++ {
			ti := core[i]
			off := i - span.start
			switch {
			case m.Grade == "village" || m.Grade == "regional" || m.Kind == "aggregate":
				role[ti] = "appellation"
			case m.Grade == "premier" && off < len(vil) && equalWords(span.k.words[:min(len(vil), len(span.k.words))], vil):
				role[ti] = "village"
			case m.Grade == "grand" && m.Village == "Chablis" && span.k.words[0] == "chablis" && off == 0:
				role[ti] = "appellation"
			default:
				role[ti] = "climat"
			}
		}
	}

	// A producer's cuvée can share a name with a different INAO climat.
	// Only an unambiguous full wine name may override the place-name parser.
	if w := exactProducerWine(prod, words); w != nil && w.Appellation != nil && w.Appellation.Kind == "climat" {
		if place := s.byID[w.Appellation.ID]; place != nil && (m == nil || m.ID != place.ID) {
			for _, ti := range core {
				role[ti] = "wine"
			}
			res.Parts, _ = finishParts(q, toks, role)
			r := s.result(place, 0)
			res.Match, res.Candidates = &r, []Result{}
			wr := w.ref("appellation")
			res.Wine = &wr
			res.Producer = &LabelProducer{ID: prod.ID, Name: prod.Name, Kind: prod.Kind, Wines: len(prod.Wines), Wine: &wr}
			res.Notes = s.labelNotes(place, hasPremier, hasGrand, nil, false, 0)
			res.Notes = append(res.Notes, "생산자의 등록 뀌베명과 일치합니다. 이름이 비슷한 밭이 아니라 해당 와인에 등록된 산지로 연결합니다.")
			return res
		}
	}

	// a lieu-dit named after a village or regional appellation
	var ld *LieuDit
	if m != nil && (m.Grade == "village" || m.Grade == "regional") {
		ld = s.matchLieuDit(m, toks, role)
		res.LieuDit = ld
	}
	if m != nil && m.Grade == "village" && m.Kind == "app" && ld == nil {
		res.LieuxDits = s.villageLieux(m.ID)
	}

	var unknown []string
	res.Parts, unknown = finishParts(q, toks, role)
	res.Notes = s.labelNotes(m, hasPremier, hasGrand, unknown, ambiguous, len(res.Candidates))
	res.Notes = append(res.Notes, s.lieuDitNotes(m, ld)...)
	if prod != nil {
		res.Producer = s.labelProducer(prod, m, ld)
		res.Wine = res.Producer.Wine
		res.Notes = append(res.Notes, s.producerNote(prod, m, res.Producer))
	}
	return res
}

func equalWords(a, b []string) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i] != b[i] {
			return false
		}
	}
	return true
}

// labelNotes explains the label in Korean, from the grade and what the
// label spelled out.
func (s *Server) labelNotes(m *Entry, hasPremier, hasGrand bool, unknown []string, ambiguous bool, candidates int) []string {
	var n []string
	if m == nil {
		switch {
		case ambiguous:
			n = append(n, "같은 이름이 여러 곳에 있습니다. 마을 이름까지 적으면 하나로 정해집니다.")
		case candidates > 0:
			n = append(n, "정확히 맞는 INAO 명칭이 없어 비슷한 이름을 보여줍니다.")
		default:
			n = append(n, "INAO 명칭과 맞는 부분을 찾지 못했습니다.")
		}
		return n
	}
	switch {
	case m.Grade == "grand" && m.Village == "Chablis":
		n = append(n, "샤블리 그랑 크뤼는 'Chablis Grand Cru' 뒤에 클리마 이름을 씁니다. 7개 클리마가 하나의 AOC입니다.")
	case m.Grade == "grand" && m.Parent != "":
		n = append(n, "그랑 크뤼 이름 뒤에 그 안의 클리마 이름을 붙인 표기입니다.")
	case m.Grade == "grand":
		n = append(n, "코트 도르의 그랑 크뤼는 라벨에 마을 이름 없이 그랑 크뤼 이름만 씁니다.")
	case m.Grade == "premier" && m.Kind == "aggregate":
		n = append(n, "클리마 이름 없이 마을 이름 + 1er Cru만 쓴 라벨입니다. 여러 1er Cru 클리마를 섞었을 때 흔히 이렇게 씁니다.")
	case m.Grade == "premier":
		n = append(n, "1er Cru는 마을 이름 + 1er Cru + 클리마 이름 순서로 씁니다.")
		if !hasPremier {
			n = append(n, "라벨에 1er Cru 표기가 없습니다. 이 이름은 INAO가 1er Cru 클리마로 정한 이름입니다.")
		}
	case m.Grade == "village":
		n = append(n, "마을 단위(빌라주) AOC입니다.")
		if gc := s.villageGrandCru(m.Village); gc != "" {
			n = append(n, "마을 이름 뒤의 "+gc+"는 이 마을 그랑 크뤼의 이름을 붙인 것입니다. 이 와인은 그랑 크뤼가 아니라 마을 등급입니다.")
		}
	case m.Grade == "regional":
		n = append(n, "부르고뉴 광역(레지오날) 등급입니다.")
	}
	if hasGrand && m.Grade != "grand" {
		n = append(n, "라벨의 Grand Cru 표기와 INAO 등급이 다릅니다. 표기를 다시 확인하세요.")
	}
	if hasPremier && m.Grade != "premier" {
		n = append(n, "라벨의 1er Cru 표기와 INAO 등급이 다릅니다. 표기를 다시 확인하세요.")
	}
	if len(unknown) > 0 && (m.Grade == "village" || m.Grade == "regional") {
		n = append(n, "'"+strings.Join(unknown, " ")+"'는 INAO 등급 명칭에 없습니다. 리외디(이름 있는 밭)나 생산자가 붙인 이름일 수 있습니다.")
	} else if len(unknown) > 0 {
		n = append(n, "'"+strings.Join(unknown, " ")+"'는 해석하지 못했습니다.")
	}
	return n
}

// villageGrandCru returns the grand cru whose name the village took
// ("Chambertin" for Gevrey-Chambertin), if any.
func (s *Server) villageGrandCru(village string) string {
	w := foldWords(village)
	for i := 1; i < len(w); i++ {
		suffix := strings.Join(w[i:], " ")
		for _, e := range s.index.Entries {
			if e.Grade == "grand" && e.Kind == "app" && normalize(e.Name) == suffix {
				return e.Name
			}
		}
	}
	return ""
}
