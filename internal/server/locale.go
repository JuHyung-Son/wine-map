package server

import (
	"net/http"
	"slices"
	"strconv"
	"strings"
)

// siteLanguages are the languages with their own pages and catalogs, in the order the site lists them
// (LANGUAGES in web/src/locale.ts).
var siteLanguages = []string{"fr", "it", "es", "en", "ja", "ko"}

// acceptedLanguage returns the supported language an Accept-Language header prefers most, or "" when
// it names none. Regional tags match their language (fr-CA is fr); equal weights keep header order.
func acceptedLanguage(header string) string {
	best, bestQ := "", 0.0
	for part := range strings.SplitSeq(header, ",") {
		tag, params, _ := strings.Cut(part, ";")
		lang, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(tag)), "-")
		q := 1.0
		if value, ok := strings.CutPrefix(strings.TrimSpace(params), "q="); ok {
			parsed, err := strconv.ParseFloat(value, 64)
			if err != nil {
				continue
			}
			q = parsed
		}
		if q > bestQ && slices.Contains(siteLanguages, lang) {
			best, bestQ = lang, q
		}
	}
	return best
}

// CloudFront supplies the viewer country on this uncached endpoint only.
// No IP address or precise location is returned or stored.
func handleLocale(w http.ResponseWriter, r *http.Request) {
	country := r.Header.Get("CloudFront-Viewer-Country")
	if len(country) != 2 || country[0] < 'A' || country[0] > 'Z' || country[1] < 'A' || country[1] > 'Z' {
		country = ""
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Vary", "CloudFront-Viewer-Country, Accept-Language")
	writeJSON(w, r, map[string]string{"country": country, "language": acceptedLanguage(r.Header.Get("Accept-Language"))})
}
