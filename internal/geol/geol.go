// Package geol groups BRGM BD Charm-50 legend entries into a small set of
// rock types with Korean labels. The original French description is kept
// next to the label; the grouping is a learning aid, not a geological map.
package geol

import (
	"fmt"
	"math"
	"strconv"
	"strings"
)

// Lith is a rock-type group.
type Lith struct {
	Key string `json:"key"`
	Ko  string `json:"ko"`
}

// Liths in classification order: the first matching rule wins, so the
// specific superficial deposits come before the bedrock words they contain.
var Liths = []Lith{
	{"water", "수면"},
	{"made", "인공 매립지"},
	{"scree", "붕적층·사면 퇴적물"},
	{"alluvium", "충적층"},
	{"silt", "실트·풍성 퇴적물"},
	{"tufa", "석회화(투파)"},
	{"marl-limestone", "이회토·석회암 교호"},
	{"marl", "이회토"},
	{"chalk", "백악"},
	{"limestone", "석회암"},
	{"clay", "점토"},
	{"sand", "모래·사암"},
	{"crystalline", "화성암·변성암"},
	{"other", "기타"},
}

var rules = []struct {
	key   string
	words []string
}{
	{"water", []string{"lacs, étangs", "cours d'eau", "réseau hydro"}},
	{"made", []string{"anthropique", "remblai", "terrils"}},
	{"scree", []string{"colluvion", "eboulis", "éboulis", "glissement", "cryoclast", "grèze", "cônes de déjection", "formations de versants"}},
	{"alluvium", []string{"alluvion", "terrasse", "fluvia", "fluvio"}},
	{"silt", []string{"limon", "loess", "lœss", "sables éoliens"}},
	{"tufa", []string{"tuf carbonaté", "tuff carbonaté", "travertin"}},
	{"chalk", []string{"craie"}},
	{"sand", []string{"dune", "poudingue", "molasse"}},
	{"crystalline", []string{"granit", "rhyolit", "migmat", "gneiss", "diorite", "gabbro", "basalt", "shoshon", "micaschiste", "schistes tachet", "cornéenne", "filons de quartz", "volcan", "dacit", "anatexite", "dolérite", "pegmatite", "ignimbrite"}},
}

// Classify returns the rock-type key of a legend description.
func Classify(descr string) string {
	l := strings.ToLower(descr)
	if strings.TrimSpace(l) == "hydro" {
		return "water"
	}
	for _, r := range rules {
		for _, w := range r.words {
			if strings.Contains(l, w) {
				return r.key
			}
		}
	}
	// Bedrock: use the order of the words, the first one names the dominant
	// rock ("Marnes et calcaires ..." vs "Calcaires ... et marnes").
	marl := index(l, "marne", "marno")
	lime := index(l, "calcaire", "oolith", "dalle", "dolomi", "lumachel", "calcarénite", "entroque")
	clay := index(l, "argile", "argileu")
	sand := index(l, "sable", "grès", "gréseu", "conglom", "arkos", "falun", "meulière", "silex")
	switch {
	case marl >= 0 && lime >= 0:
		return "marl-limestone"
	case marl >= 0:
		return "marl"
	case lime >= 0:
		return "limestone"
	case clay >= 0:
		return "clay"
	case sand >= 0:
		return "sand"
	}
	return "other"
}

func index(s string, words ...string) int {
	best := -1
	for _, w := range words {
		if i := strings.Index(s, w); i >= 0 && (best < 0 || i < best) {
			best = i
		}
	}
	return best
}

// stages are the stratigraphic names found in the Burgundy and Gironde
// legends, with their Korean readings.
var stages = []struct{ fr, ko string }{
	{"aalénien", "알레니안"}, {"bajocien", "바조시안"}, {"bathonien", "바토니안"}, {"callovien", "칼로비안"},
	{"oxfordien", "옥스포디안"}, {"rauracien", "옥스포디안"}, {"kimméridgien", "키메리지안"}, {"kimm", "키메리지안"},
	{"portlandien", "포틀랜디안"}, {"tithonien", "티토니안"},
	{"hettangien", "헤탕지안"}, {"sinémurien", "시네뮤리안"}, {"lotharingien", "시네뮤리안"}, {"carixien", "플린스바키안"},
	{"pliensbachien", "플린스바키안"}, {"domérien", "플린스바키안"}, {"toarcien", "토아르시안"}, {"rhétien", "레티안"},
	{"valanginien", "발랑지니안"}, {"hauterivien", "오트리비안"}, {"barrémien", "바레미안"}, {"aptien", "앱티안"},
	{"albien", "알비안"}, {"cénomanien", "세노마니안"}, {"cénoma", "세노마니안"}, {"turonien", "투로니안"},
	{"coniacien", "코니아시안"}, {"santonien", "산토니안"}, {"campanien", "캄파니안"},
	{"éocène", "에오세"}, {"oligocène", "올리고세"}, {"stampien", "올리고세"}, {"miocène", "마이오세"},
	{"aquitanien", "마이오세"}, {"burdigalien", "마이오세"}, {"pliocène", "플라이오세"}, {"villafranchien", "빌라프랑키안"},
	{"stéphanien", "석탄기"}, {"dinantien", "석탄기"}, {"tournaisien", "석탄기"}, {"viséen", "석탄기"},
}

// Stage returns the Korean name of the first stratigraphic stage mentioned.
func Stage(descr string) string {
	l := strings.ToLower(descr)
	best, ko := -1, ""
	for _, s := range stages {
		if i := strings.Index(l, s.fr); i >= 0 && (best < 0 || i < best) {
			best, ko = i, s.ko
		}
	}
	return ko
}

// Label is the Korean display name: stage + rock type ("바조시안 석회암").
func Label(descr string) string {
	k := Classify(descr)
	name := ""
	for _, l := range Liths {
		if l.Key == k {
			name = l.Ko
		}
	}
	if s := Stage(descr); s != "" && k != "water" && k != "made" {
		return s + " " + name
	}
	return name
}

// fallback colours per rock type, for units the BRGM map draws with a
// pattern only (CMYK -1)
var fallback = map[string]string{
	"scree": "#e6dcc3", "alluvium": "#f1ecd2", "silt": "#efe3b8", "made": "#d6d6d6", "water": "#bcd7ea",
	"tufa": "#e9e1c9", "marl-limestone": "#c9d9b0", "marl": "#b9cfa8", "chalk": "#d7e6c3",
	"limestone": "#a9c7e0", "clay": "#e5cfae", "sand": "#f2df9e", "crystalline": "#e8a6a6", "other": "#dddddd",
}

// CMYKHex converts the BRGM CMYK percentages (C_FOND, M_FOND, J_FOND,
// N_FOND) to an sRGB hex colour; missing fills (-1) fall back to the
// rock-type colour of lith.
func CMYKHex(c, m, y, k, lith string) string {
	missing := false
	f := func(s string) float64 {
		v, _ := strconv.ParseFloat(strings.TrimSpace(s), 64)
		if v < 0 {
			missing = true
		}
		return math.Min(1, math.Max(0, v/100))
	}
	cc, mm, yy, kk := f(c), f(m), f(y), f(k)
	if missing {
		if h, ok := fallback[lith]; ok {
			return h
		}
		return fallback["other"]
	}
	ch := func(v float64) int { return int(255*(1-v)*(1-kk) + 0.5) }
	return fmt.Sprintf("#%02x%02x%02x", ch(cc), ch(mm), ch(yy))
}

// Latin1 decodes the ISO-8859-1 DBF text of the BRGM export.
func Latin1(s string) string {
	b := []byte(s)
	r := make([]rune, len(b))
	for i, c := range b {
		r[i] = rune(c)
	}
	return string(r)
}
