// Package aoc turns INAO delimitation records into Burgundy map entries:
// one entry per appellation or complementary denomination, classified into
// the four-level Burgundy hierarchy.
package aoc

import (
	"sort"
	"strings"
)

// Grade is the Burgundy classification level.
type Grade int

const (
	Regional Grade = iota
	Village
	Premier
	Grand
)

func (g Grade) String() string {
	return [...]string{"regional", "village", "premier", "grand"}[g]
}

// Region is the Burgundy sub-region used by the navigation tree.
type Region string

const (
	Chablis     Region = "chablis"     // Chablis & Grand Auxerrois
	CoteNuits   Region = "cote-nuits"  // Côte de Nuits
	CoteBeaune  Region = "cote-beaune" // Côte de Beaune
	Chalonnaise Region = "chalonnaise" // Côte Chalonnaise
	Maconnais   Region = "maconnais"
	AllRegions  Region = "bourgogne" // regional appellations spanning several
)

// RegionNames are the Korean labels of the sub-regions.
var RegionNames = map[Region]string{
	Chablis:     "샤블리·오세루아",
	CoteNuits:   "코트 드 뉘",
	CoteBeaune:  "코트 드 본",
	Chalonnaise: "코트 샬로네즈",
	Maconnais:   "마코네",
	AllRegions:  "부르고뉴 광역",
}

// villages maps the 44 Burgundy village appellations to their sub-region.
var villages = map[string]Region{
	"Chablis": Chablis, "Petit Chablis": Chablis, "Irancy": Chablis, "Saint-Bris": Chablis, "Vézelay": Chablis,
	"Marsannay": CoteNuits, "Fixin": CoteNuits, "Gevrey-Chambertin": CoteNuits, "Morey-Saint-Denis": CoteNuits,
	"Chambolle-Musigny": CoteNuits, "Vougeot": CoteNuits, "Vosne-Romanée": CoteNuits, "Nuits-Saint-Georges": CoteNuits,
	"Côte de Nuits-Villages ou Vins fins de la Côte de Nuits": CoteNuits,
	"Ladoix": CoteBeaune, "Aloxe-Corton": CoteBeaune, "Pernand-Vergelesses": CoteBeaune, "Chorey-lès-Beaune": CoteBeaune,
	"Savigny-lès-Beaune": CoteBeaune, "Beaune": CoteBeaune, "Pommard": CoteBeaune, "Volnay": CoteBeaune,
	"Monthélie": CoteBeaune, "Auxey-Duresses": CoteBeaune, "Saint-Romain": CoteBeaune, "Meursault": CoteBeaune,
	"Blagny": CoteBeaune, "Puligny-Montrachet": CoteBeaune, "Saint-Aubin": CoteBeaune, "Chassagne-Montrachet": CoteBeaune,
	"Santenay": CoteBeaune, "Maranges": CoteBeaune, "Côte de Beaune": CoteBeaune, "Côte de Beaune-Villages": CoteBeaune,
	"Bouzeron": Chalonnaise, "Rully": Chalonnaise, "Mercurey": Chalonnaise, "Givry": Chalonnaise, "Montagny": Chalonnaise,
	"Viré-Clessé": Maconnais, "Pouilly-Fuissé": Maconnais, "Pouilly-Loché": Maconnais, "Pouilly-Vinzelles": Maconnais,
	"Saint-Véran": Maconnais,
}

// umbrellas are village-level appellations that overlap other villages; they
// are drawn below the specific ones.
var umbrellas = map[string]bool{
	"Côte de Beaune-Villages":                                 true,
	"Côte de Nuits-Villages ou Vins fins de la Côte de Nuits": true,
}

// grands maps each grand cru appellation to the village it is learned with.
var grands = map[string]string{
	"Chablis Grand Cru": "Chablis",
	"Chambertin":        "Gevrey-Chambertin", "Chambertin-Clos de Bèze": "Gevrey-Chambertin",
	"Chapelle-Chambertin": "Gevrey-Chambertin", "Charmes-Chambertin": "Gevrey-Chambertin",
	"Mazoyères-Chambertin": "Gevrey-Chambertin", "Griotte-Chambertin": "Gevrey-Chambertin",
	"Latricières-Chambertin": "Gevrey-Chambertin", "Mazis-Chambertin": "Gevrey-Chambertin",
	"Ruchottes-Chambertin": "Gevrey-Chambertin",
	"Clos de la Roche":     "Morey-Saint-Denis", "Clos Saint-Denis": "Morey-Saint-Denis",
	"Clos des Lambrays": "Morey-Saint-Denis", "Clos de Tart": "Morey-Saint-Denis",
	"Bonnes-Mares": "Chambolle-Musigny", "Musigny": "Chambolle-Musigny",
	"Clos de Vougeot ou Clos Vougeot": "Vougeot",
	"Echezeaux":                       "Vosne-Romanée", "Grands-Echezeaux": "Vosne-Romanée", "Richebourg": "Vosne-Romanée",
	"Romanée-Conti": "Vosne-Romanée", "La Romanée": "Vosne-Romanée", "Romanée-Saint-Vivant": "Vosne-Romanée",
	"La Tâche": "Vosne-Romanée", "La Grande Rue": "Vosne-Romanée",
	"Corton": "Aloxe-Corton", "Corton-Charlemagne": "Aloxe-Corton", "Charlemagne": "Aloxe-Corton",
	"Montrachet": "Puligny-Montrachet", "Chevalier-Montrachet": "Puligny-Montrachet",
	"Bâtard-Montrachet": "Puligny-Montrachet", "Bienvenues-Bâtard-Montrachet": "Puligny-Montrachet",
	"Criots-Bâtard-Montrachet": "Chassagne-Montrachet",
}

// drawnRegional are the regional appellations shown on the map. The other
// regional appellations (aligoté, crémant, ...) cover the same ground and
// are kept for search only.
var drawnRegional = map[string]bool{"Bourgogne": true, "Mâcon": true}

// regionalApps is every regional appellation kept from the INAO file.
var regionalApps = map[string]bool{
	"Bourgogne": true, "Mâcon": true, "Bourgogne aligoté": true, "Bourgogne Passe-tout-grains": true,
	"Bourgogne mousseux": true, "Crémant de Bourgogne": true,
	"Coteaux Bourguignons ou Bourgogne grand ordinaire ou Bourgogne ordinaire": true,
}

// Departments are the INSEE prefixes of Burgundy's wine departments.
var Departments = []string{"21", "71", "89"}

// BurgundyCommuneCode recovers the two unchanged Ladoix codes omitted from the
// INAO 2026-11-09 export. Do not apply the historical code to other communes.
func BurgundyCommuneCode(a map[string]string) string {
	code := a["insee"]
	if code == "" && a["app"] == "Ladoix" {
		switch a["insee2011"] {
		case "21368", "21606":
			return a["insee2011"]
		}
	}
	return code
}

// Keep reports whether an INAO record belongs to the Burgundy map.
func Keep(a map[string]string) bool {
	if a["type_prod"] != "Vins" {
		return false
	}
	ok := false
	code := BurgundyCommuneCode(a)
	for _, d := range Departments {
		if strings.HasPrefix(code, d) {
			ok = true
		}
	}
	if !ok {
		return false
	}
	app := a["app"]
	_, v := villages[app]
	_, g := grands[app]
	return v || g || regionalApps[app]
}

// Entry is one appellation or denomination, possibly spread over several
// communes (one INAO record per commune).
type Entry struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`             // display name
	Climat   string   `json:"climat,omitempty"` // lieu-dit part for premier/grand sub-climats
	Official string   `json:"official"`         // full INAO denomination
	Aliases  []string `json:"aliases,omitempty"`
	App      string   `json:"app"`
	Grade    Grade    `json:"-"`
	GradeKey string   `json:"grade"`
	Village  string   `json:"village"`
	Region   Region   `json:"region"`
	Communes []string `json:"communes"`
	// Kind: "app" = the appellation itself, "denom" = a named climat or
	// complementary geographic name, "aggregate" = the whole premier cru area
	// of a village without a climat name.
	Kind   string `json:"kind"`
	Drawn  bool   `json:"drawn"`
	Parent string `json:"parent,omitempty"`
	// Rank orders features of the same grade: higher draws on top.
	Rank int `json:"-"`
	// Approx: the boundary is not from INAO but reconstructed (Chablis
	// premier cru climats from cadastre lieux-dits).
	Approx bool `json:"approx,omitempty"`
}

// Classify derives the entry key and metadata of one INAO record.
func Classify(a map[string]string) Entry {
	app, denom := a["app"], a["denom"]
	official := denom
	if official == "" {
		official = app
	}
	e := Entry{App: app, Official: official, Kind: "app"}
	if denom != "" && denom != app {
		e.Kind = "denom"
	}
	switch {
	case grands[app] != "":
		e.Grade = Grand
		e.Village = grands[app]
		e.Name = displayName(app)
		if e.Kind == "denom" {
			if rest, ok := cut(denom, app+" "); ok {
				e.Climat = rest
				e.Name = denom
				e.Parent = slug(app)
				e.Rank = 1
			} else {
				e.Kind = "app"
			}
		}
		if app == "Chablis Grand Cru" && e.Climat != "" {
			e.Name = e.Climat
		}
	case strings.Contains(strings.ToLower(denom), " premier cru"):
		e.Grade = Premier
		i := strings.Index(strings.ToLower(denom), " premier cru")
		village, rest := denom[:i], denom[i+len(" premier cru"):]
		e.Village = village
		rest = strings.TrimSpace(rest)
		if rest == "" {
			e.Kind = "aggregate"
			e.Name = displayName(village) + " 1er Cru"
		} else {
			e.Climat = rest
			e.Name = rest
			e.Parent = slug(village + " premier cru")
			e.Rank = 1
		}
	case villages[app] != "":
		e.Grade = Village
		e.Village = app
		e.Name = displayName(official)
		if umbrellas[app] {
			e.Rank = -1
		}
		if e.Kind == "denom" {
			// "Auxey-Duresses ou Auxey-Duresses Côte de Beaune" is a labelling
			// variant of the village itself.
			if strings.HasPrefix(denom, app+" ou ") {
				e.Kind = "app"
			} else {
				e.Parent = slug(app)
			}
		}
	default:
		e.Grade = Regional
		e.Name = displayName(official)
		if e.Kind == "denom" {
			e.Parent = slug(app)
			e.Rank = 1
		}
	}
	e.GradeKey = e.Grade.String()
	e.Aliases = aliases(official)
	e.ID = slug(official)
	if e.Kind == "app" {
		e.ID = slug(app)
		e.Official = app
	}
	e.Region = villages[e.Village]
	if e.Grade == Regional {
		e.Region = regionalRegion(official)
	}
	e.Drawn = (e.Grade != Regional || drawnRegional[app]) && !variant(official)
	return e
}

// variant reports labelling sub-areas that repeat part of their parent's
// ground (colour restrictions, "completed by a climat name"); they stay
// searchable but are not drawn.
func variant(name string) bool {
	l := strings.ToLower(name)
	for _, s := range []string{"exclusif", "(blanc)", "(rosé)", "(rouge et blanc)", "complété par"} {
		if strings.Contains(l, s) {
			return true
		}
	}
	return false
}

// regionalRegion places named regional denominations in a sub-region.
func regionalRegion(name string) Region {
	switch {
	case strings.Contains(name, "Hautes Côtes de Nuits"), strings.Contains(name, "Le Chapitre"), strings.Contains(name, "Montrecul"):
		return CoteNuits
	case strings.Contains(name, "Hautes Côtes de Beaune"), strings.Contains(name, "Côte d'Or"), strings.Contains(name, "La Chapelle Notre-Dame"):
		return CoteBeaune
	case strings.Contains(name, "Côte Chalonnaise"), strings.Contains(name, "Couchois"):
		return Chalonnaise
	case strings.HasPrefix(name, "Mâcon"):
		return Maconnais
	case strings.Contains(name, "Chitry"), strings.Contains(name, "Coulanges"), strings.Contains(name, "Côte Saint-Jacques"),
		strings.Contains(name, "Auxerre"), strings.Contains(name, "Epineuil"), strings.Contains(name, "Tonnerre"):
		return Chablis
	}
	return AllRegions
}

// displayName keeps the first variant of "A ou B ou C" names.
func displayName(s string) string {
	first, _, _ := strings.Cut(s, " ou ")
	return first
}

func aliases(s string) []string {
	parts := strings.Split(s, " ou ")
	if len(parts) < 2 {
		return nil
	}
	return parts[1:]
}

func cut(s, prefix string) (string, bool) {
	if strings.HasPrefix(s, prefix) {
		return s[len(prefix):], true
	}
	return "", false
}

// Fold lowercases and strips French accents for matching.
func Fold(s string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(s) {
		switch r {
		case 'à', 'â', 'ä':
			r = 'a'
		case 'é', 'è', 'ê', 'ë':
			r = 'e'
		case 'î', 'ï':
			r = 'i'
		case 'ô', 'ö':
			r = 'o'
		case 'ù', 'û', 'ü':
			r = 'u'
		case 'ç':
			r = 'c'
		case 'ÿ':
			r = 'y'
		case 'œ':
			b.WriteString("oe")
			continue
		case '’':
			r = '\''
		}
		b.WriteRune(r)
	}
	return b.String()
}

// Slug is the entry ID form of a name.
func Slug(s string) string { return slug(s) }

func slug(s string) string {
	var b strings.Builder
	dash := false
	for _, r := range Fold(displayName(s)) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			b.WriteRune(r)
			dash = false
		} else if !dash && b.Len() > 0 {
			b.WriteByte('-')
			dash = true
		}
	}
	return strings.TrimRight(b.String(), "-")
}

// Group collects records into entries keyed by ID, merging communes.
func Group(attrs []map[string]string) (entries []*Entry, recordEntry []int) {
	byID := map[string]int{}
	recordEntry = make([]int, len(attrs))
	for i, a := range attrs {
		e := Classify(a)
		k, ok := byID[e.ID]
		if !ok {
			k = len(entries)
			byID[e.ID] = k
			ent := e
			entries = append(entries, &ent)
		}
		ent := entries[k]
		for _, al := range e.Aliases {
			if !contains(ent.Aliases, al) {
				ent.Aliases = append(ent.Aliases, al)
			}
		}
		if c := a["nomcom"]; c != "" && !contains(ent.Communes, c) {
			ent.Communes = append(ent.Communes, c)
		}
		recordEntry[i] = k
	}
	for _, e := range entries {
		sort.Strings(e.Communes)
	}
	return entries, recordEntry
}

func contains(xs []string, s string) bool {
	for _, x := range xs {
		if x == s {
			return true
		}
	}
	return false
}
