package aoc

import "strings"

// BxTier is the Bordeaux appellation level used for drawing order.
type BxTier int

const (
	BxRegional BxTier = iota // Bordeaux, Bordeaux supérieur, Crémant
	BxDistrict               // Médoc, Graves, Entre-deux-Mers, Côtes ...
	BxCommunal               // Pauillac, Margaux, Pomerol, Sauternes ...
)

// bxApp describes one Gironde appellation or denomination.
type bxApp struct {
	tier   BxTier
	region string
	ko     string
	drawn  bool
}

// BxRegionNames are the Korean labels of the Bordeaux sub-regions.
var BxRegionNames = map[string]string{
	"bordeaux":        "보르도 광역",
	"medoc":           "메독",
	"graves":          "그라브·소테른",
	"libournais":      "리부르네(생테밀리옹·포므롤)",
	"blaye-bourg":     "블라예·부르",
	"entre-deux-mers": "앙트르 되 메르",
}

// bxApps covers every Gironde denomination of the 2026-10-12 INAO file.
// Denominations that repeat another one's ground (Bordeaux supérieur,
// Graves supérieures, Saint-Emilion under Saint-Emilion grand cru, ...)
// are searchable but not drawn.
var bxApps = map[string]bxApp{
	// The parcel-level Bordeaux area (451 communes) alone makes 500 KB
	// tiles at z8-9; the districts cover the same ground on the map.
	"Bordeaux":                           {BxRegional, "bordeaux", "보르도", false},
	"Bordeaux supérieur":                 {BxRegional, "bordeaux", "보르도 쉬페리외르", false},
	"Crémant de Bordeaux":                {BxRegional, "bordeaux", "크레망 드 보르도", false},
	"Bordeaux Haut-Benauge":              {BxRegional, "entre-deux-mers", "보르도 오-브노주", false},
	"Médoc":                              {BxDistrict, "medoc", "메독", true},
	"Haut-Médoc":                         {BxDistrict, "medoc", "오-메독", true},
	"Graves":                             {BxDistrict, "graves", "그라브", true},
	"Graves supérieures":                 {BxDistrict, "graves", "그라브 쉬페리외르", false},
	"Entre-deux-Mers":                    {BxDistrict, "entre-deux-mers", "앙트르 되 메르", true},
	"Entre-deux-Mers Haut-Benauge":       {BxDistrict, "entre-deux-mers", "앙트르 되 메르 오-브노주", false},
	"Côtes de Bordeaux":                  {BxDistrict, "bordeaux", "코트 드 보르도", false},
	"Côtes de Bordeaux Blaye":            {BxDistrict, "blaye-bourg", "코트 드 보르도 블라예", true},
	"Côtes de Bordeaux Cadillac":         {BxDistrict, "entre-deux-mers", "코트 드 보르도 카디약", true},
	"Côtes de Bordeaux Castillon":        {BxDistrict, "libournais", "코트 드 보르도 카스티용", true},
	"Côtes de Bordeaux Sainte-Foy":       {BxDistrict, "entre-deux-mers", "생트푸아 코트 드 보르도", true},
	"Côtes de Bordeaux Francs":           {BxDistrict, "libournais", "코트 드 보르도 프랑", true},
	"Premières Côtes de Bordeaux":        {BxDistrict, "entre-deux-mers", "프르미에르 코트 드 보르도", false},
	"Côtes de Bordeaux-Saint-Macaire":    {BxDistrict, "entre-deux-mers", "코트 드 보르도 생-마케르", true},
	"Côtes de Bourg, Bourg et Bourgeais": {BxDistrict, "blaye-bourg", "코트 드 부르", true},
	"Graves de Vayres":                   {BxDistrict, "entre-deux-mers", "그라브 드 베르", true},
	"Saint-Emilion":                      {BxDistrict, "libournais", "생테밀리옹", false},
	"Margaux":                            {BxCommunal, "medoc", "마고", true},
	"Pauillac":                           {BxCommunal, "medoc", "포이약", true},
	"Saint-Julien":                       {BxCommunal, "medoc", "생-쥘리앵", true},
	"Saint-Estèphe":                      {BxCommunal, "medoc", "생테스테프", true},
	"Listrac-Médoc":                      {BxCommunal, "medoc", "리스트락-메독", true},
	"Moulis ou Moulis-en-Médoc":          {BxCommunal, "medoc", "물리", true},
	"Pessac-Léognan":                     {BxCommunal, "graves", "페삭-레오냥", true},
	"Sauternes":                          {BxCommunal, "graves", "소테른", true},
	"Barsac":                             {BxCommunal, "graves", "바르삭", true},
	"Cérons":                             {BxCommunal, "graves", "세롱", true},
	"Saint-Emilion grand cru":            {BxCommunal, "libournais", "생테밀리옹 그랑 크뤼", true},
	"Pomerol":                            {BxCommunal, "libournais", "포므롤", true},
	"Lalande-de-Pomerol":                 {BxCommunal, "libournais", "랄랑드-드-포므롤", true},
	"Fronsac":                            {BxCommunal, "libournais", "프롱삭", true},
	"Canon Fronsac":                      {BxCommunal, "libournais", "카농 프롱삭", true},
	"Lussac-Saint-Emilion":               {BxCommunal, "libournais", "뤼삭-생테밀리옹", true},
	"Montagne-Saint-Emilion":             {BxCommunal, "libournais", "몽타뉴-생테밀리옹", true},
	"Puisseguin-Saint-Emilion":           {BxCommunal, "libournais", "퓌스갱-생테밀리옹", true},
	"Saint-Georges-Saint-Emilion":        {BxCommunal, "libournais", "생-조르주-생테밀리옹", true},
	"Cadillac":                           {BxCommunal, "entre-deux-mers", "카디약", true},
	"Loupiac":                            {BxCommunal, "entre-deux-mers", "루피악", true},
	"Sainte-Croix-du-Mont":               {BxCommunal, "entre-deux-mers", "생트-크루아-뒤-몽", true},
}

// BxEntry is one Bordeaux appellation or denomination.
type BxEntry struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Official  string   `json:"official"`
	Aliases   []string `json:"aliases,omitempty"`
	Ko        string   `json:"ko"`
	Tier      BxTier   `json:"tier"`
	Region    string   `json:"region"`
	Communes  []string `json:"communes"`
	Drawn     bool     `json:"drawn"`
	SourceURL string   `json:"source_url,omitempty"`
	Parent    string   `json:"parent,omitempty"`
}

// KeepBordeaux reports whether an INAO record is a Gironde wine denomination.
func KeepBordeaux(a map[string]string) bool {
	return a["type_prod"] == "Vins" && strings.HasPrefix(a["insee"], "33")
}

// GroupBordeaux collects Gironde records into entries; unknown
// denominations are reported so the table above stays complete.
func GroupBordeaux(attrs []map[string]string) (entries []*BxEntry, recordEntry []int, unknown []string) {
	byID := map[string]int{}
	recordEntry = make([]int, len(attrs))
	for i, a := range attrs {
		official := a["denom"]
		if official == "" {
			official = a["app"]
		}
		info, ok := bxApps[official]
		if !ok {
			if !contains(unknown, official) {
				unknown = append(unknown, official)
			}
			recordEntry[i] = -1
			continue
		}
		id := "bx-" + slug(official)
		k, seen := byID[id]
		if !seen {
			k = len(entries)
			byID[id] = k
			e := &BxEntry{ID: id, Name: displayName(official), Official: official, Aliases: aliases(official),
				Ko: info.ko, Tier: info.tier, Region: info.region, Drawn: info.drawn}
			if a["app"] != official {
				e.Parent = "bx-" + slug(a["app"])
			}
			entries = append(entries, e)
		}
		if c := a["nomcom"]; c != "" && !contains(entries[k].Communes, c) {
			entries[k].Communes = append(entries[k].Communes, c)
		}
		recordEntry[i] = k
	}
	// This official denomination is missing from the current public parcel export.
	if _, ok := byID["bx-cotes-de-bordeaux-sainte-foy"]; !ok {
		entries = append(entries, &BxEntry{ID: "bx-cotes-de-bordeaux-sainte-foy", Name: "Sainte-Foy Côtes de Bordeaux", Communes: []string{}, Official: "Côtes de Bordeaux Sainte-Foy", Aliases: []string{"Sainte-Foy", "Sainte-Foy Bordeaux"}, Ko: "생트푸아 코트 드 보르도", Tier: BxDistrict, Region: "entre-deux-mers", Parent: "bx-cotes-de-bordeaux", SourceURL: "https://www.inao.gouv.fr/produit/cotes-de-bordeaux-sainte-foy-rouge-25277"})
	}
	return entries, recordEntry, unknown
}
