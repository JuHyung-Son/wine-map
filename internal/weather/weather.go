// Package weather is a small caching proxy for the hourly Open-Meteo weather
// that the sunlight panel shows: one place at GET /api/weather, and the wind on
// a lattice of points at GET /api/wind.
//
// Upstream only learns rounded positions and a date, nothing about the visitor.
// Open-Meteo's free API is for non-commercial or evaluation use, and WineGIS
// sells subscriptions, so the proxy is off until ParseConfig finds a customer
// key or an explicit evaluation setting.
package weather

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	forecastTTL = 15 * time.Minute
	archiveTTL  = 24 * time.Hour
	staleTTL    = time.Minute // wait before retrying a refresh that failed

	maxEntries      = 512
	maxBody         = 256 << 10        // the largest lattice takes about 25 KiB
	upstreamTimeout = 20 * time.Second // the archive takes about 10 s for a day nobody asked for lately

	// The archive trails real time by several days; newer days come from the forecast API.
	archiveDelayDays = 7

	// Open-Meteo counts every location of a request as one call. Its free
	// limits are 600 a minute, 5,000 an hour and 10,000 a day.
	maxPerMinute = 240
	maxPerHour   = 4000
	maxPerDay    = 8000

	hourlyVariables = "temperature_2m,precipitation,snowfall,wind_speed_10m,wind_direction_10m,cloud_cover,relative_humidity_2m,weather_code"
)

var firstDay = time.Date(1940, time.January, 1, 0, 0, 0, 0, time.UTC)

// Config selects the Open-Meteo service. The zero value disables the proxy.
type Config struct {
	forecastURL, archiveURL string
	key                     string // secret
}

// ParseConfig reads WINEMAP_OPEN_METEO_KEY and WINEMAP_WEATHER.
// The returned Config is usable, and disabled, when err is not nil.
func ParseConfig(getenv func(string) string) (Config, error) {
	if key := strings.TrimSpace(getenv("WINEMAP_OPEN_METEO_KEY")); key != "" {
		return Config{
			forecastURL: "https://customer-api.open-meteo.com/v1/forecast",
			archiveURL:  "https://customer-archive-api.open-meteo.com/v1/archive",
			key:         key,
		}, nil
	}
	switch strings.TrimSpace(getenv("WINEMAP_WEATHER")) {
	case "":
		return Config{}, nil
	case "evaluation":
		return Config{
			forecastURL: "https://api.open-meteo.com/v1/forecast",
			archiveURL:  "https://archive-api.open-meteo.com/v1/archive",
		}, nil
	}
	return Config{}, errors.New("WINEMAP_WEATHER must be evaluation or empty")
}

// Proxy answers weather requests. The zero value is not usable; use New.
type Proxy struct {
	Client *http.Client
	Now    func() time.Time
	Logf   func(format string, args ...any)

	cfg Config

	mu     sync.Mutex
	cache  map[request]entry
	calls  map[request]*call
	minute window // locations asked for, of both endpoints
	hour   window
	day    window
}

// request is one validated request and, being comparable, its cache key.
type request interface {
	locations() int
	days() (first, last time.Time) // midnights UTC
	params() url.Values            // all but the days, the time format and the key
	// answer converts an upstream body into the public one.
	answer(raw []byte, source string) (any, bool)
}

// query is the request for the weather of one place. The position is in tenths
// of a degree: it cannot hold the visitor's exact position, nor a negative zero.
type query struct {
	lat, lon int
	date     time.Time // midnight UTC
}

type entry struct {
	body    []byte
	stored  time.Time
	expires time.Time
}

// call is an upstream request that concurrent identical requests wait for.
// res and err are set before done is closed.
type call struct {
	done chan struct{}
	res  entry
	err  error
}

var errBusy = errors.New("too many upstream calls")

// New returns a proxy for the service in cfg.
func New(cfg Config) *Proxy {
	return &Proxy{
		Client: &http.Client{
			Timeout: upstreamTimeout,
			// Following a redirect would pass the key on in the Referer header.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
		Now:    time.Now,
		Logf:   log.Printf,
		cfg:    cfg,
		cache:  map[request]entry{},
		calls:  map[request]*call{},
		minute: window{limit: maxPerMinute, span: time.Minute},
		hour:   window{limit: maxPerHour, span: time.Hour, bucket: time.Minute},
		day:    window{limit: maxPerDay, span: 24 * time.Hour, bucket: time.Hour},
	}
}

// Routes registers the proxy on mux.
func (p *Proxy) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/weather", func(w http.ResponseWriter, r *http.Request) { p.handle(w, r, parseQuery) })
	mux.HandleFunc("GET /api/wind", func(w http.ResponseWriter, r *http.Request) { p.handle(w, r, parseLattice) })
}

func (p *Proxy) handle(w http.ResponseWriter, r *http.Request, parse func(url.Values, time.Time) (request, bool)) {
	if p.cfg == (Config{}) {
		writeError(w, http.StatusServiceUnavailable, "weather_disabled")
		return
	}
	q, ok := parse(r.URL.Query(), p.Now())
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request")
		return
	}
	e, err := p.get(r.Context(), q)
	switch {
	case r.Context().Err() != nil: // the visitor left
	case errors.Is(err, errBusy):
		writeError(w, http.StatusServiceUnavailable, "weather_busy")
	case err != nil:
		writeError(w, http.StatusBadGateway, "weather_unavailable")
	default:
		maxAge := max(0, int(e.expires.Sub(p.Now()).Seconds()))
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(maxAge))
		w.Write(e.body)
	}
}

func writeError(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	fmt.Fprintf(w, "{\"error\":%q}\n", code)
}

func parseQuery(v url.Values, now time.Time) (request, bool) {
	lat, okLat := parseTenths(v.Get("lat"), 90)
	lon, okLon := parseTenths(v.Get("lon"), 180)
	date, okDate := parseDate(v.Get("date"), now)
	return query{lat: lat, lon: lon, date: date}, okLat && okLon && okDate
}

func parseDate(s string, now time.Time) (time.Time, bool) {
	date, err := time.Parse(time.DateOnly, s)
	// One day ahead: it is already tomorrow in time zones ahead of UTC.
	return date, err == nil && !date.Before(firstDay) && !date.After(utcDay(now).AddDate(0, 0, 1))
}

func parseTenths(s string, limit float64) (int, bool) {
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || math.IsNaN(v) || math.Abs(v) > limit {
		return 0, false
	}
	return int(math.Round(v * 10)), true
}

func utcDay(t time.Time) time.Time {
	y, m, d := t.UTC().Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// get returns the cached answer, or waits for the one upstream call that
// refreshes it.
func (p *Proxy) get(ctx context.Context, q request) (entry, error) {
	p.mu.Lock()
	if e, ok := p.cache[q]; ok && p.Now().Before(e.expires) {
		p.mu.Unlock()
		return e, nil
	}
	c, ok := p.calls[q]
	if !ok {
		c = &call{done: make(chan struct{})}
		p.calls[q] = c
		// Not tied to this request: others may join, and the answer is cached.
		go p.refresh(q, c)
	}
	p.mu.Unlock()
	select {
	case <-c.done:
		return c.res, c.err
	case <-ctx.Done():
		return entry{}, ctx.Err()
	}
}

// refresh fetches q into the cache and completes c. After a failure an expired
// answer is kept in use for staleTTL.
func (p *Proxy) refresh(q request, c *call) {
	var body []byte
	var ttl time.Duration
	err := errBusy
	if p.take(q.locations()) {
		if body, ttl, err = p.fetch(q); err != nil {
			p.Logf("weather: %v", err)
		}
	}

	p.mu.Lock()
	defer p.mu.Unlock()
	now := p.Now()
	old, cached := p.cache[q]
	switch {
	case err == nil:
		c.res = entry{body: body, stored: now, expires: now.Add(ttl)}
		if !cached && len(p.cache) >= maxEntries {
			p.evictOldest()
		}
		p.cache[q] = c.res
	case cached:
		old.expires = now.Add(staleTTL)
		c.res = old
		p.cache[q] = old
	default:
		c.err = err
	}
	delete(p.calls, q)
	close(c.done)
}

// take spends n locations if every limit allows it. A lattice leaves a fifth of
// each limit, so that wind maps cannot use up the weather of single places.
func (p *Proxy) take(n int) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	now := p.Now()
	for _, w := range []*window{&p.minute, &p.hour, &p.day} {
		limit := w.limit
		if n > 1 {
			limit -= limit / 5
		}
		if w.used(now)+n > limit {
			return false
		}
	}
	p.minute.add(now, n)
	p.hour.add(now, n)
	p.day.add(now, n)
	return true
}

// window limits what is spent in any period of length span. Amounts spent
// within one bucket are kept as one, and count until the last of them expires.
type window struct {
	limit        int
	span, bucket time.Duration
	spent        []spending // oldest first
}

type spending struct {
	first, last time.Time
	n           int
}

func (w *window) used(now time.Time) int {
	for len(w.spent) > 0 && now.Sub(w.spent[0].last) >= w.span {
		w.spent = w.spent[1:]
	}
	n := 0
	for _, s := range w.spent {
		n += s.n
	}
	return n
}

func (w *window) add(now time.Time, n int) {
	if i := len(w.spent) - 1; i >= 0 && now.Sub(w.spent[i].first) < w.bucket {
		w.spent[i].last = now
		w.spent[i].n += n
		return
	}
	w.spent = append(w.spent, spending{first: now, last: now, n: n})
}

// evictOldest runs with p.mu held.
func (p *Proxy) evictOldest() {
	var oldest request
	var stored time.Time
	for q, e := range p.cache {
		if stored.IsZero() || e.stored.Before(stored) {
			oldest, stored = q, e.stored
		}
	}
	delete(p.cache, oldest)
}

// days are the day before to the day after q.date: the visitor's local day may
// start before or end after the UTC one.
func (q query) days() (first, last time.Time) {
	first, last = q.date.AddDate(0, 0, -1), q.date.AddDate(0, 0, 1)
	if first.Before(firstDay) {
		first = firstDay
	}
	return first, last
}

func (q query) locations() int { return 1 }

func (q query) params() url.Values {
	return url.Values{
		"latitude":  {formatTenths(q.lat)},
		"longitude": {formatTenths(q.lon)},
		"timezone":  {"auto"},
		"hourly":    {hourlyVariables},
	}
}

// fetch asks Open-Meteo for q. Its errors are safe to log: they hold neither
// the URL, which has the key, nor the body.
func (p *Proxy) fetch(q request) (body []byte, ttl time.Duration, err error) {
	start, end := q.days()
	source, base, ttl := "archive", p.cfg.archiveURL, archiveTTL
	if end.After(utcDay(p.Now()).AddDate(0, 0, -archiveDelayDays)) {
		source, base, ttl = "forecast", p.cfg.forecastURL, forecastTTL
	}
	params := q.params()
	params.Set("start_date", start.Format(time.DateOnly))
	params.Set("end_date", end.Format(time.DateOnly))
	params.Set("timeformat", "unixtime")
	if p.cfg.key != "" {
		params.Set("apikey", p.cfg.key)
	}
	resp, err := p.Client.Get(base + "?" + params.Encode())
	if err != nil {
		var ue *url.Error
		if errors.As(err, &ue) {
			err = ue.Err // drops the URL
		}
		return nil, 0, fmt.Errorf("%s request: %w", source, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, 0, fmt.Errorf("%s answered %d", source, resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, 0, fmt.Errorf("%s body: %w", source, err)
	}
	if len(raw) > maxBody {
		return nil, 0, fmt.Errorf("%s body is too large", source)
	}
	res, ok := q.answer(raw, source)
	if !ok {
		return nil, 0, fmt.Errorf("%s body is malformed", source)
	}
	body, err = json.Marshal(res)
	return body, ttl, err
}

func formatTenths(t int) string { return strconv.FormatFloat(float64(t)/10, 'f', 1, 64) }

// response is the public answer. Values are pointers because upstream sends
// null for a missing value, which must not turn into 0.
type response struct {
	Source        string     `json:"source"`
	Timezone      string     `json:"timezone"`
	Time          []*int64   `json:"time"` // unix seconds, never null
	Temperature   []*float64 `json:"temperature"`
	Precipitation []*float64 `json:"precipitation"`
	Snowfall      []*float64 `json:"snowfall"`
	WindSpeed     []*float64 `json:"wind_speed"`
	WindDirection []*float64 `json:"wind_direction"`
	CloudCover    []*float64 `json:"cloud_cover"`
	Humidity      []*float64 `json:"humidity"`
	WeatherCode   []*float64 `json:"weather_code"`
}

// answer rejects a body without a time zone or with series that do not line up
// with its hours.
func (q query) answer(raw []byte, source string) (any, bool) {
	var up struct {
		Timezone string `json:"timezone"`
		Hourly   struct {
			Time          []*int64   `json:"time"`
			Temperature   []*float64 `json:"temperature_2m"`
			Precipitation []*float64 `json:"precipitation"`
			Snowfall      []*float64 `json:"snowfall"`
			WindSpeed     []*float64 `json:"wind_speed_10m"`
			WindDirection []*float64 `json:"wind_direction_10m"`
			CloudCover    []*float64 `json:"cloud_cover"`
			Humidity      []*float64 `json:"relative_humidity_2m"`
			WeatherCode   []*float64 `json:"weather_code"`
		} `json:"hourly"`
	}
	if json.Unmarshal(raw, &up) != nil || up.Timezone == "" {
		return nil, false
	}
	h := up.Hourly
	if !aligned(h.Time, h.Temperature, h.Precipitation, h.Snowfall, h.WindSpeed, h.WindDirection, h.CloudCover, h.Humidity, h.WeatherCode) {
		return nil, false
	}
	return response{
		Source:        source,
		Timezone:      up.Timezone,
		Time:          h.Time,
		Temperature:   h.Temperature,
		Precipitation: h.Precipitation,
		Snowfall:      h.Snowfall,
		WindSpeed:     h.WindSpeed,
		WindDirection: h.WindDirection,
		CloudCover:    h.CloudCover,
		Humidity:      h.Humidity,
		WeatherCode:   h.WeatherCode,
	}, true
}

// aligned reports whether there are hours, none of them null, and every series
// has one value for each.
func aligned(hours []*int64, series ...[]*float64) bool {
	for _, s := range series {
		if len(s) != len(hours) {
			return false
		}
	}
	return len(hours) > 0 && !slices.Contains(hours, nil)
}
