package server

import (
	"fmt"
	"strings"
)

// Label reading for the optional layers: Bordeaux châteaux and
// appellations, and lieux-dits named on village labels.

// labelKeyBx is one way a château or Bordeaux appellation is written.
type labelKeyBx struct {
	words []string
	ch    *Chateau
	bx    *BxEntry
}

func (s *Server) buildBxKeys() {
	x := &s.ext
	x.bxKeys = nil
	for i := range x.bx.Chateaux {
		c := &x.bx.Chateaux[i]
		w := foldWords(c.Name)
		x.bxKeys = append(x.bxKeys, labelKeyBx{words: w, ch: c})
		// "Lafite Rothschild" without "Château"; one-word rests are left
		// out so that "Margaux" stays the appellation
		if len(w) >= 3 && w[0] == "chateau" {
			x.bxKeys = append(x.bxKeys, labelKeyBx{words: w[1:], ch: c})
		}
	}
	for i := range x.bx.Entries {
		e := &x.bx.Entries[i]
		names := append([]string{e.Name, e.Official}, e.Aliases...)
		names = append(names, strings.Split(e.Official, " ou ")...)
		for _, n := range names {
			if w := foldWords(n); len(w) > 0 {
				x.bxKeys = append(x.bxKeys, labelKeyBx{words: w, bx: e})
			}
		}
	}
}

// words of a Bordeaux label that state a classification
var bxGradeWords = map[string]bool{
	"grand": true, "cru": true, "crus": true, "classe": true, "classes": true, "premier": true, "premiers": true,
	"1er": true, "deuxieme": true, "2eme": true, "troisieme": true, "3eme": true, "quatrieme": true, "4eme": true,
	"cinquieme": true, "5eme": true, "superieur": true, "bourgeois": true, "en": true, "1855": true,
}

// spanMatch finds the longest key spelled out as consecutive tokens among
// the indexes in idx (ascending, token positions).
func spanMatch(toks []token, idx []int, keys [][]string) (key, start, end int) {
	key, start, end = -1, -1, -1
	best := 0
	for ki, k := range keys {
		n := len(k)
		if n <= best || n > len(idx) {
			continue
		}
		for st := 0; st+n <= len(idx); st++ {
			ok := true
			for j := 0; j < n; j++ {
				// consecutive in the label, not just in idx
				if toks[idx[st+j]].fold != k[j] || (j > 0 && idx[st+j] != idx[st+j-1]+1) {
					ok = false
					break
				}
			}
			if ok {
				key, start, end, best = ki, idx[st], idx[st+n-1]+1, n
				break
			}
		}
	}
	return
}

// parseBordeaux reads a Bordeaux label. It applies when a classified
// château is named, or a Bordeaux appellation spells more words than the
// best Burgundy name (burgLen).
func (s *Server) parseBordeaux(q string, toks []token, burgLen int) (LabelResult, bool) {
	if s.ext.bx == nil {
		return LabelResult{}, false
	}
	var all []int
	for i, t := range toks {
		if !isYear(t.fold) {
			all = append(all, i)
		}
	}
	var chKeys, bxKeys [][]string
	var chRef []*Chateau
	var bxRef []*BxEntry
	for _, k := range s.ext.bxKeys {
		if k.ch != nil {
			chKeys, chRef = append(chKeys, k.words), append(chRef, k.ch)
		} else {
			bxKeys, bxRef = append(bxKeys, k.words), append(bxRef, k.bx)
		}
	}
	role := make([]string, len(toks))
	var ch *Chateau
	var wine *WineRef
	// a château's own wine name first ("Carruades de Lafite"), then the château
	var wKeys [][]string
	for _, k := range s.content.bxWineKeys {
		wKeys = append(wKeys, k.words)
	}
	if k, st, en := spanMatch(toks, all, wKeys); k >= 0 {
		bk := s.content.bxWineKeys[k]
		ch = bk.ch
		r := bk.w.ref("estate")
		wine = &r
		for i := st; i < en; i++ {
			role[i] = "wine"
		}
	} else if k, st, en := spanMatch(toks, all, chKeys); k >= 0 {
		ch = chRef[k]
		wine = s.estateWine(ch)
		for i := st; i < en; i++ {
			role[i] = "chateau"
		}
	}
	var rest []int
	for _, i := range all {
		if role[i] == "" {
			rest = append(rest, i)
		}
	}
	var bx *BxEntry
	bxLen := 0
	if k, st, en := spanMatch(toks, rest, bxKeys); k >= 0 {
		bx = bxRef[k]
		bxLen = len(bxKeys[k])
		for i := st; i < en; i++ {
			role[i] = "appellation"
		}
	}
	if ch == nil && (bx == nil || bxLen < burgLen || bxLen == 0) {
		return LabelResult{}, false
	}
	for i, t := range toks {
		switch {
		case role[i] != "":
		case isYear(t.fold):
			role[i] = "year"
		case bxGradeWords[t.fold] && t.fold != "en":
			role[i] = "grade"
		}
	}
	res := LabelResult{Input: q, Notes: []string{}, Candidates: []Result{}, Chateau: ch, Bordeaux: bx, Wine: wine}
	parts, unknown := finishParts(q, toks, role)
	res.Parts = parts
	if ch != nil && bx == nil && ch.AOC != "" {
		res.Bordeaux = s.ext.bxByID[ch.AOC]
	}
	n := []string{"보르도는 부르고뉴와 달리 밭이 아니라 샤토(생산자)에 등급을 매깁니다."}
	if wine != nil && wine.Role != "" && wine.Role != "grand_vin" {
		n = append(n, fmt.Sprintf("%s는 %s의 %s입니다.", wine.Name, ch.Name, roleKo[wine.Role]))
	}
	if ch != nil {
		n = append(n, fmt.Sprintf("%s: %s 샤토입니다.", ch.Name, ch.Rank))
		if e := s.ext.bxByID[ch.AOC]; e != nil {
			n = append(n, fmt.Sprintf("샤토 위치는 %s(%s) AOC 안입니다.", e.Name, e.Ko))
			if bx != nil && bx.ID != e.ID && bx.Tier >= e.Tier {
				n = append(n, fmt.Sprintf("라벨의 %s와 샤토 위치의 AOC(%s)가 다릅니다. 샤토가 다른 AOC에도 밭을 가졌을 수 있습니다.", bx.Name, e.Name))
			}
		} else if ch.LonLat == nil {
			n = append(n, "이 샤토는 아직 위치 좌표를 확인하지 못했습니다.")
		}
	}
	if bx != nil && ch == nil {
		tier := map[int]string{0: "광역", 1: "지구", 2: "코뮌"}[bx.Tier]
		n = append(n, fmt.Sprintf("%s(%s)는 보르도 %s 단위 AOC입니다.", bx.Name, bx.Ko, tier))
	}
	if len(unknown) > 0 {
		n = append(n, "'"+strings.Join(unknown, " ")+"'는 해석하지 못했습니다. 세컨드 와인이나 생산자가 붙인 이름일 수 있습니다.")
	}
	res.Notes = n
	return res, true
}

// matchLieuDit marks a lieu-dit of the matched village named in the
// label's unassigned tokens ("Gevrey-Chambertin En Champs").
func (s *Server) matchLieuDit(m *Entry, toks []token, role []string) *LieuDit {
	cands := s.ext.ldByVillage[m.Village]
	if len(cands) == 0 {
		return nil
	}
	var free []int
	for i := range toks {
		if role[i] == "" {
			free = append(free, i)
		}
	}
	var keys [][]string
	var refs []*LieuDit
	for _, l := range cands {
		for _, n := range []string{l.Name, l.Cadastre} {
			w := foldWords(n)
			keys, refs = append(keys, w), append(refs, l)
			if len(w) >= 2 && (w[0] == "les" || w[0] == "le" || w[0] == "la") {
				keys, refs = append(keys, w[1:]), append(refs, l)
			}
		}
	}
	k, st, en := spanMatch(toks, free, keys)
	if k < 0 {
		return nil
	}
	// a single stop word ("en", "la") alone is not a name
	if en-st == 1 && labelStop[toks[st].fold] {
		return nil
	}
	for i := st; i < en; i++ {
		role[i] = "lieudit"
	}
	return refs[k]
}

func (s *Server) lieuDitNotes(m *Entry, l *LieuDit) []string {
	if l == nil {
		var n []string
		if m != nil && m.Grade == "village" && m.Kind == "app" {
			if c := len(s.villageLieux(m.ID)); c > 0 {
				n = append(n, fmt.Sprintf("이 마을 AOC 구역(1er·그랑 크뤼 제외)에는 리외디 %d개가 있습니다. 와인은 이 구역 안의 밭에서 나옵니다.", c))
			}
		}
		return n
	}
	n := []string{fmt.Sprintf("%s는 %s의 리외디(이름 있는 밭)입니다. 마을 등급 와인도 라벨에 리외디 이름을 함께 쓸 수 있습니다.", l.Name, l.Commune)}
	if l.Grade == "premier" || l.Grade == "grand" {
		share := 0.0
		for _, o := range l.Overlaps {
			if o.ID == l.Main {
				share = o.Share
			}
		}
		if e := s.byID[l.Main]; e != nil {
			n = append(n, fmt.Sprintf("이 리외디의 %.0f%%는 %s 구역입니다. 라벨에 1er·그랑 크뤼 표기가 없으면 마을 등급 부분의 포도입니다.", share*100, e.Name))
		}
	}
	return n
}

// villageLieux returns the lieux-dits mostly in a village appellation.
func (s *Server) villageLieux(id string) []LdBrief {
	var out []LdBrief
	for _, b := range s.ext.ldByEntry[id] {
		if b.Main == id {
			out = append(out, b)
		}
	}
	return out
}

// finishParts assigns the remaining roles (terms, stop words, unknown) and
// groups consecutive tokens with the same role into parts.
func finishParts(q string, toks []token, role []string) ([]LabelPart, []string) {
	var unknown []string
	for i := 0; i < len(toks); i++ {
		if role[i] != "" {
			continue
		}
		f := toks[i].fold
		if i+1 < len(toks) && role[i+1] == "" {
			if _, ok := labelTerms[f+" "+toks[i+1].fold]; ok {
				role[i], role[i+1] = "term", "term"
				i++
				continue
			}
		}
		if _, ok := labelTerms[f]; ok {
			role[i] = "term"
		} else if labelStop[f] {
			role[i] = "stop"
		} else {
			role[i] = "unknown"
			unknown = append(unknown, toks[i].orig)
		}
	}
	parts := []LabelPart{}
	for i := 0; i < len(toks); {
		j := i + 1
		for j < len(toks) && role[j] == role[i] {
			j++
		}
		if role[i] != "stop" {
			// the label's own spelling, hyphens included
			p := LabelPart{Text: strings.TrimSpace(q[toks[i].start:toks[j-1].end]), Role: role[i]}
			if role[i] == "term" {
				p.Note = labelTerms[normalize(p.Text)]
			}
			parts = append(parts, p)
		}
		i = j
	}
	return parts, unknown
}
