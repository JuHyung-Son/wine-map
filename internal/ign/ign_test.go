package ign

import (
	"compress/gzip"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// Vosne-Romanée at z13 (the layer-card thumbnail) and z15.
const (
	orthoPath = "/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/4208/2874.jpg"
	tmsPath   = "/ign/tms/PLAN.IGN/15/16838/11497.pbf"
)

type fakeIGN struct {
	calls   atomic.Int32
	fail    int32 // first n requests answer failStatus
	status  int
	delay   time.Duration
	ctype   string
	lastURL atomic.Value
}

func (f *fakeIGN) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	n := f.calls.Add(1)
	f.lastURL.Store(r.URL.String())
	if f.delay > 0 {
		time.Sleep(f.delay)
	}
	if n <= f.fail {
		w.WriteHeader(f.status)
		return
	}
	ct := f.ctype
	if ct == "" {
		ct = "image/jpeg"
	}
	w.Header().Set("Content-Type", ct)
	io.WriteString(w, "tile-bytes")
}

func newTest(t *testing.T, f *fakeIGN) (*Proxy, *httptest.Server) {
	t.Helper()
	up := httptest.NewServer(f)
	t.Cleanup(up.Close)
	p := New(t.TempDir())
	p.Upstream = up.URL
	p.Delays = []time.Duration{time.Millisecond, time.Millisecond, time.Millisecond}
	p.Logf = t.Logf
	mux := http.NewServeMux()
	p.Routes(mux)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return p, srv
}

func get(t *testing.T, url string) (*http.Response, string) {
	t.Helper()
	req, _ := http.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("Accept-Encoding", "identity")
	resp, err := http.DefaultTransport.RoundTrip(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp, string(b)
}

func TestCacheHit(t *testing.T) {
	f := &fakeIGN{}
	_, srv := newTest(t, f)
	r1, b1 := get(t, srv.URL+orthoPath)
	r2, b2 := get(t, srv.URL+orthoPath)
	if r1.StatusCode != 200 || b1 != "tile-bytes" || r1.Header.Get("X-Cache") != "miss" {
		t.Fatalf("first: %d %q %s", r1.StatusCode, b1, r1.Header.Get("X-Cache"))
	}
	if r2.StatusCode != 200 || b2 != "tile-bytes" || r2.Header.Get("X-Cache") != "hit" {
		t.Fatalf("second: %d %q %s", r2.StatusCode, b2, r2.Header.Get("X-Cache"))
	}
	if n := f.calls.Load(); n != 1 {
		t.Fatalf("upstream calls = %d, want 1", n)
	}
	if r1.Header.Get("Content-Type") != "image/jpeg" || r1.Header.Get("Cache-Control") == "" {
		t.Fatalf("headers: %v", r1.Header)
	}
	// the request IGN received: row = y, col = x
	want := "/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=13&TILEROW=2874&TILECOL=4208&FORMAT=image/jpeg"
	if got := f.lastURL.Load().(string); got != want {
		t.Fatalf("upstream URL\n got %s\nwant %s", got, want)
	}
}

func TestRetryTransient(t *testing.T) {
	f := &fakeIGN{fail: 2, status: 400}
	_, srv := newTest(t, f)
	r, b := get(t, srv.URL+orthoPath)
	if r.StatusCode != 200 || b != "tile-bytes" {
		t.Fatalf("%d %q", r.StatusCode, b)
	}
	if n := f.calls.Load(); n != 3 {
		t.Fatalf("upstream calls = %d, want 3", n)
	}
}

func TestGiveUpAndNoCache(t *testing.T) {
	f := &fakeIGN{fail: 100, status: 503}
	_, srv := newTest(t, f)
	r, _ := get(t, srv.URL+orthoPath)
	if r.StatusCode != 503 || r.Header.Get("Cache-Control") != "no-store" {
		t.Fatalf("%d %s", r.StatusCode, r.Header.Get("Cache-Control"))
	}
	if n := f.calls.Load(); n != 4 {
		t.Fatalf("upstream calls = %d, want 4 (1 + 3 retries)", n)
	}
}

func TestNoRetryOnForbidden(t *testing.T) {
	f := &fakeIGN{fail: 100, status: 403}
	_, srv := newTest(t, f)
	r, _ := get(t, srv.URL+orthoPath)
	if r.StatusCode != 403 || f.calls.Load() != 1 {
		t.Fatalf("%d after %d calls", r.StatusCode, f.calls.Load())
	}
}

func TestNotFoundRemembered(t *testing.T) {
	f := &fakeIGN{fail: 100, status: 404}
	_, srv := newTest(t, f)
	r, _ := get(t, srv.URL+orthoPath)
	if r.StatusCode != 404 || f.calls.Load() != 2 {
		t.Fatalf("%d after %d calls, want 404 after 2", r.StatusCode, f.calls.Load())
	}
	r, _ = get(t, srv.URL+orthoPath)
	if r.StatusCode != 404 || f.calls.Load() != 2 {
		t.Fatalf("second: %d after %d calls, want no new upstream call", r.StatusCode, f.calls.Load())
	}
}

func TestStaleOnError(t *testing.T) {
	f := &fakeIGN{}
	p, srv := newTest(t, f)
	get(t, srv.URL+orthoPath)
	p.TTL = 0 // everything is stale now
	f.fail, f.status = 100, 502
	r, b := get(t, srv.URL+orthoPath)
	if r.StatusCode != 200 || b != "tile-bytes" || r.Header.Get("X-Cache") != "stale" {
		t.Fatalf("%d %q %s", r.StatusCode, b, r.Header.Get("X-Cache"))
	}
}

func TestConcurrentShareOneFetch(t *testing.T) {
	f := &fakeIGN{delay: 150 * time.Millisecond}
	_, srv := newTest(t, f)
	var wg sync.WaitGroup
	codes := make([]int, 20)
	for i := range codes {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			r, _ := get(t, srv.URL+orthoPath)
			codes[i] = r.StatusCode
		}(i)
	}
	wg.Wait()
	for i, c := range codes {
		if c != 200 {
			t.Fatalf("request %d: %d", i, c)
		}
	}
	if n := f.calls.Load(); n != 1 {
		t.Fatalf("upstream calls = %d, want 1", n)
	}
}

func TestWrongContentTypeNotCached(t *testing.T) {
	f := &fakeIGN{ctype: "text/xml"}
	_, srv := newTest(t, f)
	r, _ := get(t, srv.URL+orthoPath)
	if r.StatusCode != http.StatusBadGateway {
		t.Fatalf("%d, want 502", r.StatusCode)
	}
}

func TestVectorGzip(t *testing.T) {
	f := &fakeIGN{ctype: "application/x-protobuf"}
	_, srv := newTest(t, f)
	resp, err := http.Get(srv.URL + tmsPath) // Go adds Accept-Encoding: gzip
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != 200 || string(b) != "tile-bytes" || !resp.Uncompressed {
		t.Fatalf("%d %q uncompressed=%v", resp.StatusCode, b, resp.Uncompressed)
	}
	// raw check
	req, _ := http.NewRequest(http.MethodGet, srv.URL+tmsPath, nil)
	req.Header.Set("Accept-Encoding", "gzip")
	raw, err := http.DefaultTransport.RoundTrip(req)
	if err != nil {
		t.Fatal(err)
	}
	defer raw.Body.Close()
	if raw.Header.Get("Content-Encoding") != "gzip" {
		t.Fatal("no gzip")
	}
	zr, err := gzip.NewReader(raw.Body)
	if err != nil {
		t.Fatal(err)
	}
	if b, _ := io.ReadAll(zr); string(b) != "tile-bytes" {
		t.Fatalf("%q", b)
	}
}

func TestRejected(t *testing.T) {
	f := &fakeIGN{}
	_, srv := newTest(t, f)
	for _, path := range []string{
		"/ign/wmts/CADASTRALPARCELS.PARCELLAIRE_EXPRESS/13/4208/2874", // layer not listed
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/20/1/1",                   // zoom
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/9000/2874",             // x past 2^13
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/-1/2874",
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/4208/2874.png", // wrong format
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/4800/2874",     // east of the extent (Alps)
		"/ign/wmts/ORTHOIMAGERY.ORTHOPHOTOS/13/4150/2800",     // Paris, outside
		"/ign/tms/PLAN.IGN/15/16838/11497.png",
		"/ign/styles/PLAN.IGN/../../../../etc/passwd",
		"/ign/styles/PLAN.IGN/other.json",
		"/ign/wmts?SERVICE=WMTS",
	} {
		r, _ := get(t, srv.URL+path)
		if r.StatusCode != 404 && r.StatusCode != 400 && r.StatusCode != 301 {
			t.Errorf("%s: %d, want rejected", path, r.StatusCode)
		}
	}
	if n := f.calls.Load(); n != 0 {
		t.Fatalf("upstream called %d times for rejected paths", n)
	}
}

func TestStyleFiles(t *testing.T) {
	f := &fakeIGN{ctype: "application/json"}
	_, srv := newTest(t, f)
	r, _ := get(t, srv.URL+"/ign/styles/PLAN.IGN/standard.json")
	if r.StatusCode != 200 || f.lastURL.Load().(string) != "/annexes/ressources/vectorTiles/styles/PLAN.IGN/standard.json" {
		t.Fatalf("%d %v", r.StatusCode, f.lastURL.Load())
	}
	f.ctype = "image/png"
	r, _ = get(t, srv.URL+"/ign/styles/PLAN.IGN/sprite/PlanIgn@2x.png")
	if r.StatusCode != 200 || r.Header.Get("Content-Type") != "image/png" {
		t.Fatalf("%d %s", r.StatusCode, r.Header.Get("Content-Type"))
	}
}

func TestInBounds(t *testing.T) {
	cases := []struct {
		z, x, y int
		want    bool
	}{
		{0, 0, 0, true},
		{13, 4187, 2814, true},  // Avize, Champagne
		{13, 4208, 2874, true},  // Vosne-Romanée
		{13, 4083, 2939, true},  // Bordeaux
		{13, 4150, 2800, false}, // Paris
		{13, 4400, 3100, false}, // Marseille
		{9, 265, 178, true},     // Jura, seen on the 3D horizon from the Côte de Beaune
		{13, 4250, 2860, false}, // same area at high zoom: not relayed
		{9, 270, 190, false},    // Mediterranean coast, outside the horizon box
	}
	for _, c := range cases {
		if got := inBounds(c.z, c.x, c.y); got != c.want {
			t.Errorf("inBounds(%d,%d,%d) = %v", c.z, c.x, c.y, got)
		}
	}
}

func TestFrenchRegionalTileCoverage(t *testing.T) {
	const z, n = 16, 1 << 16
	tile := func(lon, lat float64) (x, y int) {
		return int((lon + 180) / 360 * n), int((1 - math.Asinh(math.Tan(lat*math.Pi/180))/math.Pi) / 2 * n)
	}
	for region, b := range coverage.NewRegions {
		x, y := tile((b[0]+b[2])/2, (b[1]+b[3])/2)
		if !inBounds(z, x, y) {
			t.Errorf("%s: high zoom is not relayed", region)
		}
	}
	for _, place := range []struct {
		name     string
		lon, lat float64
	}{
		{"Paris", 2.35, 48.85}, {"Turin", 7.69, 45.07}, {"open Mediterranean", 7.7, 42.4},
	} {
		x, y := tile(place.lon, place.lat)
		if inBounds(z, x, y) {
			t.Errorf("%s: expanded relay outside accepted regions", place.name)
		}
	}
}
