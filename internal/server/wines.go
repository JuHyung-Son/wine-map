package server

import (
	"fmt"
	"net/http"
	"slices"
	"sort"
	"strings"
)

// Producers and their wines, for every region. A wine names its places by
// reference ("kind:id"): the appellation on its label and the vineyards
// its grapes come from (climats, lieux-dits). A producer may itself be a
// place (a Bordeaux classified château, its "estate"). From these links the
// server joins the three every way round: producer -> wines -> places,
// place -> wines -> producers, wine -> producer and the other wines of its
// places.
//
// A new region adds its place kinds to placeRegion and resolvePlace.

// placeRegion: the region of each place kind.
var placeRegion = map[string]string{
	"priorat": "priorat", "climat": "burgundy", "lieudit": "burgundy",
	"commune": "champagne", "champagne-lieu": "champagne", "bx": "bordeaux", "chateau": "bordeaux", "rh": "rhone",
}

func set(v ...string) map[string]bool {
	m := map[string]bool{}
	for _, x := range v {
		m[x] = true
	}
	return m
}

var (
	producerKinds = set("domaine", "chateau", "maison", "winery")
	wineColours   = set("rouge", "blanc", "rose", "unknown")
	// grand_vin, second, third: a Bordeaux château's wines; empty elsewhere
	wineRoles  = set("", "grand_vin", "second", "third")
	wineStyles = set("", "sweet", "sparkling")
)

// ProducerProfile is sourced prose shared by producers in every region.
type ProducerProfile struct {
	Text    string   `json:"text_ko"`
	Sources []Source `json:"sources"`
}

// ExpertPick credits the selection, not a winery certification or review.
type ExpertPick struct {
	Title  string `json:"title"`
	Credit string `json:"credit"`
	URL    string `json:"url"`
}

// Producer is a domaine, château, maison or winery.
type Producer struct {
	ExpertPick    *ExpertPick      `json:"expert_pick,omitempty"`
	LocationArea  string           `json:"location_area,omitempty"` // containing map area, not a wine appellation
	Profile       *ProducerProfile `json:"profile,omitempty"`
	SearchAliases []string         `json:"search_aliases,omitempty"`
	ID            string           `json:"id"`
	Region        string           `json:"region"`
	Kind          string           `json:"kind"`
	Name          string           `json:"name"`
	Ko            string           `json:"ko,omitempty"`
	// commune of the cellar
	Village string `json:"village"`
	// the place the producer is, when it is one ("chateau:ch-…")
	Estate     string   `json:"estate,omitempty"`
	Site       string   `json:"site"`
	Sources    []string `json:"sources"`
	SourceType string   `json:"source_type,omitempty"`
	Accessed   string   `json:"accessed"`
	// cellar location: official address geocoded with BAN (null if unknown)
	Address            string      `json:"address,omitempty"`
	LonLat             *[2]float64 `json:"lonlat"`
	CoordSrc           string      `json:"coord_src,omitempty"`
	CoordEvidence      string      `json:"coord_evidence,omitempty"`
	Registration       string      `json:"registration,omitempty"`
	RegistrationSource string      `json:"registration_source,omitempty"`
	// appellations listed in an official directory, not cuvées
	Produced *ProducedList `json:"produced,omitempty"`
	Wines    []Wine        `json:"wines"`
}

// WineClassification is a sourced classification for a specific vintage range.
type WineClassification struct {
	Label     string `json:"label"`
	Vintages  string `json:"vintages"`
	SourceURL string `json:"source_url"`
}

// Wine is a producer wine (cuvée), or an explicitly marked registry brand.
type Wine struct {
	GeographicalUnits []string `json:"geographical_units,omitempty"`
	WineTerms         []string `json:"wine_terms,omitempty"`
	RecordKind        string   `json:"record_kind,omitempty"`
	ID                string   `json:"id"`
	Name              string   `json:"name"`
	Ko                string   `json:"ko,omitempty"`
	Role              string   `json:"role,omitempty"`
	Colour            string   `json:"colour"`
	Style             string   `json:"style,omitempty"`
	Grapes            []string `json:"grapes,omitempty"`
	// the appellation (or Burgundy climat) its label names
	Appellation string `json:"appellation,omitempty"`
	// the named vineyards its grapes come from; two or more is a blend
	Vineyards  []string `json:"vineyards,omitempty"`
	Monopole   *bool    `json:"monopole,omitempty"`
	SourceURL  string   `json:"source_url,omitempty"`
	SourceType string   `json:"source_type,omitempty"`
	Note       string   `json:"note,omitempty"`

	Classification *WineClassification `json:"classification,omitempty"`
}

// Place is a resolved place reference.
type Place struct {
	Designation string      `json:"designation,omitempty"`
	Ref         string      `json:"ref"`
	Kind        string      `json:"kind"`
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Grade       string      `json:"grade,omitempty"`
	Region      string      `json:"region"`
	BBox        *[4]float64 `json:"bbox,omitempty"`
	Point       *[2]float64 `json:"point,omitempty"`
}

// WineRef is a wine in a list.
type WineRef struct {
	RecordKind   string `json:"record_kind,omitempty"`
	ID           string `json:"id"`
	Name         string `json:"name"`
	Colour       string `json:"colour"`
	Role         string `json:"role,omitempty"`
	Style        string `json:"style,omitempty"`
	Producer     string `json:"producer"`
	ProducerName string `json:"producer_name"`
	SourceType   string `json:"source_type,omitempty"`
	// grade of its appellation place
	Grade string `json:"grade,omitempty"`
	// how it is tied to the place that lists it: appellation | vineyard | estate
	Via string `json:"via,omitempty"`
}

// WineView is a wine with its places resolved.
type WineView struct {
	Wine
	Appellation  *Place  `json:"appellation,omitempty"`
	Vineyards    []Place `json:"vineyards,omitempty"`
	Producer     string  `json:"producer"`
	ProducerName string  `json:"producer_name"`
}

func (v *WineView) ref(via string) WineRef {
	r := WineRef{RecordKind: v.RecordKind, ID: v.ID, Name: v.Name, Colour: v.Colour, Role: v.Role, Style: v.Style, Producer: v.Producer, ProducerName: v.ProducerName, Via: via, SourceType: v.SourceType}
	if v.Appellation != nil {
		r.Grade = v.Appellation.Grade
	}
	return r
}

// places: the appellation, then the vineyards not equal to it.
func (v *WineView) places() []Place {
	var out []Place
	if v.Appellation != nil {
		out = append(out, *v.Appellation)
	}
	for _, p := range v.Vineyards {
		if v.Appellation == nil || p.Ref != v.Appellation.Ref {
			out = append(out, p)
		}
	}
	return out
}

// ProducerView is /api/producer/{id}.
type ProducerView struct {
	Vineyards []Place `json:"vineyards,omitempty"`
	Producer
	Estate *Place     `json:"estate,omitempty"`
	Wines  []WineView `json:"wines"`
	// Burgundy: the village AOC(s) of the cellar commune; by_commune when
	// only linked through classified places in that commune
	VillagePlaces    []Place         `json:"village_places,omitempty"`
	VillageByCommune bool            `json:"village_by_commune,omitempty"`
	Peers            []ProducerBrief `json:"peers,omitempty"`
	Produced         *ProducedView   `json:"produced,omitempty"`
}

// ProducerBrief is one line of /api/producers.
type ProducerBrief struct {
	ID            string      `json:"id"`
	Name          string      `json:"name"`
	Region        string      `json:"region"`
	Kind          string      `json:"kind"`
	Village       string      `json:"village"`
	Wines         int         `json:"wines"`
	LonLat        *[2]float64 `json:"lonlat"`
	Estate        *Place      `json:"estate,omitempty"`
	CoordSrc      string      `json:"coord_src,omitempty"`
	CoordEvidence string      `json:"coord_evidence,omitempty"`
	Registration  string      `json:"registration,omitempty"`
}

func (v *ProducerView) brief() ProducerBrief {
	return ProducerBrief{v.ID, v.Name, v.Region, v.Kind, v.Village, len(v.Wines), v.LonLat, v.Estate, v.CoordSrc, v.CoordEvidence, v.Registration}
}

type wines struct {
	producers []Producer
	views     map[string]*ProducerView
	wineByID  map[string]*WineView
	// place ref -> the wines it lists
	byPlace map[string][]WineRef
	// place ref -> the producers that are it
	atPlace map[string][]*ProducerView
	// producer names a label may spell (estates are read as their château)
	keys []producerKey
	// folded strings each wine is found by, and each producer
	search []wineKey
	names  map[string][]string
	// Bordeaux wine names a label may spell ("Carruades de Lafite")
	bxWineKeys []bxWineKey
}

type producerKey struct {
	p     *ProducerView
	words []string
}

type wineKey struct {
	w *WineView
	// producer name + wine name; the query must go past the producer part
	withProducer []wineKeyPart
	// the wine name alone, when it is distinctive
	name string
}

type wineKeyPart struct{ producer, key string }

type bxWineKey struct {
	words []string
	w     *WineView
	ch    *Chateau
}

// resolvePlace looks a reference up in the place data.
func (s *Server) resolvePlace(ref string) (Place, error) {
	kind, id, ok := strings.Cut(ref, ":")
	if !ok {
		return Place{}, fmt.Errorf("place %q: want kind:id", ref)
	}
	p := Place{Ref: ref, Kind: kind, ID: id, Region: placeRegion[kind]}
	box := func(b [4]float64) *[4]float64 { return &b }
	found := false
	switch kind {
	case "fr":
		if e, ok := s.france.places[id]; ok {
			p.Name, p.Region, p.BBox, found = e.Name, e.Region, e.BBox, true
		}
	case "origin-unit":
		if s.origins != nil {
			for _, u := range s.origins.Units {
				if u.ID == id {
					for _, o := range s.origins.Origins {
						if o.ID == u.OriginID {
							p.Name, p.Region, found = u.Name, o.RegionID, true
							if u.Boundary != nil {
								p.BBox = u.Boundary.BBox
							}
							break
						}
					}
					break
				}
			}
		}
	case "origin":
		if s.origins != nil {
			for _, o := range s.origins.Origins {
				if o.ID == id {
					p.Name, p.Region, p.Designation, found = o.Name, o.RegionID, o.Designation, true
					break
				}
			}
		}
	case "priorat":
		if s.priorat != nil {
			for _, e := range s.priorat.Entries {
				if e.ID == id {
					p.Name, p.BBox, found = e.Name, box(e.BBox), true
					break
				}
			}
		}
	case "ava":
		if s.ava != nil {
			for _, e := range s.ava.Entries {
				if e.ID == id {
					p.Name, p.Region, p.BBox, found = e.Name, e.Region, box(e.BBox), true
					break
				}
			}
		}
	case "vineyard":
		if s.vineyards != nil {
			if e, ok := s.vineyards.named[id]; ok {
				p.Name, p.Region, p.BBox, found = e.Name, e.Region, e.BBox, true
			}
		}
	case "commune":
		if s.champagne != nil {
			if c, ok := s.champagne.communes[id]; ok {
				p.Name, p.BBox, found = c.Name, box(c.BBox), true
			}
		}
	case "champagne-lieu":
		if s.champagne != nil {
			if l, ok := s.champagne.lieux[id]; ok {
				p.Name, p.BBox, found = l.Name, box(l.BBox), true
			}
		}
	case "climat":
		if e := s.byID[id]; e != nil {
			p.Name, p.Grade, p.BBox, found = e.Name, e.Grade, box(e.BBox), true
		}
	case "lieudit":
		if l := s.ext.ldByID[id]; l != nil {
			p.Name, p.Grade, p.BBox, found = l.Name, l.Grade, box(l.BBox), true
		}
	case "rh":
		if e := s.ext.rhByID[id]; e != nil {
			p.Name, p.BBox, found = e.Name, e.BBox, true
		}
	case "bx":
		if e := s.ext.bxByID[id]; e != nil {
			p.Name, p.BBox, found = e.Name, e.BBox, true
		}
	case "chateau":
		if c := s.ext.chByID[id]; c != nil {
			p.Name, p.Grade, p.Point, found = c.Name, c.Class, c.LonLat, true
		}
	default:
		return Place{}, fmt.Errorf("place %q: unknown kind %q", ref, kind)
	}
	if !found {
		return Place{}, fmt.Errorf("unknown place %q", ref)
	}
	return p, nil
}

// placeIn validates the producer/place association. US wineries may source
// named vineyards across the supported US regions (for example Napa and Sonoma).
func (s *Server) placeIn(ref, region string) (Place, error) {
	p, err := s.resolvePlace(ref)
	usRegion := func(r string) bool { return slices.Contains(avaRegions, r) }
	crossUS := (p.Kind == "vineyard" || p.Kind == "ava") && usRegion(region) && usRegion(p.Region)
	// A winery can make wines in several protected origins in the same country, and a wide origin
	// (Toscana IGT) takes grapes from a named vineyard inside another region's map.
	crossOrigin := false
	if (p.Kind == "origin" || p.Kind == "vineyard") && s.origins != nil {
		var producerCountry, placeCountry string
		for _, o := range s.origins.Origins {
			if o.RegionID == region {
				producerCountry = o.Country
			}
			if o.RegionID == p.Region {
				placeCountry = o.Country
			}
		}
		crossOrigin = producerCountry != "" && producerCountry == placeCountry
	}
	if err == nil && p.Region != region && !crossUS && !crossOrigin {
		err = fmt.Errorf("place %q is in %s, not %s", ref, p.Region, region)
	}
	return p, err
}

// originRegions are the ids of web/src/regions/{germany,portugal,austria,italy,south-america,names-only}.ts.
var originRegions = []string{
	"mosel", "pfalz", "rheinhessen", "nahe", "ahr", "rheingau", "franken", "baden",
	"douro", "vinho-verde", "dao", "madeira", "portugal",
	"wachau", "kamptal", "kremstal", "austria",
	"montalcino", "bolgheri", "montepulciano", "alto-adige", "soave", "valpolicella", "conegliano-valdobbiadene", "franciacorta",
	"maipo", "colchagua", "uco-valley", "mendoza", "chile-wine", "argentina-wine",
	"marlborough", "central-otago", "hawkes-bay", "new-zealand",
	"stellenbosch", "swartland", "walker-bay", "south-africa",
}

func knownRegion(r string) bool {
	if r == "barossa" || r == "hunter" || r == "mclaren-vale" || r == "margaret-river" || r == "yarra-valley" || r == "tasmania" || r == "adelaide-hills" || r == "great-southern" || r == "barolo" || r == "barbaresco" || r == "chianti-classico" || r == "etna" || r == "ribera" || r == "galicia" || slices.Contains(originRegions, r) || slices.Contains(avaRegions, r) {
		return true
	}
	for _, v := range placeRegion {
		if v == r {
			return true
		}
	}
	return false
}

// buildWines checks the producers and links them to the places.
func (s *Server) buildWines(producers []Producer) (wines, error) {
	ws := wines{producers: producers, views: map[string]*ProducerView{}, wineByID: map[string]*WineView{},
		byPlace: map[string][]WineRef{}, atPlace: map[string][]*ProducerView{}, names: map[string][]string{}}
	for i := range ws.producers {
		p := &ws.producers[i]
		fail := func(f string, a ...interface{}) error {
			return fmt.Errorf("producers.json: %s: %s", p.ID, fmt.Sprintf(f, a...))
		}
		switch {
		case p.ID == "" || p.Name == "":
			return ws, fail("missing id or name")
		case ws.views[p.ID] != nil:
			return ws, fail("duplicate producer id")
		case !knownRegion(p.Region) && s.france.regions[p.Region].ID == "":
			return ws, fail("unknown region %q", p.Region)
		case p.SourceType != "" && p.SourceType != "official" && p.SourceType != "secondary":
			return ws, fail("unknown source type %q", p.SourceType)
		case !producerKinds[p.Kind]:
			return ws, fail("unknown kind %q", p.Kind)
		}
		if pick := p.ExpertPick; pick != nil {
			if strings.TrimSpace(pick.Title) == "" || strings.TrimSpace(pick.Credit) == "" ||
				!strings.HasPrefix(pick.URL, "https://") || !slices.Contains(p.Sources, pick.URL) || p.Accessed == "" {
				return ws, fail("expert pick requires a title, credit and dated source")
			}
		}
		if p.Registration != "" {
			if p.Region != "champagne" || (p.Registration != "RM" && p.Registration != "NM") || !strings.HasPrefix(p.RegistrationSource, "https://") {
				return ws, fail("RM/NM registration requires a Champagne producer and a source URL")
			}
			if p.LonLat == nil || p.Address == "" || p.CoordSrc != "ban-housenumber" || !strings.HasPrefix(p.CoordEvidence, "https://") {
				return ws, fail("RM/NM pin requires a sourced cellar address and a BAN house-number match")
			}
		}
		if p.Profile != nil {
			if strings.TrimSpace(p.Profile.Text) == "" || len(p.Profile.Sources) == 0 {
				return ws, fail("profile requires text and sources")
			}
			for _, source := range p.Profile.Sources {
				if (!strings.HasPrefix(source.URL, "https://") && !strings.HasPrefix(source.URL, "http://")) || source.Accessed == "" || (source.Type != "official" && source.Type != "secondary") {
					return ws, fail("invalid profile source")
				}
			}
		}
		v := &ProducerView{Producer: *p, Wines: make([]WineView, len(p.Wines))}
		produced, err := s.producedView(p)
		if err != nil {
			return ws, fail("%v", err)
		}
		v.Produced = produced
		if p.Estate != "" {
			pl, err := s.placeIn(p.Estate, p.Region)
			if err != nil {
				return ws, fail("estate: %v", err)
			}
			v.Estate = &pl
			ws.atPlace[p.Estate] = append(ws.atPlace[p.Estate], v)
		}
		for j := range p.Wines {
			w := &p.Wines[j]
			fail := func(f string, a ...interface{}) error {
				return fmt.Errorf("producers.json: %s / %s: %s", p.ID, w.ID, fmt.Sprintf(f, a...))
			}
			switch {
			case w.ID == "" || w.Name == "":
				return ws, fail("missing id or name")
			case ws.wineByID[w.ID] != nil:
				return ws, fail("duplicate wine id")
			case w.SourceType != "" && w.SourceType != "official" && w.SourceType != "secondary":
				return ws, fail("unknown source type %q", w.SourceType)
			case w.RecordKind != "" && w.RecordKind != "brand":
				return ws, fail("unknown record kind %q", w.RecordKind)
			case !wineColours[w.Colour]:
				return ws, fail("unknown colour %q", w.Colour)
			case !wineRoles[w.Role]:
				return ws, fail("unknown role %q", w.Role)
			case !wineStyles[w.Style]:
				return ws, fail("unknown style %q", w.Style)
			case w.SourceURL == "" && len(p.Sources) == 0:
				return ws, fail("no source")
			}
			if c := w.Classification; c != nil && (strings.TrimSpace(c.Label) == "" || strings.TrimSpace(c.Vintages) == "" || !strings.HasPrefix(c.SourceURL, "https://") || w.RecordKind != "" || w.Appellation == "") {
				return ws, fail("classification requires a wine, appellation, label, vintage range and source")
			}
			wv := &v.Wines[j]
			*wv = WineView{Wine: *w, Producer: p.ID, ProducerName: p.Name}
			if wv.SourceType == "" {
				wv.SourceType = p.SourceType
			}
			if w.Appellation != "" {
				pl, err := s.placeIn(w.Appellation, p.Region)
				if err != nil {
					return ws, fail("appellation: %v", err)
				}
				wv.Appellation = &pl
				ws.byPlace[pl.Ref] = append(ws.byPlace[pl.Ref], wv.ref("appellation"))
			}
			if len(w.GeographicalUnits) > 0 || len(w.WineTerms) > 0 {
				if s.origins == nil || wv.Appellation == nil || wv.Appellation.Kind != "origin" || w.SourceURL == "" {
					return ws, fail("origin units and wine terms require a sourced origin")
				}
				var origin *OriginDefinition
				for i := range s.origins.Origins {
					if s.origins.Origins[i].ID == wv.Appellation.ID {
						origin = &s.origins.Origins[i]
						break
					}
				}
				if origin == nil {
					return ws, fail("unknown wine origin")
				}
				seen := map[string]bool{}
				for _, id := range w.GeographicalUnits {
					found := false
					for _, u := range s.origins.Units {
						if u.ID == id && u.OriginID == origin.ID {
							found = true
							break
						}
					}
					if !found || seen[id] {
						return ws, fail("invalid or duplicate geographical unit %q", id)
					}
					seen[id] = true
					ws.byPlace["origin-unit:"+id] = append(ws.byPlace["origin-unit:"+id], wv.ref("geography"))
				}
				terms := set(origin.Wine.Terms...)
				for _, term := range w.WineTerms {
					if !terms[term] {
						return ws, fail("unknown wine term %q", term)
					}
				}
			}
			var lieuCommunes []string
			for _, r := range w.Vineyards {
				vineyardRegion := p.Region
				if wv.Appellation != nil && wv.Appellation.Kind == "origin" {
					vineyardRegion = wv.Appellation.Region
				}
				pl, err := s.placeIn(r, vineyardRegion)
				if err != nil {
					return ws, fail("vineyard: %v", err)
				}
				wv.Vineyards = append(wv.Vineyards, pl)
				if r != w.Appellation {
					ws.byPlace[r] = append(ws.byPlace[r], wv.ref("vineyard"))
				}
				if pl.Kind == "champagne-lieu" {
					ref := "commune:" + pl.ID[:5]
					if !slices.Contains(lieuCommunes, ref) {
						lieuCommunes = append(lieuCommunes, ref)
					}
				}
			}
			for _, ref := range lieuCommunes {
				if ref != w.Appellation && !slices.Contains(w.Vineyards, ref) {
					ws.byPlace[ref] = append(ws.byPlace[ref], wv.ref("vineyard"))
				}
			}
			if p.Estate != "" {
				ws.byPlace[p.Estate] = append(ws.byPlace[p.Estate], wv.ref("estate"))
			}
			ws.wineByID[w.ID] = wv
		}
		ws.views[p.ID] = v
		names := s.producerKeys(v)
		if p.Estate == "" {
			ws.keys = append(ws.keys, names...)
		}
		// Curated search aliases do not change label parsing or ownership links.
		for _, alias := range p.SearchAliases {
			words := foldWords(alias)
			if len(words) == 0 {
				return ws, fail("empty producer search alias")
			}
			names = append(names, producerKey{v, words})
		}
		for _, k := range names {
			ws.names[p.ID] = append(ws.names[p.ID], strings.Join(k.words, " "))
		}
		for j := range v.Wines {
			ws.search = append(ws.search, s.wineSearchKey(&v.Wines[j], names))
			if c := s.estateChateau(v); c != nil {
				ws.bxWineKeys = append(ws.bxWineKeys, bxWineKeyOf(&v.Wines[j], c)...)
			}
		}
	}
	sort.Slice(ws.keys, func(i, j int) bool { return len(ws.keys[i].words) > len(ws.keys[j].words) })
	return ws, nil
}

func (s *Server) estateChateau(v *ProducerView) *Chateau {
	if v.Estate == nil || v.Estate.Kind != "chateau" {
		return nil
	}
	return s.ext.chByID[v.Estate.ID]
}

// bxWineKeyOf: a château's wine whose name is not the château's own
// ("Carruades de Lafite", not "Château Lafite Rothschild").
func bxWineKeyOf(w *WineView, c *Chateau) []bxWineKey {
	ww, cw := foldWords(w.Name), foldWords(c.Name)
	if len(ww) < 2 || equalWords(ww, cw) || len(cw) > 1 && cw[0] == "chateau" && equalWords(ww, cw[1:]) {
		return nil
	}
	return []bxWineKey{{ww, w, c}}
}

// placeNames: the folded names a place goes by, without the cru mention.
func (s *Server) placeNames(p Place) []string {
	var names []string
	switch p.Kind {
	case "climat":
		if e := s.byID[p.ID]; e != nil {
			names = append([]string{e.Name, e.Official, e.Climat, e.Village + " " + e.Climat}, e.Aliases...)
		}
	default:
		names = []string{p.Name}
	}
	out := make([]string, 0, len(names))
	for _, n := range names {
		out = append(out, bareName(n))
	}
	return out
}

// bareName folds a name without the cru mention and the articles, to
// compare a wine's name with its place's: "Chambolle-Musigny Premier Cru
// Amoureuses" is "Chambolle-Musigny 1er Cru Les Amoureuses".
func bareName(n string) string {
	w, _ := stripCru(foldWords(n))
	out := w[:0]
	for _, x := range w {
		if x != "les" && x != "le" && x != "la" && x != "l" {
			out = append(out, x)
		}
	}
	return strings.Join(out, " ")
}

// wineSearchKey: the producer's names + the wine's name always ("roumier
// bonnes mares"); the wine's name alone only when it is not just the name
// of its place or producer, which are found as themselves.
func (s *Server) wineSearchKey(w *WineView, names []producerKey) wineKey {
	// without "grand cru" / "1er cru", so "rousseau chambertin" is exact
	bare, _ := stripCru(foldWords(w.Name))
	b := strings.Join(bare, " ")
	k := wineKey{w: w}
	for _, pk := range names {
		pn := strings.Join(pk.words, " ")
		k.withProducer = append(k.withProducer, wineKeyPart{pn, pn + " " + b})
	}
	bn := bareName(w.Name)
	distinct := bn != "" && bn != bareName(w.ProducerName)
	for _, p := range w.places() {
		for _, pn := range s.placeNames(p) {
			distinct = distinct && pn != bn
		}
	}
	if distinct {
		k.name = b
	}
	return k
}

// producerKeys: the full name, and without "Domaine (du/de la …)" so a
// label reading "Armand Rousseau" or "Roumier" still finds it. A shortened
// key that spells a place ("Romanée-Conti", "Clos de Tart") is dropped: on
// a label it names the vineyard, and only the full name names the domaine.
func (s *Server) producerKeys(p *ProducerView) []producerKey {
	place := func(w []string) bool {
		k := strings.Join(w, " ")
		for i := range s.index.Entries {
			if strings.Join(foldWords(s.index.Entries[i].Name), " ") == k {
				return true
			}
		}
		return false
	}
	full := foldWords(p.Name)
	out := []producerKey{{p, full}}
	rest := full
	if len(rest) > 1 && rest[0] == "domaine" {
		rest = rest[1:]
		// Keep particles in names such as "de Villaine", as well as the surname.
		if labelStop[rest[0]] && !place(rest) {
			out = append(out, producerKey{p, rest})
		}
	}
	for len(rest) > 1 && labelStop[rest[0]] {
		rest = rest[1:]
	}
	if place(rest) {
		return out
	}
	if len(rest) < len(full) {
		out = append(out, producerKey{p, rest})
	}
	// family name alone ("Domaine Georges Roumier" -> "roumier"), when the
	// rest is a first name + surname
	if len(rest) == 2 && rest[0] != "comte" && !place(rest[1:]) {
		out = append(out, producerKey{p, rest[1:]})
	}
	return out
}

// ---- API ----

func (s *Server) handleProducers(w http.ResponseWriter, r *http.Request) {
	out := make([]ProducerBrief, 0, len(s.content.producers))
	for _, p := range s.content.producers {
		out = append(out, s.content.views[p.ID].brief())
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, out)
}

func (s *Server) handleProducer(w http.ResponseWriter, r *http.Request) {
	v, ok := s.content.views[r.PathValue("id")]
	if !ok {
		http.Error(w, "unknown producer", http.StatusNotFound)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, v)
}

// PlaceWines is a place with the wines it lists.
type PlaceWines struct {
	Place     Place           `json:"place"`
	Wines     []WineRef       `json:"wines"`
	Producers []ProducerBrief `json:"producers,omitempty"`
}

// WineResponse is /api/wine/{id}: the wine, its producer, the producer's
// other wines, and the other producers' wines from the same places.
type WineResponse struct {
	Wine      *WineView     `json:"wine"`
	Producer  ProducerBrief `json:"producer"`
	Siblings  []WineRef     `json:"siblings"`
	SamePlace []PlaceWines  `json:"same_place"`
}

func (s *Server) handleWine(w http.ResponseWriter, r *http.Request) {
	wv, ok := s.content.wineByID[r.PathValue("id")]
	if !ok {
		http.Error(w, "unknown wine", http.StatusNotFound)
		return
	}
	p := s.content.views[wv.Producer]
	resp := WineResponse{Wine: wv, Producer: p.brief(), Siblings: []WineRef{}, SamePlace: []PlaceWines{}}
	for i := range p.Wines {
		if o := &p.Wines[i]; o.ID != wv.ID {
			resp.Siblings = append(resp.Siblings, o.ref(""))
		}
	}
	for _, pl := range wv.places() {
		pw := PlaceWines{Place: pl, Wines: []WineRef{}}
		for _, o := range s.content.byPlace[pl.Ref] {
			if o.Producer != wv.Producer {
				pw.Wines = append(pw.Wines, o)
			}
		}
		resp.SamePlace = append(resp.SamePlace, pw)
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, resp)
}

// handleWines: /api/wines?place=kind:id, the wines of a place and the
// producers that are it.
func (s *Server) handleWines(w http.ResponseWriter, r *http.Request) {
	ref := r.URL.Query().Get("place")
	pl, err := s.resolvePlace(ref)
	if err != nil {
		http.Error(w, "unknown place", http.StatusNotFound)
		return
	}
	resp := PlaceWines{Place: pl, Wines: nonNil(s.content.byPlace[ref])}
	for _, v := range s.content.atPlace[ref] {
		resp.Producers = append(resp.Producers, v.brief())
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	writeJSON(w, r, resp)
}

// ---- search ----

var kindKo = map[string]string{"domaine": "도멘", "chateau": "샤토", "maison": "메종", "winery": "와이너리"}

var roleKo = map[string]string{"grand_vin": "그랑 뱅", "second": "세컨드 와인", "third": "서드 와인"}

// boxOf frames places: their boxes and points together.
func boxOf(places []Place) *[4]float64 {
	var b *[4]float64
	add := func(x [4]float64) {
		if b == nil {
			b = &x
			return
		}
		b[0], b[1], b[2], b[3] = min(b[0], x[0]), min(b[1], x[1]), max(b[2], x[2]), max(b[3], x[3])
	}
	for _, p := range places {
		switch {
		case p.BBox != nil:
			add(*p.BBox)
		case p.Point != nil:
			lon, lat := p.Point[0], p.Point[1]
			add([4]float64{lon - 0.004, lat - 0.003, lon + 0.004, lat + 0.003})
		}
	}
	return b
}

// wordsScore is latinScore, or 30 when every query word starts a word of
// the key ("roumier amoureuses").
func wordsScore(key, nq string) float64 {
	if sc := latinScore(key, nq); sc > 0 {
		return sc
	}
	for _, w := range strings.Fields(nq) {
		if !strings.Contains(" "+key, " "+w) {
			return 0
		}
	}
	return 30
}

// searchWines finds producers (not estates: the château is found as
// itself) and wines. Latin queries come as nq, Korean as fq.
func (s *Server) searchWines(nq, fq string) []Result {
	var out []Result
	for _, p := range s.content.producers {
		v := s.content.views[p.ID]
		if v.Estate != nil {
			continue
		}
		sc := 0.0
		if nq != "" {
			for i, n := range s.content.names[p.ID] {
				v := latinScore(n, nq)
				if i > 0 {
					v-- // prefer the full name
				}
				sc = max(sc, v)
			}
		} else if fq != "" && p.Ko != "" {
			sc = latinScore(koFold(p.Ko), fq)
		}
		if sc > 0 {
			r := Result{ID: p.ID, Name: p.Name, Ko: p.Ko, Village: p.Village, Region: p.Region, Score: sc - 0.5, Type: "producer",
				Note: fmt.Sprintf("%s · 뀌베 %d개", kindKo[p.Kind], len(p.Wines))}
			if p.LonLat != nil {
				lon, lat := p.LonLat[0], p.LonLat[1]
				r.BBox = &[4]float64{lon - 0.006, lat - 0.004, lon + 0.006, lat + 0.004}
			}
			out = append(out, r)
		}
	}
	for _, k := range s.content.search {
		sc := 0.0
		if nq != "" {
			if k.name != "" {
				sc = wordsScore(k.name, nq)
			}
			for _, part := range k.withProducer {
				// only once the query names the producer and goes past it:
				// "roumier" alone is the producer, not all its wines
				if strings.Contains(" "+nq, " "+part.producer+" ") {
					sc = max(sc, wordsScore(part.key, nq))
				}
			}
		} else if fq != "" && k.w.Ko != "" {
			sc = latinScore(koFold(k.w.Ko), fq)
		}
		if sc > 0 {
			r := Result{ID: k.w.ID, Name: k.w.Name, Ko: k.w.Ko, Village: k.w.ProducerName, Region: s.content.views[k.w.Producer].Region,
				Score: sc - 1, Type: "wine", Note: roleKo[k.w.Role], BBox: boxOf(k.w.places())}
			if k.w.Appellation != nil {
				r.Grade = k.w.Appellation.Grade
			}
			out = append(out, r)
		}
	}
	return out
}

// ---- labels ----

// findProducer returns the producer a label names, and the token span.
func (s *Server) findProducer(toks []token) (*ProducerView, int, int) {
	for _, k := range s.content.keys {
		n := len(k.words)
		for i := 0; i+n <= len(toks); i++ {
			ok := true
			for j := 0; j < n; j++ {
				if toks[i+j].fold != k.words[j] {
					ok = false
					break
				}
			}
			if ok {
				return k.p, i, i + n
			}
		}
	}
	return nil, 0, 0
}

// exactProducerWine excludes fuzzy and ambiguous matches from place overrides.
func exactProducerWine(p *ProducerView, words []string) *WineView {
	if p == nil || len(words) == 0 {
		return nil
	}
	var match *WineView
	for i := range p.Wines {
		w := &p.Wines[i]
		name, _ := stripCru(foldWords(w.Name))
		if equalWords(name, words) {
			if match != nil {
				return nil
			}
			match = w
		}
	}
	return match
}

// LabelProducer is the producer part of /api/label.
type LabelProducer struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Kind  string `json:"kind"`
	Wines int    `json:"wines"`
	// the producer's wine from the matched place, if its site lists one
	Wine *WineRef `json:"wine,omitempty"`
}

// labelProducer finds the producer's wine from the lieu-dit or the climat
// the label names.
func (s *Server) labelProducer(p *ProducerView, m *Entry, ld *LieuDit) *LabelProducer {
	lp := &LabelProducer{ID: p.ID, Name: p.Name, Kind: p.Kind, Wines: len(p.Wines)}
	var refs []string
	if ld != nil {
		refs = append(refs, "lieudit:"+ld.ID)
	}
	if m != nil {
		refs = append(refs, "climat:"+m.ID)
	}
	for _, ref := range refs {
		for _, wr := range s.content.byPlace[ref] {
			if wr.Producer == p.ID {
				wr := wr
				lp.Wine = &wr
				return lp
			}
		}
	}
	return lp
}

func (s *Server) producerNote(p *ProducerView, m *Entry, lp *LabelProducer) string {
	switch {
	case m == nil:
		return fmt.Sprintf("%s의 뀌베 %d개가 등록되어 있습니다. 밭 이름을 함께 넣으면 해당 밭을 찾습니다.", p.Name, len(p.Wines))
	case lp.Wine != nil:
		w := s.content.wineByID[lp.Wine.ID]
		source := "생산자 공식 사이트"
		if w.SourceType == "secondary" {
			source = "2차 자료"
		}
		if len(w.Vineyards) > 1 {
			return fmt.Sprintf("%s의 '%s'는 밭 %d곳의 포도를 섞습니다(%s 기준).", p.Name, w.Name, len(w.Vineyards), source)
		}
		return fmt.Sprintf("%s가 이 밭에서 만드는 뀌베입니다(%s 기준).", p.Name, source)
	default:
		return fmt.Sprintf("%s의 등록 뀌베 목록에서 이 밭을 찾지 못했습니다. 다른 해의 와인이거나 목록에 없는 와인일 수 있습니다.", p.Name)
	}
}

// estateWine is the grand vin of the producer that is this château.
func (s *Server) estateWine(c *Chateau) *WineRef {
	for _, v := range s.content.atPlace["chateau:"+c.ID] {
		for i := range v.Wines {
			if v.Wines[i].Role == "grand_vin" {
				r := v.Wines[i].ref("estate")
				return &r
			}
		}
	}
	return nil
}
