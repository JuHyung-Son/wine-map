package weather

import (
	"encoding/json"
	"math"
	"net/http"
	"net/url"
	"time"
)

const (
	nasaDelayDays = 2 // newer days have no data yet
	nasaTTL       = 24 * time.Hour
	nasaRecentTTL = 3 * time.Hour // while the end of a series may still be filled in
	nasaRecent    = 7 * 24 * time.Hour

	// NASA POWER's values are the same all over a cell, and it blocks clients
	// that ask for one repeatedly. In thousandths of a degree.
	nasaCellLat = 500
	nasaCellLon = 625

	// snowUpTo is the temperature that parts rain from snow where NASA does not.
	snowUpTo = 0.5
)

var firstHourlyDay = time.Date(2001, time.January, 1, 0, 0, 0, 0, time.UTC)

// nasaChunk is the kind of the NASA POWER values of one cell in one calendar
// month or year. The label is the format of an hour's start or of a day.
type nasaChunk struct {
	endpoint, label, timeStandard string
	step                          time.Duration
	months                        int
}

var (
	nasaHourly = nasaChunk{endpoint: "hourly", label: "2006010215", timeStandard: "UTC", step: time.Hour, months: 1}
	nasaDaily  = nasaChunk{endpoint: "daily", label: "20060102", timeStandard: "LST", step: 24 * time.Hour, months: 12}
)

// nasaRequired are the parameters that every body has, unlike the other two.
var nasaRequired = []string{"T2M", "PRECTOTCORR", "WS10M", "WD10M", "RH2M"}

// key takes hundredths of a degree and returns the key of the series with day.
func (c nasaChunk) key(lat, lon int, day time.Time) key {
	month := (int(day.Month())-1)/c.months*c.months + 1
	k := key{
		kind:  c,
		lat:   snap(lat*10, nasaCellLat),
		lon:   snap(lon*10, nasaCellLon),
		start: time.Date(day.Year(), time.Month(month), 1, 0, 0, 0, 0, time.UTC),
	}
	if k.lon == 180_000 {
		k.lon = -180_000
	}
	return k
}

func snap(v, cell int) int { return int(math.Round(float64(v)/float64(cell))) * cell }

func (nasaChunk) source() source { return nasa }

func (c nasaChunk) lastDay(k key, now time.Time) time.Time {
	last, newest := k.start.AddDate(0, c.months, -1), utcDay(now).AddDate(0, 0, -nasaDelayDays)
	if last.After(newest) {
		return newest
	}
	return last
}

func (c nasaChunk) url(k key, now time.Time) string {
	return "https://power.larc.nasa.gov/api/temporal/" + c.endpoint + "/point?" + url.Values{
		"parameters":    {"T2M,PRECTOTCORR,PRECSNOLAND,WS10M,WD10M,RH2M,CLOUD_AMT"},
		"community":     {"AG"},
		"format":        {"JSON"},
		"time-standard": {c.timeStandard},
		"latitude":      {formatDegrees(k.lat)},
		"longitude":     {formatDegrees(k.lon)},
		"start":         {k.start.Format("20060102")},
		"end":           {c.lastDay(k, now).Format("20060102")},
	}.Encode()
}

func (c nasaChunk) expires(k key, _ http.Header, now time.Time) time.Time {
	if utcDay(now).Sub(c.lastDay(k, now)) <= nasaRecent {
		return now.Add(nasaRecentTTL)
	}
	return now.Add(nasaTTL)
}

type nasaValues map[string]*float64

func (v nasaValues) at(label string) float64 {
	if n := orNaN(v[label]); n > -999 { // the fill value
		return n
	}
	return math.NaN()
}

func (c nasaChunk) parse(k key, _ http.Header, body []byte) (*series, bool) {
	var up struct {
		Properties struct {
			Parameter map[string]nasaValues `json:"parameter"`
		} `json:"properties"`
	}
	if json.Unmarshal(body, &up) != nil {
		return nil, false
	}
	p := up.Properties.Parameter
	for _, name := range nasaRequired {
		if p[name][k.start.Format(c.label)] == nil {
			return nil, false
		}
	}
	s := &series{source: nasa, start: k.start, step: c.step}
	for t := k.start; t.Before(k.start.AddDate(0, c.months, 0)); t = t.Add(c.step) {
		label := t.Format(c.label)
		temperature, water := p["T2M"].at(label), p["PRECTOTCORR"].at(label)
		s.hours = append(s.hours, hour{
			temperature: value(temperature),
			humidity:    value(p["RH2M"].at(label)),
			cloud:       value(p["CLOUD_AMT"].at(label)),
			windSpeed:   kmh(p["WS10M"].at(label)),
			windFrom:    value(p["WD10M"].at(label)),
			water:       value(water),
			snow:        value(nasaSnow(p["PRECSNOLAND"].at(label), water, temperature)),
		})
	}
	return s, true
}

func nasaSnow(snow, water, temperature float64) float64 {
	switch {
	case !math.IsNaN(snow):
		return min(snow, water)
	case temperature <= snowUpTo:
		return water
	}
	return water * 0 // stays unknown with the water
}
