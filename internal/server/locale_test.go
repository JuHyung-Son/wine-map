package server

import (
	"encoding/json"
	"net/http/httptest"
	"testing"
)

func TestLocaleCountry(t *testing.T) {
	for _, country := range []string{"KR", "JP", "US", "FR", "", "invalid", "jp", "<x"} {
		t.Run(country, func(t *testing.T) {
			r := httptest.NewRequest("GET", "/api/locale", nil)
			r.Header.Set("CloudFront-Viewer-Country", country)
			r.Header.Set("Accept-Language", "ko-KR") // never use browser language as country
			w := httptest.NewRecorder()
			(&Server{}).Handler().ServeHTTP(w, r)
			expected := country
			if country == "invalid" || country == "jp" || country == "<x" {
				expected = ""
			}
			var result map[string]string
			if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
				t.Fatal(err)
			}
			if w.Code != 200 || result["country"] != expected || len(result) != 1 {
				t.Fatal(w.Code, result)
			}
			if w.Header().Get("Cache-Control") != "private, no-store" || w.Header().Get("Vary") != "CloudFront-Viewer-Country" {
				t.Fatal(w.Header())
			}
		})
	}
}
