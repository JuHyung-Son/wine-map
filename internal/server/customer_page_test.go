package server

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"winemap/internal/billing"
	"winemap/internal/onboarding"
)

const selfOnly = "frame-ancestors 'self'"

// customerSite is a server with one paid customer, set up as cmd/server does.
func customerSite(t *testing.T) (h http.Handler, web, paddle string) {
	t.Helper()
	web, paddle = t.TempDir(), t.TempDir()
	write := func(dir, name, body string) {
		t.Helper()
		file := filepath.Join(dir, name)
		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	for _, page := range []string{"index", "business", "business/onboarding", "w/demo", "p/demo", "w/template", "w/not-a-customer"} {
		write(web, page+".html", "<head></head>page:"+page)
	}
	write(paddle, "transactions/txn_1.json", `{"id":"txn_1","status":"completed","subscription_id":"sub_1"}`)

	s := &Server{webDir: web}
	payments := billing.New(billing.Config{DataDir: paddle})
	customers := onboarding.New(payments, paddle, t.TempDir())
	s.Mount(customers.Routes)
	s.ServeCustomers(customers.Page)
	h = s.Handler()
	w := sendJSON(h, "POST", `{"txn":"txn_1","slug":"domaine-valmont","name":"Domaine Valmont","region":"burgundy",
		"email":"owner@valmont.example","domains":["valmont.example","www.valmont.example"]}`)
	if w.Code != 201 {
		t.Fatal(w.Code, w.Body)
	}
	return h, web, paddle
}

func sendJSON(h http.Handler, method, body string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "/api/onboarding", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

// setTenant replaces text in the stored record, as the operator does.
func setTenant(t *testing.T, paddle, old, new string) {
	t.Helper()
	file := filepath.Join(paddle, "tenants", "domaine-valmont.json")
	b, err := os.ReadFile(file)
	if err != nil || !strings.Contains(string(b), old) {
		t.Fatalf("%v: %q not in %s", err, old, b)
	}
	if err := os.WriteFile(file, []byte(strings.Replace(string(b), old, new, 1)), 0o600); err != nil {
		t.Fatal(err)
	}
}

func TestCustomerPageFrames(t *testing.T) {
	h, _, paddle := customerSite(t)
	const customer = selfOnly + " https://valmont.example https://www.valmont.example"
	for target, want := range map[string]struct {
		code int
		body string
		csp  string
	}{
		"/w/domaine-valmont":           {200, "page:w/template", customer},
		"/w/domaine-valmont?embed=1":   {200, "page:w/template", customer},
		"/w/%64omaine-valmont":         {200, "page:w/template", customer},
		"/w/demo":                      {200, "page:w/demo", selfOnly},
		"/w/demo.html":                 {200, "page:w/demo", selfOnly},
		"/p/demo":                      {200, "page:p/demo", selfOnly},
		"/":                            {200, "page:index", selfOnly},
		"/business/onboarding?token=x": {200, "page:business/onboarding", selfOnly},
		"/w/domaine-valmont/":          {404, "", selfOnly},
		"/w/domaine-valmont.html":      {404, "", selfOnly},
		"/w%2Fdomaine-valmont.html":    {404, "", selfOnly},
		"/w/domaine-valmont/x":         {404, "", selfOnly},
		"/w/template":                  {404, "", selfOnly},
		"/w/template.html":             {404, "", selfOnly},
		"/w/unknown-page":              {404, "", selfOnly},
		"/w/not-a-customer":            {404, "", selfOnly},
		"/w/not-a-customer.html":       {404, "", selfOnly},
		"/w/..%2Fw%2Ftemplate":         {404, "", selfOnly},
	} {
		w := get(t, h, target, false)
		if w.Code != want.code || !strings.Contains(w.Body.String(), want.body) {
			t.Errorf("%s: %d %q", target, w.Code, w.Body)
		}
		xfo := ""
		if want.csp == selfOnly {
			xfo = "SAMEORIGIN"
		}
		t.Run(target, func(t *testing.T) { checkFrameHeaders(t, w.Result().Header, want.csp, xfo) })
	}

	// A host edited by hand passes the same check as a submitted one.
	setTenant(t, paddle, `"www.valmont.example"`, `"x.com; script-src *","shop.valmont.example"`)
	checkFrameHeaders(t, get(t, h, "/w/domaine-valmont", false).Result().Header, selfOnly+" https://valmont.example https://shop.valmont.example", "")
	setTenant(t, paddle, `["valmont.example","x.com; script-src *","shop.valmont.example"]`, `[]`)
	checkFrameHeaders(t, get(t, h, "/w/domaine-valmont", false).Result().Header, selfOnly, "SAMEORIGIN")
}

func TestCustomerPageFile(t *testing.T) {
	h, web, paddle := customerSite(t)
	check := func(step, want string) {
		t.Helper()
		if w := get(t, h, "/w/domaine-valmont", true); w.Code != 200 || !strings.Contains(string(body(t, w)), want) {
			t.Errorf("%s: %d, want %s", step, w.Code, want)
		}
	}
	own := filepath.Join(web, "w", "domaine-valmont.html")
	setTenant(t, paddle, `"status":"template"`, `"status":"custom"`)
	check("custom, not shipped yet", "page:w/template")
	if err := os.WriteFile(own, []byte("<head></head>page:finished"), 0o600); err != nil {
		t.Fatal(err)
	}
	check("custom", "page:finished")
	setTenant(t, paddle, `"status":"custom"`, `"status":"template"`)
	check("shipped before the switch", "page:w/template")
	setTenant(t, paddle, `"status":"template"`, `"status":"custom"`)
	if err := os.MkdirAll(filepath.Join(paddle, "subscriptions"), 0o700); err != nil {
		t.Fatal(err)
	}
	canceled := fmt.Sprintf(`{"id":"sub_1","status":"canceled","period_ends_at":%q}`, time.Now().Add(-time.Minute).Format(time.RFC3339))
	if err := os.WriteFile(filepath.Join(paddle, "subscriptions", "sub_1.json"), []byte(canceled), 0o600); err != nil {
		t.Fatal(err)
	}
	check("subscription ended", "page:w/template")
	if w := get(t, h, "/w/domaine-valmont.html", false); w.Code != 404 {
		t.Errorf("the file has its own address: %d", w.Code)
	}
}

// The same answers with and without the tile host's page rewriting.
func TestUnstoredPages(t *testing.T) {
	plain, _, _ := customerSite(t)
	for name, h := range map[string]http.Handler{"plain": plain, "tiles origin": WithTilesOrigin("https://tiles.example", plain)} {
		for target, referrer := range map[string]string{
			"/w/domaine-valmont": "strict-origin-when-cross-origin", "/business/onboarding?token=x": "no-referrer",
		} {
			t.Run(name+target, func(t *testing.T) {
				first := get(t, h, target, true)
				if first.Code != 200 || first.Header().Get("ETag") != "" || first.Header().Get("Last-Modified") != "" {
					t.Error(first.Code, first.Header())
				}
				if got := strings.Contains(string(body(t, first)), "winemap-tiles-origin"); got != (name == "tiles origin") {
					t.Error("tiles origin tag:", got)
				}
				for _, method := range []string{"GET", "HEAD"} {
					r := httptest.NewRequest(method, target, nil)
					r.Header.Set("Accept", "text/html")
					r.Header.Set("If-None-Match", "*")
					r.Header.Set("If-Modified-Since", time.Now().Add(time.Hour).UTC().Format(http.TimeFormat))
					r.Header.Set("Range", "bytes=0-1")
					w := httptest.NewRecorder()
					h.ServeHTTP(w, r)
					if w.Code != 200 || (w.Body.Len() == 0) != (method == "HEAD") {
						t.Errorf("%s: %d with %d bytes", method, w.Code, w.Body.Len())
					}
					for key, want := range map[string]string{
						"Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": referrer, "Content-Type": "text/html; charset=utf-8",
					} {
						if got := w.Header().Get(key); got != want {
							t.Errorf("%s %s: %q, want %q", method, key, got, want)
						}
					}
				}
			})
		}
	}
}

func TestOnboardingRedirects(t *testing.T) {
	h, _, _ := customerSite(t)
	for _, target := range []string{"/business/onboarding/?token=x&lang=ko", "/business/onboarding.html?token=x&lang=ko"} {
		w := get(t, h, target, false)
		if w.Code != 301 || w.Header().Get("Location") != "/business/onboarding?token=x&lang=ko" || w.Header().Get("Cache-Control") != "no-store" ||
			w.Header().Get("Referrer-Policy") != "no-referrer" {
			t.Errorf("%s: %d %v", target, w.Code, w.Header())
		}
	}
}
