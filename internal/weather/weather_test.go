package weather

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"golang.org/x/time/rate"
)

const (
	metHost  = "api.met.no"
	nasaHost = "power.larc.nasa.gov"

	beaune = "lat=47&lon=4.8&date="
	frost  = beaune + "2021-04-08"
	today  = beaune + "2026-12-23"

	modified = "Wed, 23 Dec 2026 13:42:07 GMT"
)

// clock is when testdata/met_hourly.json was fetched.
var clock = time.Date(2026, time.December, 23, 13, 42, 7, 0, time.UTC)

// fixture is a proxy whose requests to any host reach a local fake upstream.
type fixture struct {
	t     *testing.T
	proxy *Proxy
	mux   *http.ServeMux

	mu     sync.Mutex
	now    time.Time
	answer http.HandlerFunc
	seen   []*http.Request // as the upstream received them
	logs   bytes.Buffer
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func newFixture(t *testing.T) *fixture {
	t.Helper()
	f := &fixture{t: t, mux: http.NewServeMux(), now: clock, answer: recorded}
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		f.seen = append(f.seen, r)
		answer := f.answer
		f.mu.Unlock()
		answer(w, r)
	}))
	t.Cleanup(up.Close)
	addr := strings.TrimPrefix(up.URL, "http://")

	f.proxy = New()
	for _, u := range f.proxy.upstreams {
		u.limiter = rate.NewLimiter(rate.Inf, 1)
	}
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

func recording(name string) string {
	raw, err := os.ReadFile("testdata/" + name + ".json")
	if err != nil {
		panic(err)
	}
	return string(raw)
}

// recorded answers with what the real services said, cut down to a few hours.
func recorded(w http.ResponseWriter, r *http.Request) {
	name := "met_hourly"
	if r.Host == nasaHost {
		start := r.URL.Query().Get("start")
		if strings.Contains(r.URL.Path, "/daily/") {
			name = "nasa_daily_" + start[:4]
		} else {
			name = "nasa_hourly_" + start[:6]
		}
	} else {
		w.Header().Set("Expires", "Wed, 23 Dec 2026 14:12:20 GMT")
		w.Header().Set("Last-Modified", modified)
	}
	io.WriteString(w, recording(name))
}

// steady answers any request with the same weather for every hour.
func steady(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	if r.Host == metHost {
		var entries []string
		for i := range 72 {
			entries = append(entries, fmt.Sprintf(`{"time":%q,"data":{"instant":{"details":{"air_temperature":1,"wind_speed":10,"wind_from_direction":90}}}}`,
				clock.Truncate(time.Hour).Add(time.Duration(i)*time.Hour).Format(time.RFC3339)))
		}
		fmt.Fprintf(w, `{"properties":{"timeseries":[%s]}}`, strings.Join(entries, ","))
		return
	}
	layout, step := "2006010215", time.Hour
	if strings.Contains(r.URL.Path, "/daily/") {
		layout, step = "20060102", 24*time.Hour
	}
	start, _ := time.Parse("20060102", q.Get("start"))
	end, _ := time.Parse("20060102", q.Get("end"))
	var values []string
	for t := start; t.Before(end.AddDate(0, 0, 1)); t = t.Add(step) {
		values = append(values, fmt.Sprintf(`"%s":1`, t.Format(layout)))
	}
	all := "{" + strings.Join(values, ",") + "}"
	fmt.Fprintf(w, `{"properties":{"parameter":{"T2M":%[1]s,"PRECTOTCORR":%[1]s,"WS10M":%[1]s,"WD10M":%[1]s,"RH2M":%[1]s}}}`, all)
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
	return slices.Clone(f.seen)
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

func wantOK(t *testing.T, w *httptest.ResponseRecorder, maxAge string) {
	t.Helper()
	if w.Code != http.StatusOK {
		t.Fatalf("got %d %s", w.Code, w.Body)
	}
	if got := w.Header().Get("Cache-Control"); got != "public, max-age="+maxAge {
		t.Fatalf("Cache-Control = %q, want max-age=%s", got, maxAge)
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

// table is an answer of /api/weather, its values as they are written.
type table struct {
	Resolution, Timezone string
	Time                 []int64
	columns              [][]json.RawMessage
}

func readTable(t *testing.T, w *httptest.ResponseRecorder) table {
	t.Helper()
	var res table
	var fields map[string]json.RawMessage
	if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), &res) != nil || json.Unmarshal(w.Body.Bytes(), &fields) != nil {
		t.Fatalf("got %d %s", w.Code, w.Body)
	}
	for _, name := range []string{"source", "temperature", "precipitation", "snowfall", "wind_speed", "wind_direction", "cloud_cover", "humidity", "weather_code"} {
		var column []json.RawMessage
		if err := json.Unmarshal(fields[name], &column); err != nil || len(column) != len(res.Time) {
			t.Fatalf("%s: %d values for %d times, %v", name, len(column), len(res.Time), err)
		}
		res.columns = append(res.columns, column)
	}
	return res
}

const nothing = "null null null null null null null null null"

// at returns the values of one time, in the order of readTable.
func (a table) at(t *testing.T, when string) string {
	t.Helper()
	instant, err := time.Parse(time.RFC3339, when)
	i := slices.Index(a.Time, instant.Unix())
	if err != nil || i < 0 {
		t.Fatalf("no %s in the answer", when)
	}
	var values []string
	for _, column := range a.columns {
		values = append(values, strings.Trim(string(column[i]), `"`))
	}
	return strings.Join(values, " ")
}

func (a table) want(t *testing.T, rows map[string]string) {
	t.Helper()
	for when, want := range rows {
		if got := a.at(t, when); got != want {
			t.Errorf("%s\n got %s\nwant %s", when, got, want)
		}
	}
}

func TestInvalidRequests(t *testing.T) {
	f := newFixture(t)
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
		"lat=47.04&lon=4.84&date=1980-12-31",
		"lat=47.04&lon=4.84&date=2027-01-03",
	} {
		t.Run(q, func(t *testing.T) { wantError(t, f.get(q), http.StatusBadRequest, "invalid_request") })
	}
	f.wantCalls(0)
}

// calls returns "met LAT,LON" and "nasa ENDPOINT LAT,LON START-END", sorted.
func (f *fixture) calls() []string {
	var calls []string
	for _, r := range f.upstream() {
		q := r.URL.Query()
		switch r.Host + r.URL.Path {
		case metHost + "/weatherapi/locationforecast/2.0/compact":
			calls = append(calls, "met "+q.Get("lat")+","+q.Get("lon"))
		case nasaHost + "/api/temporal/hourly/point", nasaHost + "/api/temporal/daily/point":
			calls = append(calls, fmt.Sprintf("nasa %s %s,%s %s-%s", strings.Split(r.URL.Path, "/")[3],
				q.Get("latitude"), q.Get("longitude"), q.Get("start"), q.Get("end")))
		default:
			f.t.Errorf("call to %s%s", r.Host, r.URL.Path)
		}
	}
	slices.Sort(calls)
	return calls
}

func TestUpstreamRequests(t *testing.T) {
	const april = "20210401-20210430"
	for _, tc := range []struct {
		name, query string
		want        []string
	}{
		{"past day", "lat=47.04&lon=4.84&date=2021-04-08", []string{"nasa hourly 47,5 " + april}},
		{"cell corner", "lat=-33.76&lon=-70.96&date=2021-04-08", []string{"nasa hourly -34,-71.25 " + april}},
		{"no negative zero", "lat=-0.004&lon=-0.004&date=2021-04-08", []string{"nasa hourly 0,0 " + april}},
		{"antimeridian", "lat=90&lon=180&date=2021-04-08", []string{"nasa hourly 90,-180 " + april}},
		{"end of a month", beaune + "2021-04-30", []string{"nasa hourly 47,5 " + april, "nasa hourly 47,5 20210501-20210531"}},
		{"leap day", beaune + "2024-02-28", []string{"nasa hourly 47,5 20240201-20240229"}},
		{"first hourly day", beaune + "2001-01-02", []string{"nasa hourly 47,5 20010101-20010131"}},
		{"last daily day", beaune + "2001-01-01", []string{"nasa daily 47,5 20010101-20011231"}},
		{"first day", beaune + "1981-01-01", []string{"nasa daily 47,5 19810101-19811231"}},
		{"two days ago", beaune + "2026-12-21", []string{"nasa hourly 47,5 20261201-20261221"}},
		{"yesterday", beaune + "2026-12-22", []string{"met 47,4.8", "nasa hourly 47,5 20261201-20261221"}},
		{"today", "lat=47.0449&lon=-4.836&date=2026-12-23", []string{"met 47,-4.8"}},
		{"last day", beaune + "2027-01-02", []string{"met 47,4.8"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t)
			f.respond(steady)
			if w := f.get(tc.query); w.Code != http.StatusOK {
				t.Fatalf("%d %s", w.Code, w.Body)
			}
			if got := f.calls(); !slices.Equal(got, tc.want) {
				t.Errorf("calls\n got %q\nwant %q", got, tc.want)
			}
		})
	}
}

func TestNASARequest(t *testing.T) {
	for query, standard := range map[string]string{frost: "UTC", beaune + "1985-07-01": "LST"} {
		f := newFixture(t)
		f.get(query)
		f.wantCalls(1)
		q := f.upstream()[0].URL.Query()
		if q.Get("time-standard") != standard || q.Get("format") != "JSON" || q.Get("community") == "" ||
			q.Get("parameters") != "T2M,PRECTOTCORR,PRECSNOLAND,WS10M,WD10M,RH2M,CLOUD_AMT" {
			t.Errorf("query = %v", q)
		}
	}
}

func TestVisitorIsNotForwarded(t *testing.T) {
	for _, query := range []string{frost, today} {
		f := newFixture(t)
		r := httptest.NewRequest(http.MethodGet, "/api/weather?"+query, nil)
		r.RemoteAddr = "203.0.113.9:4000"
		for _, name := range []string{"X-Forwarded-For", "User-Agent", "Cookie", "Referer", "Accept-Language"} {
			r.Header.Set(name, "visitor-203.0.113.9")
		}
		if w := f.serve(r); w.Code != http.StatusOK {
			t.Fatalf("%d %s", w.Code, w.Body)
		}
		f.wantCalls(1)
		sent := f.upstream()[0].Header
		if strings.Contains(fmt.Sprint(sent), "203.0.113.9") {
			t.Fatalf("visitor data went upstream: %s", sent)
		}
		if got := sent.Get("User-Agent"); got != "WineGIS/1.0 (https://winegis.com; support@winegis.com)" {
			t.Fatalf("User-Agent = %q", got)
		}
	}
}

// The columns are source, temperature, precipitation, snowfall, wind speed and
// direction, cloud cover, humidity and weather code.
func TestPastHours(t *testing.T) {
	f := newFixture(t)
	a := readTable(t, f.get(frost))
	if a.Resolution != "hourly" || a.Timezone != "Europe/Paris" || len(a.Time) != 72 {
		t.Errorf("%s hours in %s, %d of them", a.Resolution, a.Timezone, len(a.Time))
	}
	for i, at := range a.Time {
		if want := time.Date(2021, 4, 7, i, 0, 0, 0, time.UTC).Unix(); at != want {
			t.Fatalf("time %d = %d, want %d", i, at, want)
		}
	}
	a.want(t, map[string]string{
		"2021-04-07T00:00:00Z": "nasa -1.34 0.03 0.014 10.476 334.3 38.82 93.51 1",
		"2021-04-08T06:00:00Z": "nasa 0.46 0 0 5.904 240.5 60.45 68.27 2",
		"2021-04-09T15:00:00Z": "nasa 16.34 null null 23.22 198.6 82.24 60.83 2", // the recording lacks the hour before
		"2021-04-09T16:00:00Z": "nasa 14.85 0.01 0 20.124 195.4 85.99 69.88 2",
		"2021-04-09T17:00:00Z": "nasa 12.96 0.1 0 21.096 202.3 94.04 79.46 61",
		"2021-04-09T18:00:00Z": "nasa 11.42 0.29 0 20.88 204.2 99.91 87.29 61",
		"2021-04-09T19:00:00Z": nothing,
	})
	// The hour before the first of the window is in a month that is not fetched for it alone.
	readTable(t, f.get(beaune+"2021-04-02")).want(t, map[string]string{
		"2021-04-01T00:00:00Z": "nasa 8.38 null null 12.816 192.7 0 91.88 0",
		"2021-04-01T01:00:00Z": "nasa 7.6 0 0 12.744 193.1 0 93.26 0",
	})
	f.wantCalls(1)
}

func TestSnowWithoutNASASnow(t *testing.T) {
	const absent, snow = `"PRECSNOLAND":`, "nasa -1.34 0.03 0.021 10.476 334.3 38.82 93.51 1"
	const rain = "nasa -1.34 0.03 0 10.476 334.3 38.82 93.51 1"
	for _, tc := range []struct {
		name  string
		edits []string // pairs of old and new
		want  string
	}{
		{"no such parameter", []string{absent, `"OTHER":`}, snow},
		{"fill value", []string{`"2021040623":0.02`, `"2021040623":-999.0`}, snow},
		{"just cold enough", []string{absent, `"OTHER":`, `"2021040623":-0.74`, `"2021040623":0.5`}, snow},
		{"just too warm", []string{absent, `"OTHER":`, `"2021040623":-0.74`, `"2021040623":0.51`}, rain},
		{"more snow than precipitation", []string{`"2021040623":0.02`, `"2021040623":0.04`}, snow},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t)
			f.reply(http.StatusOK, strings.NewReplacer(tc.edits...).Replace(recording("nasa_hourly_202104")))
			readTable(t, f.get(frost)).want(t, map[string]string{"2021-04-07T00:00:00Z": tc.want})
		})
	}
	t.Run("warm sea", func(t *testing.T) {
		f := newFixture(t)
		f.reply(http.StatusOK, recording("nasa_hourly_sea"))
		a := readTable(t, f.get("lat=-20&lon=-179.9&date=2021-04-02"))
		a.want(t, map[string]string{"2021-04-01T18:00:00Z": "nasa 27.65 0.1 0 20.772 84.4 62.26 83.05 61"})
	})
}

func TestForecastHours(t *testing.T) {
	f := newFixture(t)
	a := readTable(t, f.get(today))
	if a.Resolution != "hourly" || len(a.Time) != 72 {
		t.Errorf("%d %s times", len(a.Time), a.Resolution)
	}
	a.want(t, map[string]string{
		"2026-12-22T00:00:00Z": nothing,
		"2026-12-23T12:00:00Z": nothing,
		"2026-12-23T13:00:00Z": "met 6.4 null null 11.88 258.8 75.8 76.7 2",
		"2026-12-23T14:00:00Z": "met 6.5 0 0 12.24 259.7 91.4 73.8 3",
		"2026-12-23T17:00:00Z": "met 5.6 0 0 9.72 201.1 100 83.1 3",
		"2026-12-23T18:00:00Z": "met 5.3 0.2 0 10.44 207.7 100 89.5 61",
		"2026-12-23T19:00:00Z": "met 5.3 0.2 0 11.16 212.4 100 92.7 61",
		"2026-12-23T20:00:00Z": nothing,
	})
}

func TestForecastInSixHourSteps(t *testing.T) {
	f := newFixture(t)
	f.advance(time.Date(2026, 12, 26, 3, 10, 0, 0, time.UTC).Sub(clock))
	f.reply(http.StatusOK, recording("met_six_hourly"))
	readTable(t, f.get(beaune+"2026-12-26")).want(t, map[string]string{
		"2026-12-26T03:00:00Z": "met 7.5 null null 4.68 4.4 99.2 98 45",
		"2026-12-26T06:00:00Z": "met 7 0 0 4.32 341.8 100 98.1 3",
		"2026-12-26T09:00:00Z": "met 7.2 0 0 1.474 286.208 100 96.65 3",
		"2026-12-26T12:00:00Z": "met 7.4 0 0 3.6 204.3 100 95.2 3",
		"2026-12-26T13:00:00Z": "met 7.267 0.017 0 4.653 208.888 97 95.167 3",
		"2026-12-27T00:00:00Z": "met 5.2 0 0 13.32 232.3 100 93.1 3",
		"2026-12-27T06:00:00Z": "met 3.5 0.217 0 20.16 313.1 75 89.4 61",
		"2026-12-27T07:00:00Z": nothing,
	})
}

func TestForecastEndInSleet(t *testing.T) {
	f := newFixture(t)
	f.advance(time.Date(2027, 1, 1, 6, 5, 0, 0, time.UTC).Sub(clock))
	f.reply(http.StatusOK, recording("met_end"))
	readTable(t, f.get(beaune+"2027-01-01")).want(t, map[string]string{
		"2027-01-01T12:00:00Z": "met 1.1 0.283 0.099 11.88 165.8 100 96.8 71",
		"2027-01-01T18:00:00Z": "met 0.9 1.4 0.49 24.12 308.9 100 89.5 71",
		"2027-01-02T00:00:00Z": "met 0.8 0.033 0 21.96 302.3 89.1 89.1 3",
		"2027-01-02T01:00:00Z": nothing,
	})
}

func TestForecastSymbols(t *testing.T) {
	for symbol, want := range map[string]string{
		"lightrainandthunder":             "met 5.3 0.2 0 10.44 207.7 100 89.5 95",
		"lightssnowshowersandthunder_day": "met 5.3 0.2 0.14 10.44 207.7 100 89.5 95",
		"heavysnow":                       "met 5.3 0.2 0.14 10.44 207.7 100 89.5 71",
		"rain":                            "met 5.3 0.2 0 10.44 207.7 100 89.5 61",
	} {
		f := newFixture(t)
		f.reply(http.StatusOK, strings.ReplaceAll(recording("met_hourly"), `"lightrain"`, `"`+symbol+`"`))
		readTable(t, f.get(today)).want(t, map[string]string{"2026-12-23T18:00:00Z": want})
	}
}

func TestGap(t *testing.T) {
	f := newFixture(t)
	readTable(t, f.get(beaune+"2026-12-22")).want(t, map[string]string{
		"2026-12-21T21:00:00Z": "nasa 3.21 0 0 11.52 177.7 null 97.45 null",
		"2026-12-21T23:00:00Z": "nasa 3.52 0 0 16.992 167.5 null 97.29 null",
		"2026-12-22T00:00:00Z": nothing,
		"2026-12-23T12:00:00Z": nothing,
		"2026-12-23T13:00:00Z": "met 6.4 null null 11.88 258.8 75.8 76.7 2",
	})

	// A day later NASA is asked for the 22nd too, but has only fill values.
	f = newFixture(t)
	f.advance(12 * time.Hour)
	a := readTable(t, f.get(beaune+"2026-12-22"))
	if got := f.calls(); !slices.Equal(got, []string{"nasa hourly 47,5 20261201-20261222"}) {
		t.Errorf("calls = %q", got)
	}
	a.want(t, map[string]string{
		"2026-12-21T23:00:00Z": "nasa 3.52 0 0 16.992 167.5 null 97.29 null",
		"2026-12-22T00:00:00Z": nothing,
		"2026-12-23T23:00:00Z": nothing,
	})
}

func TestDaily(t *testing.T) {
	f := newFixture(t)
	for date, want := range map[string]string{
		"1981-01-06": "nasa 0.74 5.97 3.318 24.66 294.1 null 94.1 71",
		"1981-01-07": "nasa -2.09 0.33 0.231 15.552 345.4 null 93.28 null",
		"1985-06-30": "nasa 19.98 0.35 0 8.136 171.8 69.4 77.15 2",
		"1985-07-01": "nasa 20.35 11.99 0 11.376 293.7 63.4 83.01 61",
	} {
		a := readTable(t, f.get(beaune+date))
		if a.Resolution != "daily" || len(a.Time) != 1 {
			t.Errorf("%s: %d %s times", date, len(a.Time), a.Resolution)
		}
		a.want(t, map[string]string{date + "T00:00:00Z": want})
	}
	f.wantCalls(2) // one a year
}

func TestTimezone(t *testing.T) {
	f := newFixture(t)
	f.respond(steady)
	for place, want := range map[string]string{
		"lat=-34.5&lon=139": "Australia/Adelaide",
		"lat=0&lon=-30":     "Etc/GMT+2",
		"lat=10&lon=-150":   "Etc/GMT+10",
		"lat=-30&lon=90":    "Etc/GMT-6",
		"lat=0&lon=-7":      "Etc/GMT",
	} {
		if got := readTable(t, f.get(place+"&date=2021-04-08")).Timezone; got != want {
			t.Errorf("%s is in %s, want %s", place, got, want)
		}
	}
}

func TestCache(t *testing.T) {
	const threeHours = 3 * time.Hour
	for _, tc := range []struct {
		name, query, nearby string
		ttl                 time.Duration
		fresh               string
	}{
		{"forecast", today, "lat=47.004&lon=4.796&date=2026-12-24", threeHours, "10800"},
		{"past month", frost, "lat=46.8&lon=5.3&date=2021-04-20", 24 * time.Hour, "86400"},
		{"this month", beaune + "2026-12-21", "lat=46.8&lon=5.3&date=2026-12-03", threeHours, "10800"},
		{"both", beaune + "2026-12-22", beaune + "2026-12-22", threeHours, "10800"},
		{"past year", beaune + "1985-07-01", beaune + "1985-12-31", 24 * time.Hour, "86400"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t)
			wantOK(t, f.get(tc.query), tc.fresh)
			calls := len(f.upstream())
			f.advance(tc.ttl - time.Second)
			wantOK(t, f.get(tc.nearby), "1")
			f.wantCalls(calls)
			f.advance(time.Second)
			wantOK(t, f.get(tc.query), tc.fresh)
			f.wantCalls(2 * calls)
		})
	}
}

func TestMonthThatJustEnded(t *testing.T) {
	for now, maxAge := range map[time.Time]string{
		time.Date(2021, 5, 7, 23, 0, 0, 0, time.UTC): "10800",
		time.Date(2021, 5, 8, 0, 0, 0, 0, time.UTC):  "86400",
	} {
		f := newFixture(t)
		f.advance(now.Sub(clock))
		wantOK(t, f.get(frost), maxAge)
	}
}

func TestForecastIsKeptUntilItExpires(t *testing.T) {
	f := newFixture(t)
	f.respond(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Expires", clock.Add(5*time.Hour).Format(http.TimeFormat))
		io.WriteString(w, recording("met_hourly"))
	})
	wantOK(t, f.get(today), "18000")
	f.advance(5*time.Hour - time.Second)
	wantOK(t, f.get(today), "1")
	f.wantCalls(1)
}

func TestForecastNotModified(t *testing.T) {
	f := newFixture(t)
	first := f.get(today)
	f.advance(3 * time.Hour)
	f.reply(http.StatusNotModified, "")
	again := f.get(today)
	wantOK(t, again, "10800")
	if again.Body.String() != first.Body.String() {
		t.Error("the answer changed")
	}
	f.advance(3 * time.Hour)
	wantOK(t, f.get(today), "10800")
	f.wantCalls(3)
	for i, want := range []string{"", modified, modified} {
		if got := f.upstream()[i].Header.Get("If-Modified-Since"); got != want {
			t.Errorf("If-Modified-Since of call %d = %q, want %q", i, got, want)
		}
	}
}

func TestLeastRecentlyUsedSeriesMakesRoom(t *testing.T) {
	f := newFixture(t)
	body := `{"properties":{"timeseries":[{"time":"2026-12-23T13:00:00Z","data":{"instant":{"details":{"air_temperature":1}}}}]}}`
	f.reply(http.StatusOK, body)
	query := func(i int) string { return fmt.Sprintf("lat=%.1f&lon=%d&date=2026-12-23", float64(i%500)/10, i/500) }
	for i := range maxEntries {
		wantOK(t, f.get(query(i)), "10800")
	}
	f.get(query(0))
	f.wantCalls(maxEntries)
	f.get(query(maxEntries))
	f.wantCalls(maxEntries + 1)
	f.get(query(0))
	f.get(query(2))
	f.wantCalls(maxEntries + 1)
	f.get(query(1))
	f.wantCalls(maxEntries + 2)
}

func TestConcurrentRequestsShareOneCall(t *testing.T) {
	f := newFixture(t)
	release := make(chan struct{})
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		<-release
		recorded(w, r)
	})
	const visitors = 20
	answers := make(chan *httptest.ResponseRecorder, visitors)
	for i := range visitors {
		// Different days of one month need the same series.
		go func() { answers <- f.get(fmt.Sprintf("%s2021-04-%02d", beaune, i+2)) }()
	}
	time.Sleep(100 * time.Millisecond) // lets a second upstream call show up
	close(release)
	for range visitors {
		wantOK(t, <-answers, "86400")
	}
	f.wantCalls(1)
}

func TestVisitorLeavingDoesNotFailOthers(t *testing.T) {
	f := newFixture(t)
	started, release := make(chan struct{}), make(chan struct{})
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-release
		recorded(w, r)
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
	wantOK(t, <-answer, "86400")
	f.wantCalls(1)
}

func TestUpstreamFailures(t *testing.T) {
	const marker = "upstream-marker"
	forecast, past := recording("met_hourly"), recording("nasa_hourly_202104")
	malformed := func(body, old, new string) string {
		if !strings.Contains(body, old) {
			t.Fatalf("%q is not in the sample body", old)
		}
		return strings.Replace(body, old, new, 1)
	}
	for _, tc := range []struct {
		name, query string
		status      int
		body        string
	}{
		{"server error", frost, 500, marker},
		{"not modified, unasked", today, 304, ""},
		{"date refused", frost, 422, `{"messages":["` + marker + `"]}`},
		{"not JSON", frost, 200, "<html>" + marker},
		{"too large", frost, 200, past + strings.Repeat(" ", maxBody)},
		{"NASA truncated", frost, 200, past[:len(past)-10]},
		{"NASA without parameters", frost, 200, `{"messages":["` + marker + `"]}`},
		{"NASA without wind", frost, 200, malformed(past, `"WS10M"`, `"WS50M"`)},
		{"NASA null parameter", frost, 200, `{"properties":{"parameter":{"T2M":null}}}`},
		{"NASA other labels", frost, 200, strings.ReplaceAll(past, `"20210`, `"2021-0`)},
		{"NASA text value", frost, 200, malformed(past, `-1.34`, `"`+marker+`"`)},
		{"MET truncated", today, 200, forecast[:len(forecast)-10]},
		{"MET without entries", today, 200, `{"properties":{"timeseries":[]}}`},
		{"MET without temperature", today, 200, malformed(forecast, `"air_temperature":5.6`, `"air_temperature":null`)},
		{"MET text value", today, 200, malformed(forecast, `:5.6`, `:"`+marker+`"`)},
		{"MET hours out of order", today, 200, malformed(forecast, `"2026-12-23T14:00:00Z"`, `"2026-12-23T12:00:00Z"`)},
		{"MET half hour", today, 200, malformed(forecast, `"2026-12-23T14:00:00Z"`, `"2026-12-23T14:30:00Z"`)},
		{"MET long step", today, 200, malformed(forecast, `"2026-12-23T19:00:00Z"`, `"2026-12-24T01:00:00Z"`)},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t)
			f.respond(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(tc.status)
				io.WriteString(w, tc.body)
			})
			wantError(t, f.get(tc.query), http.StatusBadGateway, "weather_unavailable")
			f.wantCalls(1)
			if logs := f.logged(); logs == "" || strings.Contains(logs, marker) || strings.Contains(logs, "lat") {
				t.Fatalf("log = %q", logs)
			}
			f.respond(recorded) // a failure is not cached
			if w := f.get(tc.query); w.Code != http.StatusOK {
				t.Fatalf("%d %s", w.Code, w.Body)
			}
		})
	}
}

// MET Norway's terms require clients to follow redirects.
func TestRedirectIsFollowed(t *testing.T) {
	f := newFixture(t)
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/moved" {
			w.Header().Set("Location", "https://api.met.no/moved")
			w.WriteHeader(http.StatusFound)
			return
		}
		io.WriteString(w, recording("met_hourly"))
	})
	wantOK(t, f.get(today), "10800")
	f.wantCalls(2)
	if got := f.upstream()[1].Header.Get("User-Agent"); got != userAgent {
		t.Errorf("User-Agent after the redirect = %q", got)
	}
}

func TestDeprecatedVersionStillWorks(t *testing.T) {
	f := newFixture(t)
	f.reply(http.StatusNonAuthoritativeInfo, recording("met_hourly"))
	wantOK(t, f.get(today), "10800")
	if logs := f.logged(); !strings.Contains(logs, "deprecated") {
		t.Fatalf("log = %q", logs)
	}
}

func TestTimeout(t *testing.T) {
	f := newFixture(t)
	// cmd/server drops an answer after 30 s.
	if got := placePatience + f.proxy.Client.Timeout; got > 28*time.Second {
		t.Fatalf("an answer may take %s", got)
	}
	f.proxy.Client.Timeout = 50 * time.Millisecond
	f.respond(func(_ http.ResponseWriter, r *http.Request) { <-r.Context().Done() })
	wantError(t, f.get(frost), http.StatusBadGateway, "weather_unavailable")
	if logs := f.logged(); logs == "" || strings.Contains(logs, "latitude") {
		t.Fatalf("log = %q", logs)
	}
}

func TestStaleAfterFailedRefresh(t *testing.T) {
	f := newFixture(t)
	first := f.get(today).Body.String()
	f.advance(3 * time.Hour)
	f.reply(http.StatusInternalServerError, "")
	for range 2 {
		w := f.get(today)
		wantOK(t, w, "60")
		if w.Body.String() != first {
			t.Fatal("the answer changed")
		}
	}
	f.wantCalls(2) // the failing service is left alone for a minute
	f.advance(time.Minute)
	f.respond(recorded)
	wantOK(t, f.get(today), "10800")
	f.wantCalls(3)
}

func TestRefusalPausesOneUpstream(t *testing.T) {
	for _, status := range []int{http.StatusTooManyRequests, http.StatusForbidden} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			f := newFixture(t)
			wantOK(t, f.get(today), "10800")
			f.advance(3 * time.Hour)
			f.reply(status, "")
			wantOK(t, f.get(today), "60")
			f.wantCalls(2)
			f.respond(recorded)
			const elsewhere = "lat=45&lon=0&date=2026-12-23"
			wantError(t, f.get(elsewhere), http.StatusServiceUnavailable, "weather_busy")
			f.wantCalls(2)
			wantOK(t, f.get(frost), "86400") // the other upstream goes on
			f.advance(time.Minute - time.Second)
			wantError(t, f.get(elsewhere), http.StatusServiceUnavailable, "weather_busy")
			f.wantCalls(3)
			f.advance(time.Second)
			wantOK(t, f.get(elsewhere), "10800")
			f.wantCalls(4)
			if logs := f.logged(); !strings.Contains(logs, fmt.Sprintf("met answered %d", status)) {
				t.Fatalf("log = %q", logs)
			}
		})
	}
}

func TestPace(t *testing.T) {
	f := newFixture(t)
	f.proxy.upstreams[nasa].limiter = rate.NewLimiter(rate.Every(time.Hour), 2)
	wantOK(t, f.get(frost), "86400")
	f.respond(steady)
	wantOK(t, f.get(beaune+"2020-04-08"), "86400")
	wantError(t, f.get(beaune+"2019-04-08"), http.StatusServiceUnavailable, "weather_busy")
	wantOK(t, f.get(frost), "86400")
	wantOK(t, f.get(today), "10800")
	f.wantCalls(3)
	f.advance(24 * time.Hour)
	wantOK(t, f.get(frost), "60") // expired, still better than nothing
	f.wantCalls(3)
}

func TestCallsInFlight(t *testing.T) {
	f := newFixture(t)
	var mu sync.Mutex
	var flying, most int
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		flying++
		most = max(most, flying)
		mu.Unlock()
		time.Sleep(20 * time.Millisecond)
		mu.Lock()
		flying--
		mu.Unlock()
		steady(w, r)
	})
	if w := f.wind("west=0&south=0&step=10&cols=6&rows=4&date=2021-04-08"); w.Code != http.StatusOK {
		t.Fatalf("%d %s", w.Code, w.Body)
	}
	f.wantCalls(24)
	if most > 8 {
		t.Fatalf("%d calls in flight", most)
	}
}
