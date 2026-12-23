package weather

import (
	"encoding/json"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// metMinTTL is the shortest interval between identical requests that MET
// Norway allows outside the Nordic countries.
const metMinTTL = 3 * time.Hour

// metForecast is the kind of a MET Norway forecast: it begins at the current
// hour, in steps of one hour for about 2.5 days and of six up to about 9.5.
type metForecast struct{}

// metKey takes hundredths of a degree.
func metKey(lat, lon int) key { return key{kind: metForecast{}, lat: lat * 10, lon: lon * 10} }

func (metForecast) source() source { return met }

func (metForecast) url(k key, _ time.Time) string {
	return "https://api.met.no/weatherapi/locationforecast/2.0/compact?" +
		url.Values{"lat": {formatDegrees(k.lat)}, "lon": {formatDegrees(k.lon)}}.Encode()
}

func formatDegrees(thousandths int) string {
	return strconv.FormatFloat(float64(thousandths)/1000, 'f', -1, 64)
}

func (metForecast) expires(_ key, h http.Header, now time.Time) time.Time {
	earliest := now.Add(metMinTTL)
	if t, err := http.ParseTime(h.Get("Expires")); err == nil && t.After(earliest) {
		return t
	}
	return earliest
}

type metPeriod struct {
	Summary struct {
		Symbol string `json:"symbol_code"`
	} `json:"summary"`
	Details struct {
		Precipitation *float64 `json:"precipitation_amount"`
	} `json:"details"`
}

type metEntry struct {
	Time time.Time `json:"time"`
	Data struct {
		Instant struct {
			Details struct {
				Temperature *float64 `json:"air_temperature"`
				Humidity    *float64 `json:"relative_humidity"`
				Cloud       *float64 `json:"cloud_area_fraction"`
				WindSpeed   *float64 `json:"wind_speed"`
				WindFrom    *float64 `json:"wind_from_direction"`
			} `json:"details"`
		} `json:"instant"`
		Next1 *metPeriod `json:"next_1_hours"`
		Next6 *metPeriod `json:"next_6_hours"`
	} `json:"data"`
}

// parse fills the longer steps, so that the series has every hour.
func (metForecast) parse(_ key, h http.Header, body []byte) (*series, bool) {
	var up struct {
		Properties struct {
			Entries []metEntry `json:"timeseries"`
		} `json:"properties"`
	}
	if json.Unmarshal(body, &up) != nil || len(up.Properties.Entries) == 0 {
		return nil, false
	}
	entries := up.Properties.Entries
	s := &series{source: met, start: entries[0].Time, step: time.Hour, lastModified: h.Get("Last-Modified")}
	if !s.start.Equal(s.start.Truncate(time.Hour)) {
		return nil, false
	}
	for i, e := range entries {
		if e.Data.Instant.Details.Temperature == nil {
			return nil, false
		}
		from := e.instant()
		if i == len(entries)-1 {
			s.hours = append(s.hours, e.withPeriod(from, 1))
			break
		}
		gap := entries[i+1].Time.Sub(e.Time)
		if gap < time.Hour || gap > 6*time.Hour || gap%time.Hour != 0 {
			return nil, false
		}
		to, steps := entries[i+1].instant(), int(gap/time.Hour)
		for j := range steps {
			s.hours = append(s.hours, e.withPeriod(between(from, to, float64(j)/float64(steps)), steps))
		}
	}
	return s, true
}

func (e *metEntry) instant() hour {
	d := e.Data.Instant.Details
	return hour{
		temperature: value(orNaN(d.Temperature)),
		humidity:    value(orNaN(d.Humidity)),
		cloud:       value(orNaN(d.Cloud)),
		windSpeed:   kmh(orNaN(d.WindSpeed)),
		windFrom:    value(orNaN(d.WindFrom)),
	}
}

// withPeriod adds what e says about each of the hours up to the next entry.
func (e *metEntry) withPeriod(h hour, steps int) hour {
	period, hours := e.Data.Next1, 1.0
	if period == nil || steps > 1 {
		period, hours = e.Data.Next6, 6.0
	}
	if period == nil {
		h.water, h.snow = unknown, unknown
		return h
	}
	water, code := orNaN(period.Details.Precipitation)/hours, period.Summary.Symbol
	h.water = value(water)
	switch {
	case strings.Contains(code, "snow"):
		h.snow = h.water
	case strings.Contains(code, "sleet"):
		h.snow = value(water / 2)
	default:
		h.snow = value(water * 0) // stays unknown with the water
	}
	switch {
	case strings.Contains(code, "thunder"):
		h.symbol = thunder
	case code == "fog":
		h.symbol = fog
	}
	return h
}

// between returns the instant values at the fraction f of the way from a to b.
func between(a, b hour, f float64) hour {
	if f == 0 {
		return a
	}
	mix := func(a, b float64) float64 { return a + (b-a)*f }
	ax, ay := windVector(a)
	bx, by := windVector(b)
	x, y := mix(ax, bx), mix(ay, by)
	return hour{
		temperature: value(mix(float64(a.temperature), float64(b.temperature))),
		humidity:    value(mix(float64(a.humidity), float64(b.humidity))),
		cloud:       value(mix(float64(a.cloud), float64(b.cloud))),
		windSpeed:   value(math.Hypot(x, y)),
		windFrom:    value(math.Mod(math.Atan2(x, y)*180/math.Pi+360, 360)),
	}
}

func windVector(h hour) (x, y float64) {
	sin, cos := math.Sincos(float64(h.windFrom) * math.Pi / 180)
	return float64(h.windSpeed) * sin, float64(h.windSpeed) * cos
}
