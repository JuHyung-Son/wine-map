package weather

import (
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"
)

const (
	windQuery = "west=2.5&south=45&step=2.5&cols=2&rows=2&date=2021-04-08"
	windBody  = `[{"hourly":{"time":[1617840000,1617843600],"wind_speed_10m":[1,null],"wind_direction_10m":[10,20]}},` +
		`{"location_id":1,"hourly":{"time":[1617840000,1617843600],"wind_speed_10m":[2.5,3],"wind_direction_10m":[30,40]}},` +
		`{"location_id":2,"hourly":{"time":[1617840000,1617843600],"wind_speed_10m":[4,5],"wind_direction_10m":[null,60]}},` +
		`{"location_id":3,"hourly":{"time":[1617840000,1617843600],"wind_speed_10m":[6,7],"wind_direction_10m":[70,360]}}]`
	windAnswer = `{"source":"archive","time":[1617840000,1617843600],"speed":[[1,null],[2.5,3],[4,5],[6,7]],"direction":[[10,20],[30,40],[null,60],[70,360]]}`
)

func (f *fixture) wind(query string) *httptest.ResponseRecorder {
	return f.serve(httptest.NewRequest(http.MethodGet, "/api/wind?"+query, nil))
}

// blowEverywhere answers any lattice with one hour of wind per location.
func blowEverywhere(w http.ResponseWriter, r *http.Request) {
	n := len(strings.Split(r.URL.Query().Get("latitude"), ","))
	location := `{"hourly":{"time":[0],"wind_speed_10m":[1],"wind_direction_10m":[2]}}`
	io.WriteString(w, "["+strings.Repeat(location+",", n-1)+location+"]")
}

func wantWind(t *testing.T, w *httptest.ResponseRecorder, cacheControl string) {
	t.Helper()
	if w.Code != http.StatusOK || w.Body.String() != windAnswer {
		t.Fatalf("got %d %s\nwant 200 %s", w.Code, w.Body, windAnswer)
	}
	if got := w.Header().Get("Cache-Control"); got != cacheControl {
		t.Fatalf("Cache-Control = %q, want %q", got, cacheControl)
	}
}

func TestWindInvalidRequests(t *testing.T) {
	f := newFixture(t, evaluation)
	for _, change := range []string{
		"west=", "west=x", "west=NaN", "west=3", "west=2.501", "west=-182.5", "west=182.5",
		"south=", "south=44", "south=-87.5", "south=85", "south=Inf",
		"step=", "step=0", "step=-2.5", "step=2", "step=0.1", "step=20",
		"cols=", "cols=1", "cols=7", "cols=2.0", "rows=", "rows=1", "rows=7", "cols=5&rows=5",
		"date=", "date=2021-4-8", "date=1939-12-31", "date=2026-06-17",
	} {
		query, _ := url.ParseQuery(windQuery)
		changes, _ := url.ParseQuery(change)
		for name, value := range changes {
			query[name] = value
		}
		if w := f.wind(query.Encode()); w.Code != http.StatusBadRequest {
			t.Errorf("%s: %d %s", change, w.Code, w.Body)
		} else {
			wantError(t, w, http.StatusBadRequest, "invalid_request")
		}
	}
	f.wantCalls(0)
}

func TestWindUpstreamRequest(t *testing.T) {
	const archive, forecast = "archive-api.open-meteo.com/v1/archive", "api.open-meteo.com/v1/forecast"
	for _, tc := range []struct {
		name, query, endpoint, lats, lons, date string
	}{
		{"past day", windQuery, archive, "45,45,47.5,47.5", "2.5,5,2.5,5", "2021-04-08"},
		{"first day", "west=0&south=0&step=10&cols=2&rows=2&date=1940-01-01", archive, "0,0,10,10", "0,10,0,10", "1940-01-01"},
		{"across the antimeridian", "west=175&south=-20&step=5&cols=3&rows=2&date=2021-04-08", archive, "-20,-20,-20,-15,-15,-15", "175,-180,-175,175,-180,-175", "2021-04-08"},
		{"from the antimeridian", "west=180&south=-0.25&step=0.25&cols=2&rows=2&date=2021-04-08", archive, "-0.25,-0.25,0,0", "-180,-179.75,-180,-179.75", "2021-04-08"},
		{"to the northern limit", "west=-0.5&south=84.5&step=0.5&cols=2&rows=2&date=2021-04-08", archive, "84.5,84.5,85,85", "-0.5,0,-0.5,0", "2021-04-08"},
		{"newest archive day", "west=0&south=-85&step=1&cols=2&rows=2&date=2026-06-08", archive, "-85,-85,-84,-84", "0,1,0,1", "2026-06-08"},
		{"oldest forecast day", "west=0&south=0&step=1&cols=2&rows=2&date=2026-06-09", forecast, "0,0,1,1", "0,1,0,1", "2026-06-09"},
		{"tomorrow", "west=0&south=0&step=1&cols=2&rows=2&date=2026-06-16", forecast, "0,0,1,1", "0,1,0,1", "2026-06-16"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t, evaluation)
			f.respond(blowEverywhere)
			if w := f.wind(tc.query); w.Code != http.StatusOK {
				t.Fatalf("%d %s", w.Code, w.Body)
			}
			f.wantCalls(1)
			r := f.upstream()[0]
			if got := r.Host + r.URL.Path; got != tc.endpoint {
				t.Errorf("endpoint = %s, want %s", got, tc.endpoint)
			}
			want := url.Values{
				"latitude": {tc.lats}, "longitude": {tc.lons}, "start_date": {tc.date}, "end_date": {tc.date},
				"timezone": {"GMT"}, "timeformat": {"unixtime"}, "hourly": {"wind_speed_10m,wind_direction_10m"},
			}
			if got := r.URL.Query(); got.Encode() != want.Encode() {
				t.Errorf("query\n got %v\nwant %v", got, want)
			}
		})
	}
}

func TestWindSharesCacheAndConfiguration(t *testing.T) {
	f := newFixture(t, withKey)
	f.reply(http.StatusOK, windBody)
	wantWind(t, f.wind(windQuery), "public, max-age=86400")
	wantWind(t, f.wind("west=2.50&south=45.0&step=2.500&cols=2&rows=2&date=2021-04-08"), "public, max-age=86400")
	f.wantCalls(1)
	if r := f.upstream()[0]; r.Host != "customer-archive-api.open-meteo.com" || r.URL.Query().Get("apikey") != testKey {
		t.Errorf("went to %s with key %q", r.Host, r.URL.Query().Get("apikey"))
	}
	f.advance(24 * time.Hour)
	f.reply(http.StatusInternalServerError, "")
	wantWind(t, f.wind(windQuery), "public, max-age=60")

	off := newFixture(t, func(string) string { return "" })
	wantError(t, off.wind(windQuery), http.StatusServiceUnavailable, "weather_disabled")
	off.wantCalls(0)
}

func TestWindUpstreamFailures(t *testing.T) {
	first, rest, _ := strings.Cut(strings.TrimPrefix(windBody, "["), ",{\"location_id\"")
	for name, body := range map[string]string{
		"one location, not a list": first,
		"empty list":               "[]",
		"a location too few":       `[{"location_id"` + rest,
		"a location too many":      "[" + first + "," + strings.TrimPrefix(windBody, "["),
		"short series":             strings.Replace(windBody, "[2.5,3]", "[2.5]", 1),
		"missing series":           strings.Replace(windBody, `,"wind_direction_10m":[70,360]`, "", 1),
		"other hours":              strings.Replace(windBody, `1,"hourly":{"time":[1617840000,`, `1,"hourly":{"time":[1617840001,`, 1),
		"fewer hours":              strings.Replace(windBody, `"time":[1617840000,1617843600],"wind_speed_10m":[6,7],"wind_direction_10m":[70,360]`, `"time":[1617840000],"wind_speed_10m":[6],"wind_direction_10m":[70]`, 1),
		"null hour":                strings.Replace(windBody, "1617843600", "null", 1),
	} {
		t.Run(name, func(t *testing.T) {
			if body == windBody {
				t.Fatal("the sample body did not change")
			}
			f := newFixture(t, evaluation)
			f.reply(http.StatusOK, body)
			wantError(t, f.wind(windQuery), http.StatusBadGateway, "weather_unavailable")
			f.wantCalls(1)
		})
	}
}

// Both endpoints spend from one budget, a lattice as much as it has points.
func TestSharedLimits(t *testing.T) {
	f := newFixture(t, evaluation)
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Query().Get("latitude"), ",") {
			blowEverywhere(w, r)
			return
		}
		io.WriteString(w, okBody)
	})
	views := 0
	view := func(size string) *httptest.ResponseRecorder { // never the same one twice
		views++
		date := time.Date(1990, 1, 1, 0, 0, 0, 0, time.UTC).AddDate(0, 0, views).Format(time.DateOnly)
		return f.wind("west=0&south=0&step=1&" + size + "&date=" + date)
	}
	const points24, points4 = "cols=6&rows=4", "cols=2&rows=2"
	want := func(w *httptest.ResponseRecorder, status int) {
		t.Helper()
		if w.Code != status {
			t.Fatalf("after %d views: %d %s, want %d", views, w.Code, w.Body, status)
		}
	}

	busy := func(w *httptest.ResponseRecorder) {
		t.Helper()
		wantError(t, w, http.StatusServiceUnavailable, "weather_busy")
	}
	// Wind may spend 192 a minute, 3,200 an hour and 6,400 a day.
	fill := func(minutes int) {
		t.Helper()
		for range minutes {
			f.advance(time.Minute)
			for range 8 {
				want(view(points24), http.StatusOK)
			}
		}
	}

	fill(1) // 192
	busy(view(points4))
	want(f.get(frost), http.StatusOK) // the rest is for single places
	want(f.get(today), http.StatusOK) // 194: a refused view spent nothing

	fill(15) // 3074 this hour: 126 left
	f.advance(time.Minute)
	for range 5 {
		want(view(points24), http.StatusOK)
	}
	busy(view(points24)) // 3194

	f.advance(time.Hour)
	fill(16) // 6266 today: 134 left
	f.advance(time.Hour)
	for range 5 {
		want(view(points24), http.StatusOK)
	}
	busy(view(points24)) // 6386
	f.advance(20 * time.Hour)
	busy(view(points24))
	want(f.get("lat=1&lon=1&date=2021-04-08"), http.StatusOK)
	f.advance(4 * time.Hour)
	want(view(points24), http.StatusOK)
	if got := len(f.upstream()); got != views-4+3 { // four refused views, three single places
		t.Fatalf("upstream calls = %d for %d views", got, views)
	}
}
