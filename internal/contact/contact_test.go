package contact

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func post(t *testing.T, h *Handler, body, ip string) *httptest.ResponseRecorder {
	t.Helper()
	mux := http.NewServeMux()
	h.Routes(mux)
	r := httptest.NewRequest("POST", "/api/contact", strings.NewReader(body))
	r.Header.Set("Content-Type", "application/json")
	if ip != "" {
		r.Header.Set("X-Forwarded-For", "10.0.0.1, "+ip)
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	return w
}

func spooled(t *testing.T, dir string) []Message {
	t.Helper()
	files, _ := filepath.Glob(filepath.Join(dir, "*.json"))
	var out []Message
	for _, f := range files {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		var m Message
		if err := json.Unmarshal(b, &m); err != nil {
			t.Fatal(err)
		}
		out = append(out, m)
	}
	return out
}

func TestStoresValidMessage(t *testing.T) {
	dir := t.TempDir()
	h := New(dir)
	w := post(t, h, `{"kind":"data","message":"  Musigny 경계가 이상해요  ","reply":"a@example.com","page":"/?c=musigny"}`, "1.2.3.4")
	if w.Code != http.StatusNoContent {
		t.Fatalf("code %d %s", w.Code, w.Body)
	}
	ms := spooled(t, dir)
	if len(ms) != 1 {
		t.Fatalf("%d files", len(ms))
	}
	m := ms[0]
	if m.Kind != "data" || m.Message != "Musigny 경계가 이상해요" || m.Reply != "a@example.com" || m.Page != "/?c=musigny" || m.Time.IsZero() {
		t.Fatalf("%+v", m)
	}
	// no IP anywhere in the stored file
	files, _ := filepath.Glob(filepath.Join(dir, "*.json"))
	b, _ := os.ReadFile(files[0])
	if strings.Contains(string(b), "1.2.3.4") {
		t.Fatal("IP stored")
	}
	if left, _ := filepath.Glob(filepath.Join(dir, ".tmp", "*")); len(left) != 0 {
		t.Fatal("temp file left behind")
	}
}

func TestRejectsInvalid(t *testing.T) {
	long := strings.Repeat("가", MaxMessage+1)
	cases := map[string]string{
		"kind":     `{"kind":"spam","message":"x"}`,
		"region":   `{"kind":"visit","message":"x","region":"a@b.com"}`,
		"regionUp": `{"kind":"visit","message":"x","region":"Bordeaux"}`,
		"empty":    `{"kind":"other","message":"   "}`,
		"long":     `{"kind":"other","message":"` + long + `"}`,
		"email":    `{"kind":"other","message":"x","reply":"not an email"}`,
		"name":     `{"kind":"other","message":"x","reply":"Bob <b@example.com>"}`,
		"unknown":  `{"kind":"other","message":"x","ip":"1"}`,
		"notjson":  `kind=other`,
		"twoValue": `{"kind":"other","message":"x"} {}`,
	}
	for name, body := range cases {
		dir := t.TempDir()
		w := post(t, New(dir), body, "")
		if w.Code != http.StatusBadRequest {
			t.Errorf("%s: code %d", name, w.Code)
		}
		if len(spooled(t, dir)) != 0 {
			t.Errorf("%s: stored", name)
		}
	}
	// exactly the limit is fine
	if w := post(t, New(t.TempDir()), `{"kind":"other","message":"`+strings.Repeat("가", MaxMessage)+`"}`, ""); w.Code != http.StatusNoContent {
		t.Fatalf("at limit: %d", w.Code)
	}
}

func TestVisitIntentStoresRegionWithoutReply(t *testing.T) {
	dir := t.TempDir()
	w := post(t, New(dir), `{"kind":"visit","message":"Tell me when the Barolo guide is ready.","region":"barolo","page":"/contact?kind=visit&region=barolo"}`, "")
	if w.Code != http.StatusNoContent {
		t.Fatalf("code %d %s", w.Code, w.Body)
	}
	ms := spooled(t, dir)
	if len(ms) != 1 {
		t.Fatalf("%d files", len(ms))
	}
	m := ms[0]
	if m.Kind != "visit" || m.Region != "barolo" || m.Reply != "" || m.Message != "Tell me when the Barolo guide is ready." {
		t.Fatalf("%+v", m)
	}
	files, _ := filepath.Glob(filepath.Join(dir, "*.json"))
	b, _ := os.ReadFile(files[0])
	if strings.Contains(string(b), "@") {
		t.Fatal("stored file contains an address")
	}
}

func TestRequiresJSONContentType(t *testing.T) {
	mux := http.NewServeMux()
	New(t.TempDir()).Routes(mux)
	r := httptest.NewRequest("POST", "/api/contact", strings.NewReader(`{"kind":"other","message":"x"}`))
	r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("code %d", w.Code)
	}
}

func TestHoneypotIsDroppedSilently(t *testing.T) {
	dir := t.TempDir()
	w := post(t, New(dir), `{"kind":"other","message":"buy now","website":"http://spam"}`, "")
	if w.Code != http.StatusNoContent || len(spooled(t, dir)) != 0 {
		t.Fatalf("code %d, stored %d", w.Code, len(spooled(t, dir)))
	}
}

func TestRateLimits(t *testing.T) {
	dir := t.TempDir()
	now := time.Date(2026, 10, 18, 9, 0, 0, 0, time.UTC)
	h := New(dir)
	h.PerIP, h.Daily = 2, 3
	h.Now = func() time.Time { return now }
	body := `{"kind":"other","message":"hi"}`
	codes := []int{}
	for _, ip := range []string{"1.1.1.1", "1.1.1.1", "1.1.1.1", "2.2.2.2", "3.3.3.3"} {
		codes = append(codes, post(t, h, body, ip).Code)
	}
	want := []int{204, 204, 429, 204, 429} // per-address limit, then daily limit
	for i := range want {
		if codes[i] != want[i] {
			t.Fatalf("codes %v, want %v", codes, want)
		}
	}
	// a new day resets both
	now = now.Add(24 * time.Hour)
	if c := post(t, h, body, "1.1.1.1").Code; c != 204 {
		t.Fatalf("next day: %d", c)
	}
	if n := len(spooled(t, dir)); n != 4 {
		t.Fatalf("%d stored", n)
	}
}

func TestNoDirectoryFails(t *testing.T) {
	if c := post(t, New(""), `{"kind":"other","message":"x"}`, "").Code; c != http.StatusInternalServerError {
		t.Fatalf("code %d", c)
	}
}

// Onboarding mail shares the spool, and its kinds choose who receives it.
func TestFormCannotSendOnboardingMail(t *testing.T) {
	for _, kind := range []string{"onboarding", "onboarding_edit", "onboarding_welcome", "subscription"} {
		dir := t.TempDir()
		if w := post(t, New(dir), `{"kind":"`+kind+`","message":"x"}`, ""); w.Code != http.StatusBadRequest {
			t.Errorf("%s: %d", kind, w.Code)
		}
		if files, _ := os.ReadDir(dir); len(files) != 0 {
			t.Errorf("%s: spooled %v", kind, files)
		}
	}
}
