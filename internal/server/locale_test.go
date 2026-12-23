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
			if w.Code != 200 || result["country"] != expected || len(result) != 2 {
				t.Fatal(w.Code, result)
			}
			if w.Header().Get("Cache-Control") != "private, no-store" || w.Header().Get("Vary") != "CloudFront-Viewer-Country, Accept-Language" {
				t.Fatal(w.Header())
			}
		})
	}
}

func TestAcceptedLanguage(t *testing.T) {
	for header, want := range map[string]string{
		"fr":                                  "fr",
		"it-IT,it;q=0.9,en;q=0.8":             "it",
		"es-419,es;q=0.9":                     "es",
		"en-US,en;q=0.9":                      "en",
		"ja":                                  "ja",
		"KO-kr":                               "ko",
		"de-DE,de;q=0.9,fr;q=0.6,en;q=0.7":    "en",
		"en;q=0.5, fr;q=0.5":                  "en",
		"fr;q=0,es;q=0.1":                     "es",
		"fr;q=broken, it;q=0.2":               "it",
		"de-DE,de;q=0.9":                      "",
		"*":                                   "",
		"":                                    "",
		"english, , ;q=1, constructor;q=0.9,": "",
	} {
		r := httptest.NewRequest("GET", "/api/locale", nil)
		r.Header.Set("Accept-Language", header)
		w := httptest.NewRecorder()
		(&Server{}).Handler().ServeHTTP(w, r)
		var result map[string]string
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		if result["language"] != want {
			t.Errorf("%q: got %q, want %q", header, result["language"], want)
		}
	}
}
