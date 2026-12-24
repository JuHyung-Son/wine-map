package onboarding

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"winemap/internal/billing"
)

const secret = "fake-webhook-secret"

var start = time.Date(2026, 1, 10, 9, 0, 0, 0, time.UTC)

type obj = map[string]any

// site is the server's onboarding and webhook endpoints over a temporary disk.
type site struct {
	t          *testing.T
	dir, spool string
	mux        *http.ServeMux
	now        time.Time
}

func newSite(t *testing.T) *site {
	t.Helper()
	s := &site{t: t, dir: t.TempDir(), spool: filepath.Join(t.TempDir(), "contact"), mux: http.NewServeMux(), now: start}
	cfg := billing.Config{WebhookSecret: secret, DataDir: s.dir}
	cfg.Public.Prices.Pro.Monthly = "pri_pro"
	payments := billing.New(cfg)
	h := New(payments, s.dir, s.spool)
	h.Now = func() time.Time { return s.now }
	payments.OnSubscription = h.NotifySubscription
	payments.Routes(s.mux)
	h.Routes(s.mux)
	return s
}

func (s *site) do(method, target string, body any) (int, obj) {
	s.t.Helper()
	raw, _ := json.Marshal(body)
	r := httptest.NewRequest(method, target, strings.NewReader(string(raw)))
	r.Header.Set("Content-Type", "application/json")
	return s.send(r)
}

func (s *site) send(r *http.Request) (int, obj) {
	s.t.Helper()
	w := httptest.NewRecorder()
	s.mux.ServeHTTP(w, r)
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		s.t.Errorf("%s %s: Cache-Control %q", r.Method, r.URL, got)
	}
	var out obj
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		s.t.Errorf("%s %s: %d %q", r.Method, r.URL, w.Code, w.Body)
	}
	return w.Code, out
}

func (s *site) webhook(id, kind string, at time.Time, data obj) int {
	s.t.Helper()
	body, _ := json.Marshal(obj{"event_id": id, "event_type": kind, "occurred_at": at, "data": data})
	ts := time.Now().Unix()
	mac := hmac.New(sha256.New, []byte(secret))
	fmt.Fprintf(mac, "%d:%s", ts, body)
	r := httptest.NewRequest("POST", "/api/paddle/webhook", strings.NewReader(string(body)))
	r.Header.Set("Paddle-Signature", fmt.Sprintf("ts=%d;h1=%s", ts, hex.EncodeToString(mac.Sum(nil))))
	w := httptest.NewRecorder()
	s.mux.ServeHTTP(w, r)
	return w.Code
}

func (s *site) pay(txn, sub string) {
	s.t.Helper()
	var link any
	if sub != "" {
		link = sub
	}
	code := s.webhook("evt_"+strings.ReplaceAll(txn+sub, "_", ""), "transaction.completed", start, obj{
		"id": txn, "status": "completed", "customer_id": "ctm_1", "subscription_id": link,
		"items": []obj{{"price": obj{"id": "pri_pro"}}},
	})
	if code != 200 {
		s.t.Fatalf("webhook %d", code)
	}
}

// subscription delivers one state of sub_1. A zero end is Paddle's null period.
func (s *site) subscription(id, kind, status string, at, periodEnd, cancelAt time.Time) int {
	s.t.Helper()
	data := obj{"id": "sub_1", "status": status, "customer_id": "ctm_1", "items": []obj{{"price": obj{"id": "pri_pro"}}},
		"current_billing_period": nil, "scheduled_change": nil}
	if !periodEnd.IsZero() {
		data["current_billing_period"] = obj{"starts_at": start, "ends_at": periodEnd}
	}
	if !cancelAt.IsZero() {
		data["scheduled_change"] = obj{"action": "cancel", "effective_at": cancelAt}
	}
	return s.webhook(id, "subscription."+kind, at, data)
}

func form(changes obj) obj {
	f := obj{"name": "Domaine Valmont", "region": "burgundy", "domains": []string{"valmont.example"},
		"email": "owner@valmont.example", "website": "https://valmont.example", "notes": "Two parcels"}
	maps.Copy(f, changes)
	return f
}

func order(txn, slug string, changes obj) obj {
	f := form(obj{"txn": txn, "slug": slug, "lang": "en"})
	maps.Copy(f, changes)
	return f
}

// setUp pays for and creates domaine-valmont and returns its private token.
func (s *site) setUp(changes obj) string {
	s.t.Helper()
	s.pay("txn_1", "sub_1")
	code, body := s.do("POST", "/api/onboarding", order("txn_1", "domaine-valmont", changes))
	if code != 201 || body["emailed"] != true || body["slug"] != "domaine-valmont" {
		s.t.Fatal(code, body)
	}
	return body["manage_token"].(string)
}

// mails returns the spooled mail of one kind, or all of it for "".
func (s *site) mails(kind string) []obj {
	s.t.Helper()
	files, _ := filepath.Glob(filepath.Join(s.spool, "*.json"))
	var out []obj
	for _, file := range files {
		b, err := os.ReadFile(file)
		if err != nil {
			s.t.Fatal(err)
		}
		var m obj
		if err := json.Unmarshal(b, &m); err != nil {
			s.t.Fatal(err)
		}
		if kind == "" || m["kind"] == kind {
			out = append(out, m)
		}
	}
	return out
}

func (s *site) blockSpool() {
	s.t.Helper()
	if err := os.WriteFile(s.spool, nil, 0o600); err != nil { // a file where the directory should be
		s.t.Fatal(err)
	}
}

// operatorEdit changes the tenant file by hand.
func (s *site) operatorEdit(change func(obj)) {
	s.t.Helper()
	file := filepath.Join(s.dir, "tenants", "domaine-valmont.json")
	b, err := os.ReadFile(file)
	if err != nil {
		s.t.Fatal(err)
	}
	var t obj
	_ = json.Unmarshal(b, &t)
	change(t)
	b, _ = json.MarshalIndent(t, "", "  ")
	if err := os.WriteFile(file, b, 0o600); err != nil {
		s.t.Fatal(err)
	}
}

func same(t *testing.T, got, want any) {
	t.Helper()
	var plain any // maps on both sides, so that both marshal in one order
	b, _ := json.Marshal(want)
	_ = json.Unmarshal(b, &plain)
	b, _ = json.Marshal(plain)
	a, _ := json.Marshal(got)
	if string(a) != string(b) {
		t.Errorf("got  %s\nwant %s", a, b)
	}
}

func TestPendingThenReady(t *testing.T) {
	s := newSite(t)
	check := func(step string, wantCode int, want obj) {
		t.Helper()
		code, body := s.do("GET", "/api/onboarding?txn=txn_1", nil)
		if code != wantCode {
			t.Errorf("%s: GET %d, want %d", step, code, wantCode)
		}
		same(t, body, want)
	}
	check("no webhook yet", 202, obj{"mode": "pending"})
	if code, _ := s.do("POST", "/api/onboarding", order("txn_1", "domaine-valmont", nil)); code != 202 {
		t.Errorf("POST before the webhook: %d", code)
	}
	s.pay("txn_1", "")
	check("payment without a subscription", 202, obj{"mode": "pending"})
	s.pay("txn_1", "sub_1")
	check("linked", 200, obj{"mode": "setup", "plan": "pro"})
	if files, _ := filepath.Glob(filepath.Join(s.dir, "tenants", "*")); len(files) != 0 {
		t.Errorf("stored before setup: %v", files)
	}
	for _, id := range []string{"", "sub_1", "txn_", "txn_../x", "txn_A", "txn_" + strings.Repeat("a", 65)} {
		if code, body := s.do("GET", "/api/onboarding?txn="+id, nil); code != 400 || body["error"] != "bad_txn" {
			t.Errorf("%q: %d %v", id, code, body)
		}
	}
}

func TestSetupStoresAndMails(t *testing.T) {
	s := newSite(t)
	token := s.setUp(obj{"name": `Domaine "Valmont" & Fils`, "notes": "Line one\r\nPlan: fake"})
	if len(token) != 43 {
		t.Errorf("token of %d characters", len(token))
	}

	file := filepath.Join(s.dir, "tenants", "domaine-valmont.json")
	info, err := os.Stat(file)
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatal(info, err)
	}
	b, _ := os.ReadFile(file)
	var stored obj
	_ = json.Unmarshal(b, &stored)
	same(t, stored, obj{
		"slug": "domaine-valmont", "name": `Domaine "Valmont" & Fils`, "region": "burgundy", "domains": []string{"valmont.example"},
		"email": "owner@valmont.example", "website": "https://valmont.example", "notes": "Line one\nPlan: fake", "lang": "en",
		"plan": "pro", "status": "template", "transaction_id": "txn_1", "subscription_id": "sub_1", "customer_id": "ctm_1",
		"manage_token": token, "created_at": start, "updated_at": start,
	})

	const live = "https://winegis.com/w/domaine-valmont"
	edit := "https://winegis.com/business/onboarding?token=" + token
	welcome := s.mails("onboarding_welcome")
	if len(welcome) != 1 || len(s.mails("")) != 2 {
		t.Fatalf("mails %v", s.mails(""))
	}
	if welcome[0]["to"] != "owner@valmont.example" || welcome[0]["subject"] != `Your WineGIS map is live: Domaine "Valmont" & Fils` {
		t.Error(welcome[0])
	}
	for _, want := range []string{
		live + "\n", edit + "\n", "within 48 hours",
		`<iframe src="` + live + `?embed=1" title="Domaine &#34;Valmont&#34; &amp; Fils" width="100%" height="640" style="border:0" loading="lazy" allowfullscreen></iframe>`,
	} {
		if !strings.Contains(welcome[0]["message"].(string), want) {
			t.Errorf("welcome mail lacks %q", want)
		}
	}
	operator := s.mails("onboarding")[0]
	if operator["reply"] != "owner@valmont.example" || operator["page"] != "/w/domaine-valmont" {
		t.Error(operator)
	}
	for _, want := range []string{": pro\n", ": domaine-valmont\n", live + "\n", edit + "\n", ": burgundy\n", ": valmont.example\n",
		": owner@valmont.example\n", ": https://valmont.example\n", "Line one\n    Plan: fake\n", ": txn_1\n", ": sub_1\n"} {
		if !strings.Contains(operator["message"].(string), want) {
			t.Errorf("operator mail lacks %q", want)
		}
	}
}

func TestKoreanWelcome(t *testing.T) {
	s := newSite(t)
	token := s.setUp(obj{"lang": "ko"})
	m := s.mails("onboarding_welcome")[0]
	if m["subject"] != "WineGIS 지도가 공개되었습니다: Domaine Valmont" {
		t.Error(m["subject"])
	}
	for _, want := range []string{"48시간 이내", "https://winegis.com/business/onboarding?token=" + token + "&lang=ko\n", `title="Domaine Valmont"`} {
		if !strings.Contains(m["message"].(string), want) {
			t.Errorf("lacks %q", want)
		}
	}
}

func TestWelcomeLanguages(t *testing.T) {
	for lang, want := range map[string]string{
		"fr": "Votre carte WineGIS est en ligne", "it": "La tua mappa WineGIS è online",
		"es": "Su mapa de WineGIS ya está publicado", "ja": "WineGISの地図を公開しました", "de": "Your WineGIS map is live",
	} {
		s := newSite(t)
		token := s.setUp(obj{"lang": lang})
		m := s.mails("onboarding_welcome")[0]
		if !strings.HasPrefix(m["subject"].(string), want) || !strings.HasSuffix(m["subject"].(string), "Domaine Valmont") {
			t.Errorf("%s: subject %q", lang, m["subject"])
		}
		edit := "https://winegis.com/business/onboarding?token=" + token
		if lang != "de" {
			edit += "&lang=" + lang
		}
		body := m["message"].(string)
		for _, part := range []string{"https://winegis.com/w/domaine-valmont\n", edit + "\n", `title="Domaine Valmont"`, "48", "support@winegis.com"} {
			if !strings.Contains(body, part) {
				t.Errorf("%s: lacks %q", lang, part)
			}
		}
		if strings.Contains(body, "%!") {
			t.Errorf("%s: bad format %q", lang, body)
		}
	}
}

func TestOnePagePerPaymentAndSubscription(t *testing.T) {
	s := newSite(t)
	token := s.setUp(nil)
	s.pay("txn_2", "sub_1") // the renewal
	for _, txn := range []string{"txn_1", "txn_2"} {
		for _, answer := range []func() (int, obj){
			func() (int, obj) { return s.do("GET", "/api/onboarding?txn="+txn, nil) },
			func() (int, obj) { return s.do("POST", "/api/onboarding", order(txn, "second-page", nil)) },
		} {
			code, body := answer()
			if code != 409 {
				t.Errorf("%s: %d", txn, code)
			}
			same(t, body, obj{"error": "exists", "slug": "domaine-valmont"})
			if strings.Contains(fmt.Sprint(body), token) {
				t.Error("token leaked")
			}
		}
	}
	s.pay("txn_3", "sub_3")
	code, body := s.do("POST", "/api/onboarding", order("txn_3", "domaine-valmont", nil))
	if code != 409 {
		t.Error(code)
	}
	same(t, body, obj{"error": "invalid", "fields": obj{"slug": "taken"}})
	if code, body := s.do("POST", "/api/onboarding", order("txn_3", "second-page", nil)); code != 201 {
		t.Error("another customer:", code, body)
	}
}

func TestInvalidFields(t *testing.T) {
	s := newSite(t)
	s.pay("txn_1", "sub_1")
	hosts := func(n int) (out []string) {
		for i := range n {
			out = append(out, fmt.Sprintf("h%d.example", i))
		}
		return out
	}
	type testCase struct {
		field string
		value any
		code  string
	}
	cases := []testCase{
		{"name", " \r\n", "required"}, {"name", strings.Repeat("é", 121), "too_long"},
		{"slug", "", "required"}, {"slug", "ab", "invalid"}, {"slug", strings.Repeat("a", 41), "invalid"},
		{"slug", "Valmont", "invalid"}, {"slug", "a--b", "invalid"}, {"slug", "-abc", "invalid"}, {"slug", "../demo", "invalid"},
		{"slug", "domäne", "invalid"}, {"slug", "abc\n", "invalid"},
		{"slug", "demo", "reserved"}, {"slug", "template", "reserved"}, {"slug", "onboarding", "reserved"}, {"slug", "www", "reserved"},
		{"region", "", "required"}, {"region", "atlantis", "unknown"},
		{"email", "", "required"}, {"email", "owner", "invalid"}, {"email", "a@b.example\r\nBcc: c@d.example", "invalid"},
		{"email", "Owner <a@b.example>", "invalid"}, {"email", "a@localhost", "invalid"},
		{"website", strings.Repeat("a", 501), "too_long"}, {"notes", strings.Repeat("a", 2001), "too_long"},
		{"domains", hosts(11), "too_many"},
		{"domains", []string{"valmont.example", "*.x"}, "invalid"},
	}
	for _, host := range []string{"*.valmont.example", "'none'", "x.com; script-src *", "x.com script-src", "x.com, y.com", "x.com;y.com",
		"1.2.3.4", "http://1.2.3.4:80/", "0x7f.0x1", "http://[::1]/", "x.com\r\nSet-Cookie: a=b", "x.com\nframe-src", "bücher.example",
		"localhost", "a.localhost", "user@x.com", "javascript:alert(1)", "-x.com", "x..com", "x.com.", strings.Repeat("a", 64) + ".com"} {
		cases = append(cases, testCase{"domains", []string{host}, "invalid"})
	}
	for _, tc := range cases {
		code, body := s.do("POST", "/api/onboarding", order("txn_1", "domaine-valmont", obj{tc.field: tc.value}))
		if code != 400 {
			t.Fatalf("%s=%q: %d %v", tc.field, tc.value, code, body)
		}
		same(t, body, obj{"error": "invalid", "fields": obj{tc.field: tc.code}})
	}
	if mails := s.mails(""); len(mails) != 0 {
		t.Errorf("mailed %v", mails)
	}
	// Each limit itself is allowed.
	s.setUp(obj{"name": strings.Repeat("é", 120), "website": strings.Repeat("a", 500), "notes": strings.Repeat("é", 2000), "domains": hosts(10)})
}

func TestDomainsAreReducedToHosts(t *testing.T) {
	s := newSite(t)
	token := s.setUp(obj{"domains": []string{" HTTPS://WWW.Valmont.example:8443/map?a=b ", "www.valmont.example", "", "xn--bcher-kva.example", "valmont.example/shop"}})
	_, body := s.do("GET", "/api/onboarding?token="+token, nil)
	same(t, body["domains"], []string{"www.valmont.example", "xn--bcher-kva.example", "valmont.example"})
}

func TestRequestLimits(t *testing.T) {
	s := newSite(t)
	token := s.setUp(nil)
	for name, tc := range map[string]struct {
		method, contentType, body string
		want                      int
	}{
		"POST of another type": {"POST", "text/plain", "{}", 415},
		"PUT without a type":   {"PUT", "", "{}", 415},
		"unknown field":        {"POST", "application/json", `{"txn":"txn_1","status":"custom"}`, 400},
		"slug is locked":       {"PUT", "application/json", `{"token":"` + token + `","slug":"other-page"}`, 400},
		"trailing data":        {"PUT", "application/json", `{"token":"` + token + `"} {}`, 400},
		"wrong type of field":  {"PUT", "application/json", `{"domains":"valmont.example"}`, 400},
		"too large":            {"POST", "application/json", `{"notes":"` + strings.Repeat("a", 32<<10) + `"}`, 413},
	} {
		r := httptest.NewRequest(tc.method, "/api/onboarding", strings.NewReader(tc.body))
		r.Header.Set("Content-Type", tc.contentType)
		if code, body := s.send(r); code != tc.want {
			t.Errorf("%s: %d %v, want %d", name, code, body, tc.want)
		}
	}
}

func TestPublicAnswersHideThePrivateRecord(t *testing.T) {
	s := newSite(t)
	s.setUp(nil)
	_, body := s.do("GET", "/api/onboarding/site/domaine-valmont", nil)
	same(t, body, obj{"slug": "domaine-valmont", "name": "Domaine Valmont", "region": "burgundy", "status": "template"})
	s.operatorEdit(func(t obj) { t["status"] = "inactive" })
	_, body = s.do("GET", "/api/onboarding/site/domaine-valmont", nil)
	same(t, body, obj{"status": "inactive"})
	for _, slug := range []string{"unknown-page", "demo", "Domaine-Valmont", "..%2Ftenants%2Fdomaine-valmont"} {
		if code, _ := s.do("GET", "/api/onboarding/site/"+slug, nil); code != 404 {
			t.Errorf("%s: %d", slug, code)
		}
	}
}

func TestEdit(t *testing.T) {
	s := newSite(t)
	token := s.setUp(nil)
	put := func(changes obj) {
		t.Helper()
		body := form(changes)
		body["token"] = token
		want := form(obj{"mode": "edit", "slug": "domaine-valmont", "plan": "pro", "status": "template"})
		maps.Copy(want, changes)
		code, got := s.do("PUT", "/api/onboarding", body)
		if code != 200 {
			t.Fatal(code, got)
		}
		same(t, got, want)
		_, got = s.do("GET", "/api/onboarding?token="+token, nil)
		same(t, got, want)
	}

	put(nil)
	if mails := s.mails("onboarding_edit"); len(mails) != 0 {
		t.Fatalf("mailed without a change: %v", mails)
	}
	put(obj{"name": "Valmont & Filles", "region": "jura", "domains": []string{"shop.valmont.example"}})
	_, body := s.do("GET", "/api/onboarding/site/domaine-valmont", nil)
	same(t, body, obj{"slug": "domaine-valmont", "name": "Valmont & Filles", "region": "jura", "status": "template"})
	mails := s.mails("onboarding_edit")
	if len(mails) != 1 {
		t.Fatal(mails)
	}
	for _, want := range []string{"Domaine Valmont -> Valmont & Filles", "burgundy -> jura", "valmont.example -> shop.valmont.example"} {
		if !strings.Contains(mails[0]["message"].(string), want) {
			t.Errorf("mail lacks %q", want)
		}
	}
	if len(s.mails("onboarding_welcome")) != 1 {
		t.Error("an edit sent another welcome mail")
	}

	if code, body := s.do("PUT", "/api/onboarding", form(obj{"token": token, "email": "nobody"})); code != 400 {
		t.Error(code, body)
	}
	for _, wrong := range []string{"", "short", strings.Repeat("A", 43)} {
		if code, body := s.do("GET", "/api/onboarding?token="+wrong, nil); code != 404 || body["error"] != "not_found" {
			t.Errorf("GET %q: %d %v", wrong, code, body)
		}
		if code, body := s.do("PUT", "/api/onboarding", form(obj{"token": wrong})); code != 404 || body["error"] != "not_found" {
			t.Errorf("PUT %q: %d %v", wrong, code, body)
		}
	}
}

func TestCustomPageKeepsNameAndRegion(t *testing.T) {
	s := newSite(t)
	token := s.setUp(nil)
	s.operatorEdit(func(t obj) { t["status"] = "custom" })
	code, body := s.do("PUT", "/api/onboarding", form(obj{"token": token, "name": "New Name", "region": "jura",
		"email": "new@valmont.example", "domains": []string{"new.example"}, "website": "https://new.example", "notes": "Changed"}))
	if code != 200 {
		t.Fatal(code, body)
	}
	same(t, body, obj{"mode": "edit", "slug": "domaine-valmont", "plan": "pro", "status": "custom", "name": "Domaine Valmont", "region": "burgundy",
		"email": "new@valmont.example", "domains": []string{"new.example"}, "website": "https://new.example", "notes": "Changed"})
	_, public := s.do("GET", "/api/onboarding/site/domaine-valmont", nil)
	same(t, public, obj{"slug": "domaine-valmont", "name": "Domaine Valmont", "region": "burgundy", "status": "custom"})
	message := s.mails("onboarding_edit")[0]["message"].(string)
	applied, requested, _ := strings.Cut(message, "반영하지 않은 요청")
	for _, want := range []string{"Domaine Valmont -> New Name", "burgundy -> jura"} {
		if strings.Contains(applied, want) || !strings.Contains(requested, want) {
			t.Errorf("%q is not listed as an open request:\n%s", want, message)
		}
	}
	if !strings.Contains(applied, "owner@valmont.example -> new@valmont.example") {
		t.Error(message)
	}
}

func TestEffectiveStatus(t *testing.T) {
	end := start.AddDate(0, 1, 0)
	none := time.Time{}
	at := func(days int) time.Time { return start.AddDate(0, 0, days) }
	type event struct {
		kind, status        string
		at, period, cancels time.Time
	}
	active := event{"activated", "active", at(0), end, none}
	scheduled := event{"updated", "active", at(2), end, end}
	immediate := event{"canceled", "canceled", at(3), none, none}
	for _, tc := range []struct {
		name   string
		stored string
		events []event
		now    time.Time
		want   string
	}{
		{"no event yet", "template", nil, at(0), "template"},
		{"active", "template", []event{active}, at(5), "template"},
		{"active past an unreported renewal", "template", []event{active}, end.AddDate(1, 0, 0), "template"},
		{"custom", "custom", []event{active}, at(5), "custom"},
		{"set inactive by the operator", "inactive", []event{active}, at(5), "inactive"},
		{"past due", "template", []event{active, {"past_due", "past_due", at(31), end, none}}, at(40), "template"},
		{"scheduled cancel, before", "custom", []event{active, scheduled}, end.Add(-time.Second), "custom"},
		{"scheduled cancel, due", "custom", []event{active, scheduled}, end, "inactive"},
		{"scheduled cancel removed", "template", []event{active, scheduled, {"updated", "active", at(3), end, none}}, end, "template"},
		{"canceled at once, still paid for", "template", []event{active, immediate}, end.Add(-time.Second), "template"},
		{"canceled at once, period over", "template", []event{active, immediate}, end, "inactive"},
		{"canceled, period never known", "template", []event{immediate}, at(3), "inactive"},
		{"canceled, period learned late", "template", []event{immediate, active}, at(4), "template"},
		{"canceled, period learned late and over", "template", []event{immediate, active}, end, "inactive"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := newSite(t)
			s.setUp(nil)
			s.operatorEdit(func(t obj) { t["status"] = tc.stored })
			for i, e := range tc.events {
				if code := s.subscription(fmt.Sprintf("evt_s%d", i), e.kind, e.status, e.at, e.period, e.cancels); code != 200 {
					t.Fatal(code)
				}
			}
			s.now = tc.now
			if _, body := s.do("GET", "/api/onboarding/site/domaine-valmont", nil); body["status"] != tc.want {
				t.Errorf("status %v, want %s", body["status"], tc.want)
			}
		})
	}
}

func TestEndedBeforeSetup(t *testing.T) {
	s := newSite(t)
	s.pay("txn_1", "sub_1")
	s.subscription("evt_c", "canceled", "canceled", start, time.Time{}, time.Time{})
	for _, answer := range []func() (int, obj){
		func() (int, obj) { return s.do("GET", "/api/onboarding?txn=txn_1", nil) },
		func() (int, obj) { return s.do("POST", "/api/onboarding", order("txn_1", "domaine-valmont", nil)) },
	} {
		if code, body := answer(); code != 410 || body["error"] != "ended" {
			t.Error(code, body)
		}
	}
}

func TestSpoolFailureKeepsThePage(t *testing.T) {
	s := newSite(t)
	s.pay("txn_1", "sub_1")
	s.blockSpool()
	code, body := s.do("POST", "/api/onboarding", order("txn_1", "domaine-valmont", nil))
	if code != 201 || body["emailed"] != false {
		t.Fatal(code, body)
	}
	if code, _ := s.do("GET", "/api/onboarding?token="+body["manage_token"].(string), nil); code != 200 {
		t.Error("the private link does not work:", code)
	}
}

func TestSubscriptionMail(t *testing.T) {
	s := newSite(t)
	end := start.AddDate(0, 1, 0)
	if code := s.subscription("evt_a", "created", "active", start, end, time.Time{}); code != 200 {
		t.Fatal(code)
	}
	if m := s.mails("subscription"); len(m) != 1 || m[0]["page"] != nil || m[0]["reply"] != nil {
		t.Fatalf("before setup: %v", m)
	}
	s.setUp(nil)

	if err := os.RemoveAll(s.spool); err != nil {
		t.Fatal(err)
	}
	s.blockSpool()
	cancel := func() int { return s.subscription("evt_b", "canceled", "canceled", start, time.Time{}, time.Time{}) }
	if code := cancel(); code != 500 {
		t.Fatalf("spool failure: %d, want 500 so Paddle retries", code)
	}
	if err := os.Remove(s.spool); err != nil {
		t.Fatal(err)
	}
	for range 3 { // the retry, then repeated deliveries
		if code := cancel(); code != 200 {
			t.Fatal(code)
		}
	}
	mails := s.mails("subscription")
	if len(mails) != 1 {
		t.Fatalf("%d mails for one event", len(mails))
	}
	if mails[0]["page"] != "/w/domaine-valmont" || mails[0]["reply"] != "owner@valmont.example" {
		t.Error(mails[0])
	}
	for _, want := range []string{"subscription.canceled", "Domaine Valmont", ": pro\n", ": sub_1\n", "2026-02-10 09:00 UTC"} {
		if !strings.Contains(mails[0]["message"].(string), want) {
			t.Errorf("lacks %q", want)
		}
	}
}

func TestConcurrentSetup(t *testing.T) {
	// Webhooks run at the same time, because they read the tenants too.
	race := func(s *site, orders []obj) []int {
		var wg sync.WaitGroup
		codes := make([]int, len(orders))
		for i, o := range orders {
			wg.Go(func() { codes[i], _ = s.do("POST", "/api/onboarding", o) })
			wg.Go(func() {
				if code := s.subscription(fmt.Sprintf("evt_r%d", i), "updated", "active", start, start.AddDate(0, 1, 0), time.Time{}); code != 200 {
					s.t.Errorf("webhook %d", code)
				}
			})
		}
		wg.Wait()
		slices.Sort(codes)
		return codes
	}
	want := []int{201, 409, 409, 409, 409, 409, 409, 409}

	s := newSite(t)
	var orders []obj
	for i := range want {
		txn := fmt.Sprintf("txn_%d", i)
		s.pay(txn, fmt.Sprintf("sub_%d", i))
		orders = append(orders, order(txn, "domaine-valmont", nil))
	}
	if got := race(s, orders); !slices.Equal(got, want) {
		t.Errorf("same slug: %v", got)
	}

	s = newSite(t)
	s.pay("txn_1", "sub_1")
	orders = nil
	for i := range want {
		orders = append(orders, order("txn_1", fmt.Sprintf("valmont-%d", i), nil))
	}
	if got := race(s, orders); !slices.Equal(got, want) {
		t.Errorf("same payment: %v", got)
	}
	if files, _ := filepath.Glob(filepath.Join(s.dir, "tenants", "*.json")); len(files) != 1 {
		t.Error(files)
	}
}

func TestBrokenFileStopsOnlyItsOwnPage(t *testing.T) {
	s := newSite(t)
	s.setUp(nil)
	s.operatorEdit(func(t obj) { t["status"] = "cutsom" })
	if code, _ := s.do("GET", "/api/onboarding/site/domaine-valmont", nil); code != 500 {
		t.Error(code)
	}
	s.pay("txn_2", "sub_2")
	if code, body := s.do("POST", "/api/onboarding", order("txn_2", "domaine-valmont", nil)); code != 409 {
		t.Error("the broken page was overwritten:", code, body)
	}
	if code, body := s.do("POST", "/api/onboarding", order("txn_2", "second-page", nil)); code != 201 {
		t.Error(code, body)
	}
}

func TestRegionsMatchTheFeatureMap(t *testing.T) {
	b, err := os.ReadFile("../../docs/feature-map.json")
	if err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Regions []struct {
			ID string `json:"id"`
		} `json:"regions"`
	}
	if err := json.Unmarshal(b, &doc); err != nil {
		t.Fatal(err)
	}
	var want []string
	for _, r := range doc.Regions {
		want = append(want, r.ID)
	}
	got := slices.Sorted(slices.Values(Regions))
	slices.Sort(want)
	if len(want) == 0 || !slices.Equal(got, want) {
		t.Errorf("Regions %v\nfeature map %v", got, want)
	}
}
