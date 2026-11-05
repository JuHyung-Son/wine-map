package server

import "net/http"

// CloudFront supplies the viewer country on this uncached endpoint only.
// No IP address or precise location is returned or stored.
func handleLocale(w http.ResponseWriter, r *http.Request) {
	country := r.Header.Get("CloudFront-Viewer-Country")
	if len(country) != 2 || country[0] < 'A' || country[0] > 'Z' || country[1] < 'A' || country[1] > 'Z' {
		country = ""
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Vary", "CloudFront-Viewer-Country")
	writeJSON(w, r, map[string]string{"country": country})
}
