package cyclone

import (
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

const fixtureHeader = `SID,SEASON,BASIN,NAME,ISO_TIME,LAT,LON,WMO_WIND,TRACK_TYPE,USA_WIND
 ,Year, , , ,degrees_north,degrees_east,kts, ,kts
`

const fixtureRows = `ATL,2026,NA,ALPHA,2026-08-01 00:00:00,10.0,-40.0, ,main,30
ATL,2026,NA,ALPHA,2026-08-01 03:00:00,10.5,-40.5,90,main,90
ATL,2026,NA,ALPHA,2026-08-01 06:00:00,11.0,-41.1,35,main,
ATL,2026,NA,ALPHA,2026-08-01 06:00:00,11.9,-41.9,40,spur-merge,40
ATL,2026,NA,ALPHA,2026-08-01 12:00:00,19.9,-49.9,60,PROVISIONAL,60
ATL,2026,NA,ALPHA,2026-08-01 12:00:00,12.0,-42.0,50,main,50
ATL,2026,NA,ALPHA,2026-08-01 12:00:00,19.9,-49.9,60,US-PROVISIONAL,60
ATL,2026,EP,ALPHA,2026-08-01 18:00:00,13.0,-43.0,55,main,55
DATELINE,2026,WP,BRAVO,2026-07-01 00:00:00,-0.1,179.9, ,US-PROVISIONAL,34
DATELINE,2026,WP,BRAVO,2026-07-01 06:00:00,0.0,180.0, ,US-PROVISIONAL,30
DATELINE,2026,WP,BRAVO,2026-07-01 12:00:00,0.1,190.2, ,US-PROVISIONAL,30
WEAK,2026,WP,UNNAMED,2026-07-02 00:00:00,1.0,1.0,33,main,33
WEAK,2026,WP,UNNAMED,2026-07-02 03:00:00,1.0,1.0,40,main,40
WEAK,2026,WP,UNNAMED,2026-07-02 06:00:00,1.0,1.0,33,main,33
SHORT,2026,WP,UNNAMED,2026-07-02 00:00:00,1.0,1.0,50,main,50
SHORT,2026,WP,UNNAMED,2026-07-02 03:00:00,1.0,1.0,50,main,50
SPUR,2026,WP,UNNAMED,2026-07-02 00:00:00,1.0,1.0,50,spur-other,50
SPUR,2026,WP,UNNAMED,2026-07-02 06:00:00,1.0,1.0,50,spur-other,50
SOUTH,2027,SI,CHARLIE,2026-12-01 00:00:00,-10.0,80.0, ,PROVISIONAL,40
SOUTH,2027,SI,CHARLIE,2026-12-01 06:00:00,-11.0,79.0, ,PROVISIONAL,45
`

func kt(v int) *int { return &v }

func day(month time.Month, d, hour int) int64 {
	return time.Date(2026, month, d, hour, 0, 0, 0, time.UTC).Unix()
}

func TestParseFilters(t *testing.T) {
	got, err := parse(strings.NewReader(fixtureHeader + fixtureRows))
	if err != nil {
		t.Fatal(err)
	}
	want := map[int][]Storm{
		2026: {{
			ID: "DATELINE", Name: "BRAVO", Basin: "WP", Provisional: true,
			Time: []int64{day(7, 1, 0), day(7, 1, 6), day(7, 1, 12)},
			Lat:  []float64{-0.1, 0, 0.1}, Lon: []float64{179.9, -180, -169.8}, Wind: []*int{kt(34), kt(30), kt(30)},
		}, {
			ID: "ATL", Name: "ALPHA", Basin: "NA",
			Time: []int64{day(8, 1, 0), day(8, 1, 6), day(8, 1, 12), day(8, 1, 18)},
			Lat:  []float64{10, 11, 12, 13}, Lon: []float64{-40, -41.1, -42, -43}, Wind: []*int{kt(30), nil, kt(50), kt(55)},
		}},
		2027: {{
			ID: "SOUTH", Name: "CHARLIE", Basin: "SI", Provisional: true,
			Time: []int64{day(12, 1, 0), day(12, 1, 6)},
			Lat:  []float64{-10, -11}, Lon: []float64{80, 79}, Wind: []*int{kt(40), kt(45)},
		}},
	}
	if !reflect.DeepEqual(got, want) {
		g, _ := json.Marshal(got)
		w, _ := json.Marshal(want)
		t.Fatalf("\n got %s\nwant %s", g, w)
	}
}

func TestParseUsesEitherAgencyForTheThreshold(t *testing.T) {
	got, err := parse(strings.NewReader(fixtureHeader +
		"A,2026,SI,X,2026-02-01 00:00:00,-10.0,80.0,34,main, \nA,2026,SI,X,2026-02-01 06:00:00,-10.0,80.0,30,main, \n"))
	if err != nil {
		t.Fatal(err)
	}
	if s := got[2026]; len(s) != 1 || s[0].Wind[0] != nil || s[0].Wind[1] != nil {
		t.Fatalf("got %+v, want one storm with unknown winds", s)
	}
}

func TestParseRejects(t *testing.T) {
	for name, file := range map[string]string{
		"empty":        "",
		"web page":     "<html>",
		"no column":    strings.Replace(fixtureHeader+fixtureRows, "USA_WIND", "OTHER", 1),
		"no storms":    fixtureHeader,
		"short row":    fixtureHeader + fixtureRows + "ATL,2026",
		"bad time":     fixtureHeader + strings.Replace(fixtureRows, "2026-08-01 00", "yesterday", 1),
		"bad latitude": fixtureHeader + strings.Replace(fixtureRows, "10.0", "NaN", 1),
		"bad wind":     fixtureHeader + strings.Replace(fixtureRows, "main,30", "main,strong", 1),
	} {
		if got, err := parse(strings.NewReader(file)); err == nil {
			t.Errorf("%s: parsed as %v", name, got)
		}
	}
}

func TestBundle(t *testing.T) {
	d, err := loadBundle()
	if err != nil {
		t.Fatal(err)
	}
	if _, err := time.Parse(time.DateOnly, d.updated); err != nil {
		t.Error(err)
	}
	for season := firstSeason; season <= 2026; season++ {
		storms := d.seasons[season]
		if len(storms) < 60 || len(storms) > 130 {
			t.Errorf("season %d has %d storms", season, len(storms))
		}
		for i, s := range storms {
			if i > 0 && byStart(storms[i-1], s) >= 0 {
				t.Errorf("%s is out of order", s.ID)
			}
			if len(s.Time) < 2 || len(s.Lat) != len(s.Time) || len(s.Lon) != len(s.Time) || len(s.Wind) != len(s.Time) {
				t.Errorf("%s: series do not line up", s.ID)
			}
			for j := range s.Time {
				if s.Time[j]%step != 0 || j > 0 && s.Time[j] <= s.Time[j-1] || s.Lat[j] < -90 || s.Lat[j] > 90 || s.Lon[j] < -180 || s.Lon[j] >= 180 {
					t.Errorf("%s: bad point %d", s.ID, j)
				}
			}
		}
	}
	for _, tc := range []struct {
		name   string
		season int
		basins string
		peak   int
	}{{"GABRIELLE", 2023, "SP SI", 0}, {"KATRINA", 2005, "NA", 150}, {"HAGIBIS", 2019, "WP", 0}} {
		found := 0
		for _, s := range d.seasons[tc.season] {
			if s.Name != tc.name {
				continue
			}
			found++
			peak := 0
			for _, w := range s.Wind {
				if w != nil {
					peak = max(peak, *w)
				}
			}
			if !strings.Contains(tc.basins, s.Basin) || s.Provisional || tc.peak != 0 && peak != tc.peak {
				t.Errorf("%s: basin %s, provisional %v, peak %d", s.Name, s.Basin, s.Provisional, peak)
			}
		}
		if found != 1 {
			t.Errorf("%d storms named %s in %d", found, tc.name, tc.season)
		}
	}
}

// fixture is a service whose downloads reach a local fake NOAA.
type fixture struct {
	t   *testing.T
	s   *Service
	mux *http.ServeMux

	mu     sync.Mutex
	now    time.Time
	answer http.HandlerFunc
	seen   []*http.Request
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func newFixture(t *testing.T) *fixture {
	t.Helper()
	f := &fixture{t: t, s: New(), mux: http.NewServeMux(), now: time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)}
	f.respond(sendFile)
	noaa := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.mu.Lock()
		f.seen = append(f.seen, r)
		answer := f.answer
		f.mu.Unlock()
		answer(w, r)
	}))
	t.Cleanup(noaa.Close)
	f.s.Client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != recentURL {
			t.Errorf("download from %s", r.URL)
		}
		local := r.Clone(r.Context())
		local.URL.Scheme, local.URL.Host = "http", strings.TrimPrefix(noaa.URL, "http://")
		return http.DefaultTransport.RoundTrip(local)
	})
	f.s.Now = func() time.Time {
		f.mu.Lock()
		defer f.mu.Unlock()
		return f.now
	}
	f.s.Logf = t.Logf
	f.s.Routes(f.mux)
	return f
}

// sendFile answers like NOAA, with a file whose date the bundle cannot have.
func sendFile(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("ETag", `"v1"`)
	w.Header().Set("Last-Modified", "Tue, 22 Dec 2099 10:00:00 GMT")
	if r.Header.Get("If-None-Match") == `"v1"` {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	io.WriteString(w, fixtureHeader+fixtureRows)
}

func (f *fixture) respond(h http.HandlerFunc) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.answer = h
}

func (f *fixture) advance(d time.Duration) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.now = f.now.Add(d)
}

func (f *fixture) get(season string) *httptest.ResponseRecorder {
	w := httptest.NewRecorder()
	f.mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/cyclones?season="+season, nil))
	return w
}

// want checks which data answers for season and for how long, and how many
// downloads were started so far.
func (f *fixture) want(season, updated, maxAge string, downloads int) {
	f.t.Helper()
	w := f.get(season)
	var got struct{ Updated string }
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil || w.Code != http.StatusOK {
		f.t.Fatalf("%d %s", w.Code, w.Body)
	}
	if cache := w.Header().Get("Cache-Control"); got.Updated != updated || cache != "public, max-age="+maxAge {
		f.t.Fatalf("got data of %s, %s; want %s, %s", got.Updated, cache, updated, maxAge)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.seen) != downloads {
		f.t.Fatalf("%d downloads, want %d", len(f.seen), downloads)
	}
}

const newDate = "2099-12-22"

func TestResponse(t *testing.T) {
	f := newFixture(t)
	want := fmt.Sprintf(`{"season":2027,"updated":"%s","through":%d,"storms":[{"id":"SOUTH","name":"CHARLIE","basin":"SI","provisional":true,"time":[%d,%d],"lat":[-10,-11],"lon":[80,79],"wind":[40,45]}]}`, newDate, day(12, 1, 6), day(12, 1, 0), day(12, 1, 6))
	w := f.get("2027")
	if w.Body.String() != want || w.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("got %s\nwant %s", w.Body, want)
	}
	if w := f.get("2025"); !strings.Contains(w.Body.String(), `"storms":[]`) {
		t.Fatalf("season without storms: %s", w.Body)
	}

	r := httptest.NewRequest(http.MethodGet, "/api/cyclones?season=2027", nil)
	r.Header.Set("Accept-Encoding", "gzip, br")
	w = httptest.NewRecorder()
	f.mux.ServeHTTP(w, r)
	zr, err := gzip.NewReader(w.Body)
	if err != nil || w.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("not gzipped: %v, %v", err, w.Header())
	}
	if body, err := io.ReadAll(zr); err != nil || string(body) != want {
		t.Fatalf("unzipped %s, %v", body, err)
	}
}

func TestSeasonBounds(t *testing.T) {
	f := newFixture(t)
	for _, season := range []string{"", "x", "1979", "2028", "2023.5", "-1"} {
		if w := f.get(season); w.Code != http.StatusBadRequest || strings.TrimSpace(w.Body.String()) != `{"error":"invalid_request"}` || w.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("season %q: %d %s", season, w.Code, w.Body)
		}
	}
	for _, season := range []string{"1980", "2024"} { // from the bundle
		f.want(season, f.s.history.updated, "86400", 0)
	}
	f.want("2025", newDate, "3600", 1)
	f.want("2027", newDate, "3600", 1)
}

func TestRefresh(t *testing.T) {
	f := newFixture(t)
	f.want("2026", newDate, "3600", 1)
	f.advance(12*time.Hour - time.Second)
	f.want("2026", newDate, "3600", 1)
	f.advance(time.Second)
	f.want("2026", newDate, "3600", 2) // not modified
	if got := f.seen[1].Header.Get("If-None-Match"); got != `"v1"` {
		t.Fatalf("If-None-Match = %q", got)
	}
	f.want("2026", newDate, "3600", 2)
	f.advance(12 * time.Hour)
	f.respond(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusServiceUnavailable) })
	f.want("2026", newDate, "60", 3) // the last good download
}

func TestFailedDownload(t *testing.T) {
	bigEnough := strings.Repeat("x", 1<<20)
	for name, answer := range map[string]http.HandlerFunc{
		"error":   func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusInternalServerError) },
		"no file": func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusNotModified) },
		"undated": func(w http.ResponseWriter, _ *http.Request) { io.WriteString(w, fixtureHeader+fixtureRows) },
		"cut off": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Length", "100000")
			sendFile(w, r)
		},
		"too large": func(w http.ResponseWriter, r *http.Request) {
			sendFile(w, r)
			for range maxDownload>>20 + 1 {
				fmt.Fprintf(w, "ATL,2026,NA,%s,2026-08-01 03:00:00,1.0,1.0, ,main, \n", bigEnough)
			}
		},
	} {
		t.Run(name, func(t *testing.T) {
			f := newFixture(t)
			f.respond(answer)
			bundle := f.s.history.updated
			f.want("2026", bundle, "60", 1)
			f.advance(10*time.Minute - time.Second)
			f.want("2026", bundle, "60", 1)
			f.advance(time.Second)
			f.respond(sendFile)
			f.want("2026", newDate, "3600", 2)
		})
	}
}

func TestSlowDownload(t *testing.T) {
	f := newFixture(t)
	if f.s.wait != 6*time.Second || f.s.Client.Timeout != 90*time.Second {
		t.Fatalf("wait %s, timeout %s", f.s.wait, f.s.Client.Timeout)
	}
	f.s.wait = 20 * time.Millisecond
	release := make(chan struct{})
	f.respond(func(w http.ResponseWriter, r *http.Request) {
		<-release
		sendFile(w, r)
	})
	bundle := f.s.history.updated
	var visitors sync.WaitGroup
	for range 10 {
		visitors.Go(func() { f.get("2026") })
	}
	visitors.Wait()
	f.want("2026", bundle, "60", 1) // nobody started a second one
	f.s.wait = 5 * time.Second
	time.AfterFunc(20*time.Millisecond, func() { close(release) })
	f.want("2026", newDate, "3600", 1) // the first one carried on
}

// A storm keeps the season it started in, so the next one has to list it too
// while it lives on.
func TestStormsAcrossSeasons(t *testing.T) {
	d, err := loadBundle()
	if err != nil {
		t.Fatal(err)
	}
	has := func(season int, name string) bool {
		return slices.ContainsFunc(d.during(season), func(s Storm) bool { return s.Name == name })
	}
	for _, tc := range []struct {
		name   string
		season int
		want   bool
	}{
		{"ZETA", 2005, true}, {"ZETA", 2006, true}, {"ZETA", 2007, false}, // until 7 January 2006
		{"RAQUEL", 2015, true}, {"RAQUEL", 2016, true}, // past 1 July 2015
		{"KATRINA", 2005, true}, {"KATRINA", 2006, false},
	} {
		if got := has(tc.season, tc.name); got != tc.want {
			t.Errorf("season %d has %s = %v", tc.season, tc.name, got)
		}
	}
	newest := time.Unix(d.through, 0).UTC().Format(time.DateOnly)
	if d.through%step != 0 || newest > d.updated {
		t.Errorf("newest point %s, file %s", newest, d.updated)
	}
}
