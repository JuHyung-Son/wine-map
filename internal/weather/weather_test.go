package weather

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"
)

const (
	testKey  = "s3cret-key"
	okBody   = `{"latitude":47,"timezone":"Europe/Paris","hourly":{"time":[1619042400,1619046000],"temperature_2m":[-1.5,null],"precipitation":[0,0.2],"snowfall":[0,null],"wind_speed_10m":[5.4,6],"wind_direction_10m":[350,10],"cloud_cover":[100,0],"relative_humidity_2m":[81,80],"weather_code":[3,null]}}`
	okFields = `"timezone":"Europe/Paris","time":[1619042400,1619046000],"temperature":[-1.5,null],"precipitation":[0,0.2],"snowfall":[0,null],"wind_speed":[5.4,6],"wind_direction":[350,10],"cloud_cover":[100,0],"humidity":[81,80],"weather_code":[3,null]}`

	frost = "lat=47.04&lon=4.84&date=2021-04-08"
	today = "lat=47.04&lon=4.84&date=2026-06-15"
)

func evaluation(name string) string {
	return map[string]string{"WINEMAP_WEATHER": "evaluation"}[name]
}

func withKey(name string) string {
	return map[string]string{"WINEMAP_OPEN_METEO_KEY": testKey}[name]
}

// fixture is a proxy whose requests to any host reach a local fake Open-Meteo.
type fixture struct {
	t     *testing.T
	proxy *Proxy
	mux   *http.ServeMux

	mu     sync.Mutex
	now    time.Time
	answer http.HandlerFunc
	seen   []*http.Request // as Open-Meteo received them
	logs   bytes.Buffer
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func newFixture(t *testing.T, getenv func(string) string) *fixture {
	t.Helper()
	f := &fixture{t: t, mux: http.NewServeMux(), now: time.Date(2026, 6, 15, 12, 0, 0, 0, time.UTC)}
	f.reply(http.StatusOK, okBody)
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		f.seen = append(f.seen, r)
		answer := f.answer
		f.mu.Unlock()
		answer(w, r)
	}))
	t.Cleanup(up.Close)
	addr := strings.TrimPrefix(up.URL, "http://")

	cfg, _ := ParseConfig(getenv)
	f.proxy = New(cfg)
	f.proxy.Client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.Scheme != "https" {
			t.Errorf("upstream request over %s", r.URL.Scheme)
		}
		local := r.Clone(r.Context())
		local.Host = r.URL.Host
		local.URL.Scheme, local.URL.Host = "http", addr
		return http.DefaultTransport.RoundTrip(local)
	})
	f.proxy.Now = func() time.Time {
		f.mu.Lock()
		defer f.mu.Unlock()
		return f.now
	}
	f.proxy.Logf = func(format string, args ...any) {
		f.mu.Lock()
		defer f.mu.Unlock()
		fmt.Fprintf(&f.logs, format+"\n", args...)
	}
	f.proxy.Routes(f.mux)
	return f
}

func (f *fixture) respond(h http.HandlerFunc) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.answer = h
}

func (f *fixture) reply(status int, body string) {
	f.respond(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(status)
		io.WriteString(w, body)
	})
}

func (f *fixture) advance(d time.Duration) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.now = f.now.Add(d)
}

func (f *fixture) upstream() []*http.Request {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]*http.Request(nil), f.seen...)
}

func (f *fixture) logged() string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.logs.String()
}

func (f *fixture) get(query string) *httptest.ResponseRecorder {
	return f.serve(httptest.NewRequest(http.MethodGet, "/api/weather?"+query, nil))
}

func (f *fixture) serve(r *http.Request) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	f.mux.ServeHTTP(w, r)
	return w
}

func (f *fixture) wantCalls(n int) {
	f.t.Helper()
	if got := len(f.upstream()); got != n {
		f.t.Fatalf("upstream calls = %d, want %d", got, n)
	}
}

func wantOK(t *testing.T, w *httptest.ResponseRecorder, source, cacheControl string) {
	t.Helper()
	want := `{"source":"` + source + `",` + okFields
	if w.Code != http.StatusOK || w.Body.String() != want {
		t.Fatalf("got %d %s\nwant 200 %s", w.Code, w.Body, want)
	}
	if got := w.Header().Get("Cache-Control"); got != cacheControl {
		t.Fatalf("Cache-Control = %q, want %q", got, cacheControl)
	}
	if got := w.Header().Get("Content-Type"); got != "application/json" {
		t.Fatalf("Content-Type = %q", got)
	}
}

func wantError(t *testing.T, w *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	if w.Code != status || strings.TrimSpace(w.Body.String()) != `{"error":"`+code+`"}` {
		t.Fatalf("got %d %s, want %d %s", w.Code, w.Body, status, code)
	}
	if got := w.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control = %q on an error", got)
	}
}

func TestInvalidRequests(t *testing.T) {
	f := newFixture(t, evaluation)
	for _, q := range []string{
		"",
		"lon=4.84&date=2021-04-08",
		"lat=47.04&date=2021-04-08",
		"lat=47.04&lon=4.84",
		"lat=x&lon=4.84&date=2021-04-08",
		"lat=NaN&lon=4.84&date=2021-04-08",
		"lat=47.04&lon=Inf&date=2021-04-08",
		"lat=90.01&lon=4.84&date=2021-04-08",
		"lat=-90.01&lon=4.84&date=2021-04-08",
		"lat=47.04&lon=180.01&date=2021-04-08",
		"lat=47.04&lon=-180.01&date=2021-04-08",
		"lat=47.04&lon=4.84&date=2021-02-29",
		"lat=47.04&lon=4.84&date=2021-4-8",
		"lat=47.04&lon=4.84&date=20210408",
		"lat=47.04&lon=4.84&date=2021-04-08T00:00",
		"lat=47.04&lon=4.84&date=1939-12-31",
		"lat=47.04&lon=4.84&date=2026-06-17",
	} {
		t.Run(q, func(t *testing.T) { wantError(t, f.get(q), http.StatusBadRequest, "invalid_request") })
	}
	f.wantCalls(0)
}

func TestUpstreamRequest(t *testing.T) {
	const (
		forecast = "api.open-meteo.com/v1/forecast"
		archive  = "archive-api.open-meteo.com/v1/archive"
	)
	for _, tc := range []struct {
		name, query, endpoint, lat, lon, start, end string
	}{
		{"past day", frost, archive, "47.0", "4.8", "2021-04-07", "2021-04-09"},
		{"first day", "lat=90&lon=180&date=1940-01-01", archive, "90.0", "180.0", "1940-01-01", "1940-01-02"},
		{"newest archive day", "lat=-90&lon=-180&date=2026-06-07", archive, "-90.0", "-180.0", "2026-06-06", "2026-06-08"},
		{"oldest forecast day", "lat=47.04&lon=4.84&date=2026-06-08", forecast, "47.0", "4.8", "2026-06-07", "2026-06-09"},
		{"tomorrow", "lat=47.04&lon=4.84&date=2026-06-16", forecast, "47.0", "4.8", "2026-06-15", "2026-06-17"},
		{"no negative zero", "lat=-0.04&lon=-0.01&date=2021-04-08", archive, "0.0", "0.0", "2021-04-07", "2021-04-09"},
		{"negative rounding", "lat=-33.94&lon=-70.68&date=2021-04-08", archive, "-33.9", "-70.7", "2021-04-07", "2021-04-09"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t, evaluation)
			if w := f.get(tc.query); w.Code != http.StatusOK {
				t.Fatalf("%d %s", w.Code, w.Body)
			}
			f.wantCalls(1)
			r := f.upstream()[0]
			if got := r.Host + r.URL.Path; got != tc.endpoint {
				t.Errorf("endpoint = %s, want %s", got, tc.endpoint)
			}
			want := url.Values{
				"latitude": {tc.lat}, "longitude": {tc.lon}, "start_date": {tc.start}, "end_date": {tc.end},
				"timezone": {"auto"}, "timeformat": {"unixtime"},
				"hourly": {"temperature_2m,precipitation,snowfall,wind_speed_10m,wind_direction_10m,cloud_cover,relative_humidity_2m,weather_code"},
			}
			if got := r.URL.Query(); got.Encode() != want.Encode() {
				t.Errorf("query\n got %v\nwant %v", got, want)
			}
		})
	}
}

func TestVisitorIsNotForwarded(t *testing.T) {
	f := newFixture(t, evaluation)
	r := httptest.NewRequest(http.MethodGet, "/api/weather?"+frost, nil)
	r.RemoteAddr = "203.0.113.9:4000"
	for _, name := range []string{"X-Forwarded-For", "User-Agent", "Cookie", "Referer", "Accept-Language"} {
		r.Header.Set(name, "visitor-203.0.113.9")
	}
	wantOK(t, f.serve(r), "archive", "public, max-age=86400")
	f.wantCalls(1)
	if sent := fmt.Sprint(f.upstream()[0].Header); strings.Contains(sent, "203.0.113.9") {
		t.Fatalf("visitor data went upstream: %s", sent)
	}
}

func TestCache(t *testing.T) {
	for _, tc := range []struct {
		source, query string
		ttl           time.Duration
		fresh, later  string
	}{
		{"forecast", today, 15 * time.Minute, "public, max-age=900", "public, max-age=1"},
		{"archive", frost, 24 * time.Hour, "public, max-age=86400", "public, max-age=1"},
	} {
		t.Run(tc.source, func(t *testing.T) {
			f := newFixture(t, evaluation)
			wantOK(t, f.get(tc.query), tc.source, tc.fresh)
			f.advance(tc.ttl - time.Second)
			// Another position in the same 0.1 degree cell.
			wantOK(t, f.get(strings.Replace(tc.query, "47.04", "46.96", 1)), tc.source, tc.later)
			f.wantCalls(1)
			f.advance(time.Second)
			wantOK(t, f.get(tc.query), tc.source, tc.fresh)
			f.wantCalls(2)
		})
	}
}

func TestCacheIsBounded(t *testing.T) {
	f := newFixture(t, evaluation)
	query := func(i int) string { return fmt.Sprintf("lat=%.1f&lon=4.8&date=2021-04-08", float64(i)/10) }
	for i := range maxEntries + 1 {
		if w := f.get(query(i)); w.Code != http.StatusOK {
			t.Fatalf("request %d: %d %s", i, w.Code, w.Body)
		}
		f.advance(2 * time.Second) // stays under the call cap
	}
	f.wantCalls(maxEntries + 1)
	f.get(query(1))
	f.get(query(maxEntries))
	f.wantCalls(maxEntries + 1)
	f.get(query(0)) // the oldest one made room
	f.wantCalls(maxEntries + 2)
}

func TestConcurrentRequestsShareOneCall(t *testing.T) {
	f := newFixture(t, evaluation)
	release := make(chan struct{})
	f.respond(func(w http.ResponseWriter, _ *http.Request) {
		<-release
		io.WriteString(w, okBody)
	})
	const visitors = 20
	answers := make(chan *httptest.ResponseRecorder, visitors)
	for range visitors {
		go func() { answers <- f.get(frost) }()
	}
	time.Sleep(100 * time.Millisecond) // lets a second upstream call show up
	close(release)
	for range visitors {
		wantOK(t, <-answers, "archive", "public, max-age=86400")
	}
	f.wantCalls(1)
}

func TestVisitorLeavingDoesNotFailOthers(t *testing.T) {
	f := newFixture(t, evaluation)
	started, release := make(chan struct{}), make(chan struct{})
	f.respond(func(w http.ResponseWriter, _ *http.Request) {
		close(started)
		<-release
		io.WriteString(w, okBody)
	})
	ctx, leave := context.WithCancel(context.Background())
	left := make(chan struct{})
	go func() {
		f.serve(httptest.NewRequestWithContext(ctx, http.MethodGet, "/api/weather?"+frost, nil))
		close(left)
	}()
	<-started
	answer := make(chan *httptest.ResponseRecorder)
	go func() { answer <- f.get(frost) }()
	leave()
	<-left
	close(release)
	wantOK(t, <-answer, "archive", "public, max-age=86400")
	f.wantCalls(1)
}

func TestUpstreamFailures(t *testing.T) {
	const marker = "upstream-marker"
	malformed := func(old, new string) string {
		if !strings.Contains(okBody, old) {
			t.Fatalf("%q is not in the sample body", old)
		}
		return strings.Replace(okBody, old, new, 1)
	}
	for _, tc := range []struct {
		name   string
		status int
		body   string
	}{
		{"server error", 500, marker},
		{"rate limited", 429, `{"error":true,"reason":"` + marker + `"}`},
		{"redirect", 302, ""},
		{"not JSON", 200, "<html>" + marker},
		{"truncated", 200, okBody[:len(okBody)-10]},
		{"no hourly", 200, `{"timezone":"Europe/Paris","reason":"` + marker + `"}`},
		{"no hours", 200, `{"timezone":"Europe/Paris","hourly":{"time":[],"temperature_2m":[],"precipitation":[],"snowfall":[],"wind_speed_10m":[],"wind_direction_10m":[],"cloud_cover":[],"relative_humidity_2m":[],"weather_code":[]}}`},
		{"no time zone", 200, malformed(`"timezone":"Europe/Paris",`, "")},
		{"missing series", 200, malformed(`"snowfall":[0,null],`, "")},
		{"null series", 200, malformed(`[0,null]`, "null")},
		{"short series", 200, malformed(`[100,0]`, "[100]")},
		{"long series", 200, malformed(`[100,0]`, "[100,0,0]")},
		{"text value", 200, malformed(`5.4`, `"`+marker+`"`)},
		{"null hour", 200, malformed(`1619046000`, "null")},
		{"text hours", 200, malformed(`1619046000`, `"2021-04-08T00:00"`)},
		{"too large", 200, okBody + strings.Repeat(" ", maxBody)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t, withKey)
			f.respond(func(w http.ResponseWriter, r *http.Request) {
				if tc.status == http.StatusFound {
					w.Header().Set("Location", "https://elsewhere.example/")
				}
				w.WriteHeader(tc.status)
				io.WriteString(w, tc.body)
			})
			wantError(t, f.get(frost), http.StatusBadGateway, "weather_unavailable")
			f.wantCalls(1)
			if logs := f.logged(); logs == "" || strings.Contains(logs, marker) || strings.Contains(logs, testKey) {
				t.Fatalf("log = %q", logs)
			}
			f.reply(http.StatusOK, okBody) // a failure is not cached
			wantOK(t, f.get(frost), "archive", "public, max-age=86400")
		})
	}
}

func TestTimeout(t *testing.T) {
	f := newFixture(t, withKey)
	// Slow archive days take about 10 s, and cmd/server drops an answer after 30 s.
	if got := f.proxy.Client.Timeout; got < 15*time.Second || got > 25*time.Second {
		t.Fatalf("upstream timeout = %s", f.proxy.Client.Timeout)
	}
	f.proxy.Client.Timeout = 50 * time.Millisecond
	f.respond(func(_ http.ResponseWriter, r *http.Request) { <-r.Context().Done() })
	wantError(t, f.get(frost), http.StatusBadGateway, "weather_unavailable")
	if logs := f.logged(); logs == "" || strings.Contains(logs, testKey) || strings.Contains(logs, "latitude") {
		t.Fatalf("log = %q", logs)
	}
}

func TestStaleAfterFailedRefresh(t *testing.T) {
	f := newFixture(t, evaluation)
	f.get(today)
	f.advance(16 * time.Minute)
	f.reply(http.StatusInternalServerError, "")
	wantOK(t, f.get(today), "forecast", "public, max-age=60")
	wantOK(t, f.get(today), "forecast", "public, max-age=60")
	f.wantCalls(2) // the failing service is left alone for a minute
	f.advance(time.Minute)
	f.reply(http.StatusOK, okBody)
	wantOK(t, f.get(today), "forecast", "public, max-age=900")
	f.wantCalls(3)
}

func TestMinuteLimit(t *testing.T) {
	f := newFixture(t, evaluation)
	f.get(today)
	f.advance(16 * time.Minute)
	query := func(i int) string { return fmt.Sprintf("lat=%.1f&lon=4.8&date=2021-04-08", float64(i)/10) }
	for i := range 240 {
		if w := f.get(query(i)); w.Code != http.StatusOK {
			t.Fatalf("request %d: %d %s", i, w.Code, w.Body)
		}
	}
	wantError(t, f.get(query(240)), http.StatusServiceUnavailable, "weather_busy")
	wantOK(t, f.get(query(0)), "archive", "public, max-age=86400")
	wantOK(t, f.get(today), "forecast", "public, max-age=60") // expired, still better than nothing
	f.wantCalls(241)
	f.advance(time.Minute)
	wantOK(t, f.get(query(240)), "archive", "public, max-age=86400")
	f.wantCalls(242)
}

func TestConfiguration(t *testing.T) {
	env := func(key, mode string) func(string) string {
		return func(name string) string {
			return map[string]string{"WINEMAP_OPEN_METEO_KEY": key, "WINEMAP_WEATHER": mode}[name]
		}
	}
	for _, tc := range []struct {
		name, key, mode string
		invalid         bool
	}{{name: "unset"}, {name: "blank", key: " ", mode: " "}, {name: "unknown mode", mode: "on", invalid: true}} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := ParseConfig(env(tc.key, tc.mode)); (err != nil) != tc.invalid {
				t.Fatalf("err = %v", err)
			}
			f := newFixture(t, env(tc.key, tc.mode))
			wantError(t, f.get(frost), http.StatusServiceUnavailable, "weather_disabled")
			wantError(t, f.get("lat=x"), http.StatusServiceUnavailable, "weather_disabled")
			f.wantCalls(0)
		})
	}
	for _, mode := range []string{"", "evaluation", "on"} {
		t.Run("key with mode "+mode, func(t *testing.T) {
			f := newFixture(t, env(testKey, mode))
			wantOK(t, f.get(frost), "archive", "public, max-age=86400")
			wantOK(t, f.get(today), "forecast", "public, max-age=900")
			f.wantCalls(2)
			for i, host := range []string{"customer-archive-api.open-meteo.com", "customer-api.open-meteo.com"} {
				r := f.upstream()[i]
				if r.Host != host || r.URL.Query().Get("apikey") != testKey {
					t.Errorf("call %d went to %s with key %q", i, r.Host, r.URL.Query().Get("apikey"))
				}
			}
		})
	}
}
