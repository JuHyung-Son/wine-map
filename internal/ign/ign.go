// Package ign is a caching relay for the IGN Géoplateforme tiles the web
// app draws: BD ORTHO and Plan IGN raster tiles (WMTS), Plan IGN vector
// tiles (TMS, also the building heights) and the Plan IGN style files.
//
// Géoplateforme answers a tile with a transient 400/404/5xx now and then,
// and the WMTS takes 1-3 s per tile. The relay keeps every fetched tile on
// disk, retries transient failures upstream, sends one upstream request
// for concurrent requests of the same tile, and serves a stale copy when
// IGN fails. Only the listed layers, zooms and the app's map extent are
// relayed, so it cannot be used as a general IGN mirror.
//
// Upstream terms (checked 2026-10-17): the data are under Licence Ouverte
// 2.0 (attribution kept in the app); WMTS and TMS are exempt from the
// Géoplateforme per-IP rate limit; the CGU ask users not to impair the
// service, hence the concurrency cap and the long-lived cache.
package ign

import (
	"bytes"
	"compress/gzip"
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

// Upstream is the Géoplateforme base URL.
const Upstream = "https://data.geopf.fr"

// Browser and relay share the same navigation bounds; they are not AOC limits.
//
//go:embed france_bounds.json
var boundsJSON []byte

var coverage = func() (b struct {
	Detail, Horizon, Champagne [4]float64
	HorizonMaxZoom             int
	NewRegions                 map[string][4]float64
}) {
	if err := json.Unmarshal(boundsJSON, &b); err != nil {
		panic(err) // embedded, versioned source, not a user-supplied file
	}
	return b
}()

// wmtsLayers are the raster layers relayed, with their image format.
var wmtsLayers = map[string]string{
	"ORTHOIMAGERY.ORTHOPHOTOS":          "image/jpeg",
	"GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2": "image/png",
}

// styleFile matches the Plan IGN style and sprite files.
var styleFile = regexp.MustCompile(`^(standard\.json|sprite/PlanIgn(@2x)?\.(json|png))$`)

const (
	maxZoom     = 19
	maxBody     = 8 << 20
	upstreamCap = 32 // concurrent upstream requests
)

// transient are upstream statuses worth another try.
var transient = map[int]bool{400: true, 404: true, 408: true, 429: true, 500: true, 502: true, 503: true, 504: true}

// Proxy relays and caches IGN tiles. The zero value is not usable; use New.
type Proxy struct {
	Upstream string          // base URL, default Upstream
	Dir      string          // cache directory; empty: no disk cache
	Client   *http.Client    // upstream client
	Delays   []time.Duration // waits before each retry
	TTL      time.Duration   // age after which a cached tile is refetched
	Logf     func(format string, args ...any)

	linzKey string // LINZ_BASEMAPS_KEY; empty: world imagery for New Zealand

	sem chan struct{}

	mu      sync.Mutex
	calls   map[string]*call
	missing map[string]time.Time // recent final 404s
}

type call struct {
	done    chan struct{}
	res     result
	waiters int // callers still connected, guarded by Proxy.mu
	cancel  context.CancelFunc
}

type result struct {
	status int
	body   []byte
	err    error
}

// New returns a relay caching into dir.
func New(dir string) *Proxy {
	// The default of 2 idle connections per host re-handshakes on every tile burst.
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.MaxIdleConnsPerHost = upstreamCap
	transport.MaxConnsPerHost = upstreamCap
	return &Proxy{
		Upstream: Upstream,
		Dir:      dir,
		Client:   &http.Client{Timeout: 20 * time.Second, Transport: transport},
		Delays:   []time.Duration{300 * time.Millisecond, time.Second, 3 * time.Second},
		TTL:      90 * 24 * time.Hour,
		Logf:     log.Printf,
		linzKey:  os.Getenv("LINZ_BASEMAPS_KEY"),
		sem:      make(chan struct{}, upstreamCap),
		calls:    map[string]*call{},
		missing:  map[string]time.Time{},
	}
}

// resource is one validated request.
type resource struct {
	world    *worldTile
	referer  string // Preserve the web origin for the OSM relay, never manufacture one.
	host     string // fixed provider origin; empty uses the IGN origin
	key      string // cache path, relative, built from validated parts only
	upstream string // path and query on the upstream host
	secret   string // query appended to the request only; never cached or logged
	ctype    string
	mixed    bool                // image/png tiles that upstream sends as JPEG where they are fully opaque
	maxAge   int                 // browser cache seconds
	compress bool                // gzip for clients that accept it
	convert  func([]byte) []byte // applied before caching; nil result: nothing to draw (404)
}

// Routes registers the relay under /ign/ on mux.
func (p *Proxy) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /ign/maps/{provider}/{z}/{x}/{y}", p.externalTile)
	mux.HandleFunc("GET /ign/wmts/{layer}/{z}/{x}/{y}", p.serve(p.wmts))
	mux.HandleFunc("GET /ign/tms/PLAN.IGN/{z}/{x}/{y}", p.serve(p.tms))
	mux.HandleFunc("GET /ign/styles/PLAN.IGN/{file...}", p.serve(p.style))
}

func (p *Proxy) wmts(r *http.Request) (resource, bool) {
	layer := r.PathValue("layer")
	format, ok := wmtsLayers[layer]
	if !ok {
		return resource{}, false
	}
	z, x, y, ok := tileXYZ(r, strings.TrimPrefix(format, "image/"))
	if !ok {
		return resource{}, false
	}
	ext := map[string]string{"image/jpeg": "jpg", "image/png": "png"}[format]
	return resource{
		key: fmt.Sprintf("wmts/%s/%d/%d/%d.%s", layer, z, x, y, ext),
		upstream: fmt.Sprintf("/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=%s&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX=%d&TILEROW=%d&TILECOL=%d&FORMAT=%s",
			layer, z, y, x, format),
		ctype:  format,
		maxAge: 7 * 86400,
	}, true
}

func (p *Proxy) tms(r *http.Request) (resource, bool) {
	z, x, y, ok := tileXYZ(r, "pbf")
	if !ok || z > 18 {
		return resource{}, false
	}
	return resource{
		key:      fmt.Sprintf("tms/PLAN.IGN/%d/%d/%d.pbf", z, x, y),
		upstream: fmt.Sprintf("/tms/1.0.0/PLAN.IGN/%d/%d/%d.pbf", z, x, y),
		ctype:    "application/x-protobuf",
		maxAge:   7 * 86400,
		compress: true,
	}, true
}

func (p *Proxy) style(r *http.Request) (resource, bool) {
	f := r.PathValue("file")
	if !styleFile.MatchString(f) {
		return resource{}, false
	}
	ct := "application/json"
	if strings.HasSuffix(f, ".png") {
		ct = "image/png"
	}
	return resource{
		key:      "styles/PLAN.IGN/" + f,
		upstream: "/annexes/ressources/vectorTiles/styles/PLAN.IGN/" + f,
		ctype:    ct,
		maxAge:   3600,
		compress: ct == "application/json",
	}, true
}

// tileXYZ parses {z}/{x}/{y}[.ext] and checks the zoom and the extent.
func tileXYZ(r *http.Request, ext string) (z, x, y int, ok bool) {
	ys := r.PathValue("y")
	if i := strings.IndexByte(ys, '.'); i >= 0 {
		if ys[i+1:] != ext && !(ext == "jpeg" && ys[i+1:] == "jpg") {
			return 0, 0, 0, false
		}
		ys = ys[:i]
	}
	var err error
	if z, err = strconv.Atoi(r.PathValue("z")); err != nil || z < 0 || z > maxZoom {
		return 0, 0, 0, false
	}
	n := 1 << z
	if x, err = strconv.Atoi(r.PathValue("x")); err != nil || x < 0 || x >= n {
		return 0, 0, 0, false
	}
	if y, err = strconv.Atoi(ys); err != nil || y < 0 || y >= n {
		return 0, 0, 0, false
	}
	return z, x, y, inBounds(z, x, y)
}

// inBounds reports whether the tile touches an allowed detail box, or the
// wider 3D horizon at low zoom. It never enables the gaps between new regions.
func inBounds(z, x, y int) bool {
	n := float64(int(1) << z)
	lon := func(x int) float64 { return float64(x)/n*360 - 180 }
	lat := func(y int) float64 { return math.Atan(math.Sinh(math.Pi*(1-2*float64(y)/n))) * 180 / math.Pi }
	w, e := lon(x), lon(x+1)
	nl, sl := lat(y), lat(y+1)
	touches := func(b [4]float64) bool { return e >= b[0] && w <= b[2] && nl >= b[1] && sl <= b[3] }
	if z <= coverage.HorizonMaxZoom && touches(coverage.Horizon) {
		return true
	}
	// Champagne is a separate extent: do not open the Paris high-zoom relay.
	if z > coverage.HorizonMaxZoom && (touches(coverage.Detail) || touches(coverage.Champagne)) {
		return true
	}
	for _, b := range coverage.NewRegions {
		if touches(b) {
			return true
		}
	}
	return false
}

func (p *Proxy) serve(parse func(*http.Request) (resource, bool)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		res, ok := parse(r)
		if !ok {
			http.NotFound(w, r)
			return
		}
		body, status, src := p.get(r.Context(), res)
		w.Header().Set("X-Cache", src)
		if status != http.StatusOK {
			// short browser cache so a failed tile is asked again soon
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, http.StatusText(status), status)
			return
		}
		h := w.Header()
		h.Set("Content-Type", res.ctype)
		if res.convert != nil && http.DetectContentType(body) == "image/png" {
			h.Set("Content-Type", "image/png")
		}
		if res.mixed && http.DetectContentType(body) == "image/jpeg" {
			h.Set("Content-Type", "image/jpeg")
		}
		h.Set("Cache-Control", "public, max-age="+strconv.Itoa(res.maxAge))
		h.Set("Vary", "Accept-Encoding")
		if res.compress && strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			var buf bytes.Buffer
			zw, _ := gzip.NewWriterLevel(&buf, gzip.BestSpeed)
			zw.Write(body)
			zw.Close()
			body = buf.Bytes()
			h.Set("Content-Encoding", "gzip")
		}
		h.Set("Content-Length", strconv.Itoa(len(body)))
		w.Write(body)
	}
}

// get returns the resource from the disk cache or upstream. src is
// "hit", "miss", "stale" (cached copy served after an upstream failure)
// "overzoom" (cropped World Imagery ancestor) or "error".
func (p *Proxy) get(ctx context.Context, res resource) (body []byte, status int, src string) {
	body, status, src = p.raw(ctx, res)
	if res.world != nil && status == http.StatusOK && worldPlaceholder(body) {
		return p.overzoomWorld(ctx, res)
	}
	return body, status, src
}

func (p *Proxy) raw(ctx context.Context, res resource) (body []byte, status int, src string) {
	cached, fresh := p.read(res.key)
	if fresh {
		return cached, http.StatusOK, "hit"
	}
	if cached == nil && p.recentlyMissing(res.key) {
		return nil, http.StatusNotFound, "error"
	}
	r := p.fetch(ctx, res)
	if r.status == http.StatusOK && res.convert != nil {
		if r.body = res.convert(r.body); r.body == nil {
			r.status, cached = http.StatusNotFound, nil
		}
	}
	switch {
	case r.status == http.StatusOK:
		p.write(res.key, r.body)
		return r.body, http.StatusOK, "miss"
	case cached != nil:
		return cached, http.StatusOK, "stale"
	case r.status == http.StatusNotFound:
		p.markMissing(res.key)
	}
	if r.err != nil {
		if !errors.Is(r.err, context.Canceled) { // the browser dropped the tile
			p.Logf("ign: %s: %v", res.upstream, r.err)
		}
		return nil, http.StatusBadGateway, "error"
	}
	if r.status == 0 {
		return nil, http.StatusBadGateway, "error"
	}
	return nil, r.status, "error"
}

// fetch makes one upstream request (with retries) per key at a time;
// concurrent callers share its result. Once every caller has gone, a call
// still queued or waiting to retry is dropped; a request already sent is
// left to finish so that its tile is cached.
func (p *Proxy) fetch(ctx context.Context, res resource) result {
	for {
		p.mu.Lock()
		c, ok := p.calls[res.key]
		if !ok {
			break
		}
		c.waiters++
		p.mu.Unlock()
		select {
		case <-c.done:
			if errors.Is(c.res.err, context.Canceled) && ctx.Err() == nil {
				continue // joined a call its earlier callers had abandoned
			}
			return c.res
		case <-ctx.Done():
			p.leave(c)
			return result{err: ctx.Err()}
		}
	}
	// detached from the first caller: the others still wait for it
	queued, cancel := context.WithCancel(context.WithoutCancel(ctx))
	defer cancel()
	c := &call{done: make(chan struct{}), waiters: 1, cancel: cancel}
	p.calls[res.key] = c
	p.mu.Unlock()
	stop := context.AfterFunc(ctx, func() { p.leave(c) })
	defer stop()

	c.res = p.fetchRetry(queued, res)
	p.mu.Lock()
	delete(p.calls, res.key)
	p.mu.Unlock()
	close(c.done)
	return c.res
}

// leave records that a caller of c disconnected.
func (p *Proxy) leave(c *call) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if c.waiters--; c.waiters == 0 {
		c.cancel()
	}
}

func (p *Proxy) fetchRetry(ctx context.Context, res resource) result {
	var r result
	for attempt := 0; attempt <= len(p.Delays); attempt++ {
		if attempt > 0 {
			select {
			case <-time.After(p.Delays[attempt-1]):
			case <-ctx.Done():
				return result{err: ctx.Err()}
			}
		}
		r = p.fetchOnce(ctx, res)
		if r.status == http.StatusOK {
			return r
		}
		if r.err == nil && !transient[r.status] {
			return r
		}
		// a 404 may be a real hole in the coverage: one retry only
		if r.status == http.StatusNotFound && attempt >= 1 {
			return r
		}
	}
	return r
}

// fetchOnce waits for an upstream slot, giving up when ctx is cancelled.
func (p *Proxy) fetchOnce(ctx context.Context, res resource) result {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return result{err: ctx.Err()}
	}
	defer func() { <-p.sem }()
	host := p.Upstream
	if res.host != "" {
		host = res.host
	}
	req, err := http.NewRequestWithContext(context.WithoutCancel(ctx), http.MethodGet, host+res.upstream+res.secret, nil)
	if err != nil {
		return result{err: withoutURL(err)}
	}
	req.Header.Set("User-Agent", "WineGIS/1.0 (+https://winegis.com/contact)")
	if res.referer != "" {
		req.Header.Set("Referer", res.referer)
	}
	resp, err := p.Client.Do(req)
	if err != nil {
		return result{err: withoutURL(err)}
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return result{err: err}
	}
	if len(body) > maxBody {
		return result{err: errors.New("upstream body too large")}
	}
	got := resp.Header.Get("Content-Type")
	if resp.StatusCode == http.StatusOK && !okType(res.ctype, got) && !(res.mixed && okType("image/jpeg", got)) {
		// IGN reports some errors as 200 with an XML/JSON body
		return result{status: http.StatusBadGateway, err: fmt.Errorf("unexpected content type %q", got)}
	}
	return result{status: resp.StatusCode, body: body}
}

// withoutURL drops the request URL, which may carry an API key, from client errors.
func withoutURL(err error) error {
	var e *url.Error
	if errors.As(err, &e) {
		return e.Err
	}
	return err
}

func okType(want, got string) bool {
	got = strings.TrimSpace(strings.SplitN(got, ";", 2)[0])
	switch want {
	case "application/x-protobuf":
		return got == "application/x-protobuf" || got == "application/vnd.mapbox-vector-tile" || got == "application/octet-stream"
	case "application/json":
		return got == "application/json" || got == "text/plain"
	}
	return got == want
}

// read returns the cached body and whether it is younger than TTL.
func (p *Proxy) read(key string) ([]byte, bool) {
	if p.Dir == "" {
		return nil, false
	}
	path := filepath.Join(p.Dir, filepath.FromSlash(key))
	st, err := os.Stat(path)
	if err != nil {
		return nil, false
	}
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, false
	}
	return b, time.Since(st.ModTime()) < p.TTL
}

// write stores body atomically (temp file + rename).
func (p *Proxy) write(key string, body []byte) {
	if p.Dir == "" {
		return
	}
	// Preserve existing tiles and reserve 10 GiB for releases, data and the OS.
	var fs syscall.Statfs_t
	if err := syscall.Statfs(p.Dir, &fs); err == nil && uint64(fs.Bavail)*uint64(fs.Bsize) < 10<<30 {
		p.Logf("map cache: skipping write with less than 10 GiB free")
		return
	}
	path := filepath.Join(p.Dir, filepath.FromSlash(key))
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		p.Logf("ign cache: %v", err)
		return
	}
	f, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
	if err != nil {
		p.Logf("ign cache: %v", err)
		return
	}
	_, werr := f.Write(body)
	cerr := f.Close()
	if werr != nil || cerr != nil {
		os.Remove(f.Name())
		p.Logf("ign cache: write %s failed", key)
		return
	}
	if err := os.Rename(f.Name(), path); err != nil {
		os.Remove(f.Name())
		p.Logf("ign cache: %v", err)
	}
}

const missingFor = 10 * time.Minute

func (p *Proxy) recentlyMissing(key string) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	t, ok := p.missing[key]
	if ok && time.Since(t) > missingFor {
		delete(p.missing, key)
		return false
	}
	return ok
}

func (p *Proxy) markMissing(key string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if len(p.missing) > 50000 {
		p.missing = map[string]time.Time{}
	}
	p.missing[key] = time.Now()
}
