// Package weather answers what the sunlight panel shows: the weather of one
// place at GET /api/weather, and the wind on a lattice of points at
// GET /api/wind. Today and later come from MET Norway's forecast, the past from
// NASA POWER; both are free for commercial use with a credit.
//
// The upstream answers are cached, and every request is composed from them.
// Upstream only learns rounded positions and dates, nothing about the visitor.
package weather

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"sync"
	"time"

	"github.com/bradfitz/latlong"
)

const (
	forecastDays = 10        // the latest date is this many days after today
	gapTTL       = time.Hour // of an answer without any data
)

// firstDay is the first day of NASA POWER's daily values.
var firstDay = time.Date(1981, time.January, 1, 0, 0, 0, 0, time.UTC)

// Proxy answers weather requests. The zero value is not usable; use New.
type Proxy struct {
	Client *http.Client
	Now    func() time.Time
	Logf   func(format string, args ...any)

	upstreams map[source]*upstream

	mu    sync.Mutex
	cache map[key]*entry
	calls map[key]*call
	uses  uint64 // of cache entries
}

type request interface {
	// keys names the series that the answer needs. Where two of them have the
	// same hour, the first one counts.
	keys(today time.Time) []key
	patience() time.Duration // for the upstream's turn
	answer(all []*series) any
}

// New returns a proxy for MET Norway and NASA POWER.
func New() *Proxy {
	return &Proxy{
		Client: &http.Client{Timeout: upstreamTimeout},
		Now:    time.Now,
		Logf:   log.Printf,
		upstreams: map[source]*upstream{
			met:  newUpstream(10, 8), // allows 20 a second
			nasa: newUpstream(5, 10),
		},
		cache: map[key]*entry{},
		calls: map[key]*call{},
	}
}

// Routes registers the proxy on mux.
func (p *Proxy) Routes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/weather", func(w http.ResponseWriter, r *http.Request) { p.handle(w, r, parseQuery) })
	mux.HandleFunc("GET /api/wind", func(w http.ResponseWriter, r *http.Request) { p.handle(w, r, parseLattice) })
}

func (p *Proxy) handle(w http.ResponseWriter, r *http.Request, parse func(url.Values, time.Time) (request, bool)) {
	q, ok := parse(r.URL.Query(), p.Now())
	if !ok {
		writeError(w, http.StatusBadRequest, "invalid_request")
		return
	}
	body, maxAge, err := p.get(r.Context(), q)
	switch {
	case r.Context().Err() != nil: // the visitor left
	case errors.Is(err, errBusy):
		writeError(w, http.StatusServiceUnavailable, "weather_busy")
	case err != nil:
		writeError(w, http.StatusBadGateway, "weather_unavailable")
	default:
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(max(0, int(maxAge.Seconds()))))
		w.Write(body)
	}
}

func (p *Proxy) get(ctx context.Context, q request) (body []byte, maxAge time.Duration, err error) {
	all, err := p.load(ctx, q.keys(utcDay(p.Now())), q.patience())
	if err != nil {
		return nil, 0, err
	}
	maxAge = gapTTL
	for i, s := range all {
		if left := s.expires.Sub(p.Now()); i == 0 || left < maxAge {
			maxAge = left
		}
	}
	body, err = json.Marshal(q.answer(all))
	return body, maxAge, err
}

func writeError(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	fmt.Fprintf(w, "{\"error\":%q}\n", code)
}

func parseDate(s string, now time.Time) (time.Time, bool) {
	date, err := time.Parse(time.DateOnly, s)
	return date, err == nil && !date.Before(firstDay) && !date.After(utcDay(now).AddDate(0, 0, forecastDays))
}

func utcDay(t time.Time) time.Time { return t.UTC().Truncate(24 * time.Hour) }

// hourlyKey names the series with the hours of a UTC day. Yesterday has none:
// NASA is not that far, and MET Norway's forecast begins at the current hour.
func hourlyKey(lat, lon int, day, today time.Time) (key, bool) {
	switch {
	case !day.Before(today):
		return metKey(lat, lon), true
	case !day.After(today.AddDate(0, 0, -nasaDelayDays)):
		return nasaHourly.key(lat, lon, day), true
	}
	return key{}, false
}

// query is the request for the weather of one place. The position is in
// hundredths of a degree but rounded to tenths, so that it cannot hold the
// visitor's exact position.
type query struct {
	lat, lon int
	date     time.Time // midnight UTC
}

func parseQuery(v url.Values, now time.Time) (request, bool) {
	lat, okLat := parseDegrees(v.Get("lat"), 90)
	lon, okLon := parseDegrees(v.Get("lon"), 180)
	date, okDate := parseDate(v.Get("date"), now)
	return query{lat: lat, lon: lon, date: date}, okLat && okLon && okDate
}

func parseDegrees(s string, limit float64) (int, bool) {
	v, err := strconv.ParseFloat(s, 64)
	if err != nil || !(math.Abs(v) <= limit) {
		return 0, false
	}
	return int(math.Round(v*10)) * 10, true
}

func (q query) patience() time.Duration { return placePatience }

// daily includes the first day with hours, because the day before has none.
func (q query) daily() bool { return !q.date.After(firstHourlyDay) }

// keys covers the day before to the day after q.date: the visitor's local day
// may start before or end after the UTC one. The forecast comes first.
func (q query) keys(today time.Time) []key {
	if q.daily() {
		return []key{nasaDaily.key(q.lat, q.lon, q.date)}
	}
	var keys []key
	for d := 1; d >= -1; d-- {
		if k, ok := hourlyKey(q.lat, q.lon, q.date.AddDate(0, 0, d), today); ok && !slices.Contains(keys, k) {
			keys = append(keys, k)
		}
	}
	return keys
}

// response is the public answer. All series have the length of Time.
type response struct {
	Resolution    string   `json:"resolution"`
	Timezone      string   `json:"timezone"`
	Time          []int64  `json:"time"` // unix seconds
	Source        []source `json:"source"`
	Temperature   []value  `json:"temperature"`
	Precipitation []value  `json:"precipitation"`
	Snowfall      []value  `json:"snowfall"`
	WindSpeed     []value  `json:"wind_speed"`
	WindDirection []value  `json:"wind_direction"`
	CloudCover    []value  `json:"cloud_cover"`
	Humidity      []value  `json:"humidity"`
	WeatherCode   []value  `json:"weather_code"`
}

func (q query) answer(all []*series) any {
	res := response{Resolution: "hourly", Timezone: timezone(q.lat, q.lon)}
	if q.daily() {
		res.Resolution = "daily"
		day, from := at(all, q.date)
		res.add(q.date, from, day, day, 1)
		return res
	}
	first := q.date.AddDate(0, 0, -1)
	for i := range 72 {
		t := first.Add(time.Duration(i) * time.Hour)
		h, from := at(all, t)
		before := unknownHour
		if from != "" {
			before, _ = at(all, t.Add(-time.Hour))
		}
		res.add(t, from, h, before, 0.1)
	}
	return res
}

// add appends one time: the state of the air from now, the precipitation from
// fallen, which counts as wet from minWet mm on.
func (r *response) add(t time.Time, from source, now, fallen hour, minWet value) {
	r.Time = append(r.Time, t.Unix())
	r.Source = append(r.Source, from)
	r.Temperature = append(r.Temperature, now.temperature)
	r.Precipitation = append(r.Precipitation, fallen.water)
	r.Snowfall = append(r.Snowfall, value(float64(fallen.snow)*0.7)) // cm of fresh snow per mm of water
	r.WindSpeed = append(r.WindSpeed, now.windSpeed)
	r.WindDirection = append(r.WindDirection, now.windFrom)
	r.CloudCover = append(r.CloudCover, now.cloud)
	r.Humidity = append(r.Humidity, now.humidity)
	r.WeatherCode = append(r.WeatherCode, weatherCode(now, fallen, minWet))
}

// weatherCode returns the WMO code of the few kinds of weather that are told apart.
func weatherCode(now, fallen hour, minWet value) value {
	switch {
	case fallen.water >= minWet && fallen.symbol == thunder:
		return 95
	case fallen.water >= minWet && fallen.snow >= fallen.water/2:
		return 71
	case fallen.water >= minWet:
		return 61
	case now.symbol == fog:
		return 45
	case !now.cloud.known():
		return unknown
	case now.cloud < 12.5:
		return 0
	case now.cloud < 50:
		return 1
	case now.cloud < 87.5:
		return 2
	}
	return 3
}

// timezone returns an IANA name. At sea it is a fixed offset, whose sign is
// inverted in these names: 30°W is Etc/GMT+2.
func timezone(lat, lon int) string {
	if name := latlong.LookupZoneName(float64(lat)/100, float64(lon)/100); name != "" {
		return name
	}
	west := -int(math.Round(float64(lon) / 1500))
	if west == 0 {
		return "Etc/GMT"
	}
	return fmt.Sprintf("Etc/GMT%+d", west)
}
