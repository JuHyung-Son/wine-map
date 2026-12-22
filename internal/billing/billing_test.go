package billing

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
	"strings"
	"testing"
	"time"
)

const secret = "fake-webhook-secret"

func sign(body, secret string, at time.Time) string {
	mac := hmac.New(sha256.New, []byte(secret))
	fmt.Fprintf(mac, "%d:%s", at.Unix(), body)
	return fmt.Sprintf("ts=%d;h1=%s", at.Unix(), hex.EncodeToString(mac.Sum(nil)))
}

func serve(cfg Config, r *http.Request) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	New(cfg).Routes(mux)
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	return w
}

// post delivers body to a new handler, as after a restart, over dir.
func post(t *testing.T, dir, body, signature string) int {
	t.Helper()
	r := httptest.NewRequest("POST", "/api/paddle/webhook", strings.NewReader(body))
	if signature != "" {
		r.Header.Set("Paddle-Signature", signature)
	}
	w := serve(Config{WebhookSecret: secret, DataDir: dir}, r)
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q", got)
	}
	return w.Code
}

func deliver(t *testing.T, dir, body string) int {
	t.Helper()
	return post(t, dir, body, sign(body, secret, time.Now()))
}

func subscriptionEvent(id, kind, at, status string) string {
	return fmt.Sprintf(`{"event_id":%q,"event_type":"subscription.%s","occurred_at":%q,"notification_id":"ntf_1","data":{
		"id":"sub_1","status":%q,"customer_id":"ctm_1","custom_data":null,
		"items":[{"quantity":1,"price":{"id":"pri_fake","product_id":"pro_fake","name":"Monthly"}}],
		"billing_cycle":{"interval":"month","frequency":1},"next_billed_at":"2026-02-01T00:00:00.5Z",
		"scheduled_change":{"action":"cancel","effective_at":"2026-02-01T00:00:00.5Z","resume_at":null}}}`, id, kind, at, status)
}

func readState(t *testing.T, dir, name string) map[string]any {
	t.Helper()
	b, err := os.ReadFile(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	var state map[string]any
	if err := json.Unmarshal(b, &state); err != nil {
		t.Fatal(err)
	}
	return state
}

func stored(t *testing.T, dir string) []string {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(dir, "*", "*"))
	if err != nil {
		t.Fatal(err)
	}
	return files
}

func TestSignature(t *testing.T) {
	body := subscriptionEvent("evt_1", "created", "2026-01-01T00:00:00.5Z", "active")
	now := time.Now()
	good := sign(body, secret, now)
	ts, h1, _ := strings.Cut(good, ";")
	_, other, _ := strings.Cut(sign(body, "previous-secret", now), ";")
	for _, tc := range []struct {
		name, header, body string
		want               int
	}{
		{"valid", good, body, 200},
		{"rotated secret, ours last", ts + ";" + other + ";" + h1, body, 200},
		{"rotated secret, ours first", good + ";" + other, body, 200},
		{"four minutes old", sign(body, secret, now.Add(-4*time.Minute)), body, 200},
		{"wrong secret", sign(body, "previous-secret", now), body, 401},
		{"tampered body", good, strings.Replace(body, "active", "paused", 1), 401},
		{"expired", sign(body, secret, now.Add(-6*time.Minute)), body, 401},
		{"future", sign(body, secret, now.Add(6*time.Minute)), body, 401},
		{"moved timestamp", fmt.Sprintf("ts=%d;%s", now.Unix()+1, h1), body, 401},
		{"missing header", "", body, 401},
		{"no timestamp", h1, body, 401},
		{"no signature", ts, body, 401},
		{"not hex", ts + ";h1=zz", body, 401},
		{"malformed", "nonsense", body, 401},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			if got := post(t, dir, tc.body, tc.header); got != tc.want {
				t.Fatalf("status %d, want %d", got, tc.want)
			}
			if files := stored(t, dir); (len(files) > 0) != (tc.want == 200) {
				t.Fatalf("stored %v", files)
			}
		})
	}
}

func TestWebhookRefusals(t *testing.T) {
	body := subscriptionEvent("evt_1", "created", "2026-01-01T00:00:00Z", "active")
	r := httptest.NewRequest("POST", "/api/paddle/webhook", strings.NewReader(body))
	r.Header.Set("Paddle-Signature", sign(body, "", time.Now()))
	if w := serve(Config{DataDir: t.TempDir()}, r); w.Code != 503 {
		t.Errorf("without a secret: %d", w.Code)
	}
	for name, tc := range map[string]struct {
		body string
		want int
	}{
		"too large":        {strings.Repeat(" ", maxBody+1), 413},
		"not JSON":         {"{", 400},
		"no event type":    {`{"event_id":"evt_1"}`, 400},
		"no data":          {`{"event_id":"evt_1","event_type":"subscription.created","occurred_at":"2026-01-01T00:00:00Z"}`, 400},
		"no event id":      {strings.Replace(body, `"evt_1"`, `""`, 1), 400},
		"no occurred_at":   {strings.Replace(body, `"occurred_at"`, `"x"`, 1), 400},
		"no status":        {strings.Replace(body, `"status"`, `"x"`, 1), 400},
		"event id path":    {strings.Replace(body, `"evt_1"`, `"../../evt_1"`, 1), 400},
		"resource id path": {strings.Replace(body, `"sub_1"`, `"../events/sub_1"`, 1), 400},
	} {
		t.Run(name, func(t *testing.T) {
			dir := t.TempDir()
			if got := deliver(t, dir, tc.body); got != tc.want {
				t.Errorf("status %d, want %d", got, tc.want)
			}
			if files := stored(t, dir); len(files) != 0 {
				t.Errorf("stored %v", files)
			}
		})
	}
}

func TestSubscriptionLifecycle(t *testing.T) {
	dir := t.TempDir()
	const file = "subscriptions/sub_1.json"
	step := func(body, wantStatus string) {
		t.Helper()
		if code := deliver(t, dir, body); code != 200 {
			t.Fatalf("status %d", code)
		}
		if got := readState(t, dir, file)["status"]; got != wantStatus {
			t.Fatalf("stored status %v, want %s", got, wantStatus)
		}
	}
	step(subscriptionEvent("evt_1", "created", "2026-01-01T00:00:01.1Z", "trialing"), "trialing")
	step(subscriptionEvent("evt_2", "activated", "2026-01-01T00:00:01.2Z", "active"), "active")
	step(subscriptionEvent("evt_4", "canceled", "2026-03-01T00:00:00Z", "canceled"), "canceled")
	// evt_3 happened before evt_4 but arrives after it.
	step(subscriptionEvent("evt_3", "past_due", "2026-02-01T00:00:00Z", "past_due"), "canceled")
	// A repeated event id is not applied again, whatever it carries.
	step(subscriptionEvent("evt_4", "updated", "2026-04-01T00:00:00Z", "active"), "canceled")
	step(subscriptionEvent("evt_5", "updated", "2026-04-01T00:00:00Z", "paused"), "paused")

	got, _ := json.Marshal(readState(t, dir, file))
	const want = `{"billing_cycle":{"frequency":1,"interval":"month"},"customer_id":"ctm_1","id":"sub_1",` +
		`"next_billed_at":"2026-02-01T00:00:00.5Z","occurred_at":"2026-04-01T00:00:00Z","price_ids":["pri_fake"],` +
		`"product_ids":["pro_fake"],"scheduled_change":{"action":"cancel","effective_at":"2026-02-01T00:00:00.5Z"},"status":"paused"}`
	if string(got) != want {
		t.Errorf("state\n%s\nwant\n%s", got, want)
	}
	if event := readState(t, dir, "events/evt_3.json"); event["event_type"] != "subscription.past_due" || event["resource_id"] != "sub_1" {
		t.Errorf("ledger %v", event)
	}
	files := stored(t, dir)
	if len(files) != 6 { // five events and one subscription, no temporary files
		t.Errorf("stored %v", files)
	}
	for _, file := range append(files, filepath.Join(dir, "events"), filepath.Join(dir, "subscriptions")) {
		info, err := os.Stat(file)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm()&0o077 != 0 {
			t.Errorf("%s is %v", file, info.Mode())
		}
	}
}

func TestTransactionCompleted(t *testing.T) {
	dir := t.TempDir()
	// Simulated events carry other id prefixes than evt_.
	body := `{"event_id":"ntfsimevt_1","event_type":"transaction.completed","occurred_at":"2026-01-01T00:00:00.25Z","data":{
		"id":"txn_1","status":"completed","customer_id":"ctm_1","subscription_id":"sub_1","currency_code":"USD",
		"billed_at":"2026-01-01T00:00:00Z","items":[{"price":{"id":"pri_fake","product_id":"pro_fake"}}],
		"details":{"totals":{"grand_total":"3900","currency_code":"USD"}},
		"payments":[{"method_details":{"card":{"last4":"4242","cardholder_name":"Ada Example"}}}]}}`
	if code := deliver(t, dir, body); code != 200 {
		t.Fatal(code)
	}
	got, _ := json.Marshal(readState(t, dir, "transactions/txn_1.json"))
	const want = `{"billed_at":"2026-01-01T00:00:00Z","currency":"USD","customer_id":"ctm_1","grand_total":"3900","id":"txn_1",` +
		`"occurred_at":"2026-01-01T00:00:00.25Z","price_ids":["pri_fake"],"status":"completed","subscription_id":"sub_1"}`
	if string(got) != want {
		t.Errorf("state\n%s\nwant\n%s", got, want)
	}
}

func TestUnhandledEventStoresNothing(t *testing.T) {
	dir := t.TempDir()
	body := strings.Replace(subscriptionEvent("evt_1", "created", "2026-01-01T00:00:00Z", "active"), "subscription.created", "customer.created", 1)
	if code := deliver(t, dir, body); code != 200 {
		t.Fatal(code)
	}
	if files := stored(t, dir); len(files) != 0 {
		t.Fatal(files)
	}
}

// The ledger cannot be written, as if the server died after the state.
func TestRetryAfterPartialWrite(t *testing.T) {
	dir := t.TempDir()
	blocker := filepath.Join(dir, "events")
	body := subscriptionEvent("evt_1", "created", "2026-01-01T00:00:00Z", "active")
	if err := os.MkdirAll(filepath.Join(dir, "subscriptions"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(dir, "missing", "events"), blocker); err != nil {
		t.Fatal(err)
	}
	if code := deliver(t, dir, body); code != 500 {
		t.Fatalf("status %d, want 500 so Paddle retries", code)
	}
	if got := readState(t, dir, "subscriptions/sub_1.json")["status"]; got != "active" {
		t.Fatal(got)
	}
	if err := os.Remove(blocker); err != nil {
		t.Fatal(err)
	}
	if code := deliver(t, dir, body); code != 200 {
		t.Fatal(code)
	}
	if got := readState(t, dir, "events/evt_1.json")["event_id"]; got != "evt_1" {
		t.Fatal(got)
	}
}

func TestConfig(t *testing.T) {
	full := map[string]string{
		"PADDLE_CLIENT_TOKEN":           " test_fake\n",
		"PADDLE_PRICE_STANDARD_MONTHLY": "pri_sm", "PADDLE_PRICE_STANDARD_YEARLY": "pri_sy",
		"PADDLE_PRICE_PRO_MONTHLY": "pri_pm", "PADDLE_PRICE_PRO_YEARLY": "pri_py",
		"PADDLE_PRICE_IMPORTER_MONTHLY": "pri_im", "PADDLE_PRICE_IMPORTER_YEARLY": "pri_iy",
		"PADDLE_WEBHOOK_SECRET": secret,
	}
	const prices = `"prices":{"standard":{"monthly":"pri_sm","yearly":"pri_sy"},"pro":{"monthly":"pri_pm","yearly":"pri_py"},"importer":{"monthly":"pri_im","yearly":"pri_iy"}}`
	const none = `"clientToken":"","prices":{"standard":{"monthly":"","yearly":""},"pro":{"monthly":"","yearly":""},"importer":{"monthly":"","yearly":""}}`
	const disabled = `{"enabled":false,"environment":"sandbox",` + none + `}`

	type testCase struct {
		name    string
		change  map[string]string
		want    string
		wantErr string
	}
	cases := []testCase{
		{"sandbox by default", nil, `{"enabled":true,"environment":"sandbox","clientToken":"test_fake",` + prices + `}`, ""},
		{"production", map[string]string{"PADDLE_ENV": "production", "PADDLE_CLIENT_TOKEN": "live_fake"},
			`{"enabled":true,"environment":"production","clientToken":"live_fake",` + prices + `}`, ""},
		{"live token in sandbox", map[string]string{"PADDLE_CLIENT_TOKEN": "live_fake"}, disabled, "PADDLE_CLIENT_TOKEN"},
		{"test token in production", map[string]string{"PADDLE_ENV": "production"},
			`{"enabled":false,"environment":"production",` + none + `}`, "PADDLE_CLIENT_TOKEN"},
		{"server key as token", map[string]string{"PADDLE_CLIENT_TOKEN": "pdl_fake_apikey"}, disabled, "PADDLE_CLIENT_TOKEN"},
		{"unknown environment", map[string]string{"PADDLE_ENV": "live"}, `{"enabled":false,"environment":"",` + none + `}`, "PADDLE_ENV"},
	}
	unset := map[string]string{}
	for key := range full {
		if key == "PADDLE_WEBHOOK_SECRET" {
			continue
		}
		unset[key] = ""
		cases = append(cases, testCase{"without " + key, map[string]string{key: " "}, disabled, key})
	}
	cases = append(cases, testCase{"not set up", unset, disabled, ""})

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			env := maps.Clone(full)
			maps.Copy(env, tc.change)
			cfg, err := ParseConfig(func(key string) string { return env[key] })
			if (err != nil) != (tc.wantErr != "") {
				t.Fatalf("error %v, want one naming %q", err, tc.wantErr)
			}
			if err != nil {
				if !strings.Contains(err.Error(), tc.wantErr) {
					t.Errorf("error %q does not name %s", err, tc.wantErr)
				}
				for _, private := range []string{secret, "fake"} {
					if strings.Contains(err.Error(), private) {
						t.Errorf("error %q leaks a value", err)
					}
				}
			}
			if cfg.WebhookSecret != secret || cfg.DataDir != ".data/paddle" {
				t.Errorf("webhook settings lost: %+v", cfg)
			}
			w := serve(cfg, httptest.NewRequest("GET", "/api/billing/config", nil))
			if got := strings.TrimSpace(w.Body.String()); w.Code != 200 || got != tc.want {
				t.Errorf("%d\n%s\nwant\n%s", w.Code, got, tc.want)
			}
			if w.Header().Get("Cache-Control") != "no-store" {
				t.Error(w.Header())
			}
		})
	}
}
