package weather

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"slices"
	"strings"
	"testing"
	"time"

	"golang.org/x/time/rate"
)

const windQuery = "west=2.5&south=45&step=2.5&cols=2&rows=2&date=2021-04-08"

func (f *fixture) wind(query string) *httptest.ResponseRecorder {
	return f.serve(httptest.NewRequest(http.MethodGet, "/api/wind?"+query, nil))
}

type windTable struct {
	Time             []int64
	Speed, Direction [][]json.RawMessage
}

func readWind(t *testing.T, w *httptest.ResponseRecorder) windTable {
	t.Helper()
	var res windTable
	if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), &res) != nil || len(res.Speed) != len(res.Direction) {
		t.Fatalf("got %d %s", w.Code, w.Body)
	}
	for i := range res.Speed {
		if len(res.Speed[i]) != len(res.Time) || len(res.Direction[i]) != len(res.Time) {
			t.Fatalf("point %d has %d speeds and %d directions for %d times", i, len(res.Speed[i]), len(res.Direction[i]), len(res.Time))
		}
	}
	return res
}

func (a windTable) at(point, i int) string {
	return string(a.Speed[point][i]) + " " + string(a.Direction[point][i])
}

func TestWindInvalidRequests(t *testing.T) {
	f := newFixture(t)
	for _, change := range []string{
		"west=", "west=x", "west=NaN", "west=3", "west=2.501", "west=-182.5", "west=182.5",
		"south=", "south=44", "south=-87.5", "south=85", "south=Inf",
		"step=", "step=0", "step=-2.5", "step=2", "step=0.1", "step=20",
		"cols=", "cols=1", "cols=7", "cols=2.0", "rows=", "rows=1", "rows=7", "cols=5&rows=5",
		"date=", "date=2021-4-8", "date=1980-12-31", "date=2027-01-03",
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

func TestWindUpstreamRequests(t *testing.T) {
	nasaCalls := func(endpoint, dates string, places ...string) []string {
		var calls []string
		for _, place := range places {
			calls = append(calls, "nasa "+endpoint+" "+place+" "+dates)
		}
		slices.Sort(calls)
		return calls
	}
	const april = "20210401-20210430"
	for _, tc := range []struct {
		name, query string
		want        []string
	}{
		{"past day", windQuery, nasaCalls("hourly", april, "45,2.5", "45,5", "47.5,2.5", "47.5,5")},
		{"month's last day", strings.Replace(windQuery, "-08", "-30", 1), nasaCalls("hourly", april, "45,2.5", "45,5", "47.5,2.5", "47.5,5")},
		{"across the antimeridian", "west=175&south=-20&step=5&cols=3&rows=2&date=2021-04-08",
			nasaCalls("hourly", april, "-20,175", "-20,-180", "-20,-175", "-15,175", "-15,-180", "-15,-175")},
		{"points in one cell", "west=180&south=0&step=0.25&cols=2&rows=2&date=2021-04-08", nasaCalls("hourly", april, "0,-180", "0.5,-180")},
		{"last daily day", "west=0&south=0&step=10&cols=2&rows=2&date=2000-12-31", nasaCalls("daily", "20000101-20001231", "0,0", "0,10", "10,0", "10,10")},
		{"first hourly day", "west=0&south=0&step=10&cols=2&rows=2&date=2001-01-01", nasaCalls("hourly", "20010101-20010131", "0,0", "0,10", "10,0", "10,10")},
		{"two days ago", "west=0&south=-80&step=10&cols=2&rows=2&date=2026-12-21", nasaCalls("hourly", "20261201-20261221", "-80,0", "-80,10", "-70,0", "-70,10")},
		{"yesterday", "west=0&south=0&step=1&cols=2&rows=2&date=2026-12-22", nil},
		{"today", "west=179.75&south=84.75&step=0.25&cols=2&rows=2&date=2026-12-23", []string{"met 84.75,-180", "met 84.75,179.75", "met 85,-180", "met 85,179.75"}},
		{"last day", "west=0&south=0&step=1&cols=2&rows=2&date=2027-01-02", []string{"met 0,0", "met 0,1", "met 1,0", "met 1,1"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newFixture(t)
			f.respond(steady)
			if w := f.wind(tc.query); w.Code != http.StatusOK {
				t.Fatalf("%d %s", w.Code, w.Body)
			}
			if got := f.calls(); !slices.Equal(got, tc.want) {
				t.Errorf("calls\n got %q\nwant %q", got, tc.want)
			}
		})
	}
}

func TestPastWind(t *testing.T) {
	f := newFixture(t)
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("latitude") == "47.5" && r.URL.Query().Get("longitude") == "2.5" {
			recorded(w, r)
			return
		}
		steady(w, r)
	})
	w := f.wind(windQuery)
	wantOK(t, w, "86400")
	a := readWind(t, w)
	if len(a.Time) != 24 || a.Time[0] != time.Date(2021, 4, 8, 0, 0, 0, 0, time.UTC).Unix() || a.Time[23]-a.Time[0] != 23*3600 {
		t.Errorf("times = %v", a.Time)
	}
	if len(a.Speed) != 4 {
		t.Fatalf("%d points", len(a.Speed))
	}
	for _, tc := range []struct {
		point, hour int
		want        string
	}{{0, 0, "3.6 1"}, {1, 23, "3.6 1"}, {2, 0, "9.612 264.8"}, {2, 6, "5.904 240.5"}, {2, 8, "null null"}, {3, 6, "3.6 1"}} {
		if got := a.at(tc.point, tc.hour); got != tc.want {
			t.Errorf("point %d at %d h: %s, want %s", tc.point, tc.hour, got, tc.want)
		}
	}
	f.wantCalls(4)
	// The month is there for the other days and for single places.
	wantOK(t, f.wind(strings.Replace(windQuery, "-08", "-09", 1)), "86400")
	wantOK(t, f.get("lat=47.5&lon=2.5&date=2021-04-08"), "86400")
	f.wantCalls(4)
}

func TestForecastWind(t *testing.T) {
	f := newFixture(t)
	w := f.wind("west=0&south=0&step=1&cols=2&rows=2&date=2026-12-23")
	wantOK(t, w, "10800")
	a := readWind(t, w)
	for hour, want := range map[int]string{0: "null null", 12: "null null", 13: "11.88 258.8", 19: "11.16 212.4", 20: "null null"} {
		if got := a.at(3, hour); got != want {
			t.Errorf("%d h: %s, want %s", hour, got, want)
		}
	}
}

func TestDailyWind(t *testing.T) {
	f := newFixture(t)
	a := readWind(t, f.wind(strings.Replace(windQuery, "2021-04-08", "1985-07-01", 1)))
	if len(a.Time) != 1 || a.Time[0] != time.Date(1985, 7, 1, 0, 0, 0, 0, time.UTC).Unix() || a.at(0, 0) != "11.376 293.7" {
		t.Errorf("got %v", a)
	}
}

func TestWindInTheGap(t *testing.T) {
	f := newFixture(t)
	w := f.wind(strings.Replace(windQuery, "2021-04-08", "2026-12-22", 1))
	wantOK(t, w, "3600")
	a := readWind(t, w)
	if len(a.Time) != 24 || len(a.Speed) != 4 {
		t.Fatalf("%d points with %d times", len(a.Speed), len(a.Time))
	}
	for point := range a.Speed {
		for i := range a.Time {
			if got := a.at(point, i); got != "null null" {
				t.Fatalf("point %d at %d h: %s", point, i, got)
			}
		}
	}
	f.wantCalls(0)
}

func TestWindFailsWithOnePoint(t *testing.T) {
	f := newFixture(t)
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("latitude") == "47.5" {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		steady(w, r)
	})
	wantError(t, f.wind(windQuery), http.StatusBadGateway, "weather_unavailable")
}

// A lattice that is refused leaves its first points in the cache for the retry.
func TestWindPace(t *testing.T) {
	f := newFixture(t)
	f.respond(steady)
	turns := func(n int) { f.proxy.upstreams[nasa].limiter = rate.NewLimiter(rate.Every(time.Hour), n) }
	turns(3)
	wantError(t, f.wind(windQuery), http.StatusServiceUnavailable, "weather_busy")
	for deadline := time.Now().Add(5 * time.Second); len(f.upstream()) < 3 && time.Now().Before(deadline); {
		time.Sleep(time.Millisecond)
	}
	f.wantCalls(3)
	turns(3)
	if w := f.wind(windQuery); w.Code != http.StatusOK {
		t.Fatalf("%d %s", w.Code, w.Body)
	}
	f.wantCalls(4)
}
