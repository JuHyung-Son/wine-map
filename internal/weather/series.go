package weather

import (
	"math"
	"strconv"
	"time"
)

// value is a measurement; NaN means unknown. It is written as null, any other
// value to three decimals.
type value float32

var unknown = value(math.NaN())

func (v value) known() bool { return !math.IsNaN(float64(v)) }

func (v value) MarshalJSON() ([]byte, error) {
	if !(math.Abs(float64(v)) <= math.MaxFloat32) {
		return []byte("null"), nil
	}
	return strconv.AppendFloat(nil, math.Round(float64(v)*1000)/1000, 'f', -1, 64), nil
}

// source is the upstream a value comes from; empty means none and is written as null.
type source string

const (
	met  source = "met"
	nasa source = "nasa"
)

func (s source) MarshalJSON() ([]byte, error) {
	if s == "" {
		return []byte("null"), nil
	}
	return strconv.AppendQuote(nil, string(s)), nil
}

// symbol is weather that only MET Norway tells, not the other values.
type symbol uint8

const (
	fog symbol = iota + 1
	thunder
)

// hour is the weather of the hour, or of the day in a daily series, that begins
// at its place in the series. Without a temperature nothing is known.
type hour struct {
	temperature, humidity, cloud value // °C, %, %
	windSpeed, windFrom          value // km/h, degrees
	water, snow                  value // mm of all precipitation, and of the part that is snow
	symbol                       symbol
}

var unknownHour = hour{
	temperature: unknown, humidity: unknown, cloud: unknown,
	windSpeed: unknown, windFrom: unknown, water: unknown, snow: unknown,
}

func kmh(metersPerSecond float64) value { return value(metersPerSecond * 3.6) }

func orNaN(v *float64) float64 {
	if v == nil {
		return math.NaN()
	}
	return *v
}

// series is one upstream answer. It is shared between requests and never changed.
type series struct {
	source       source
	start        time.Time
	step         time.Duration
	hours        []hour
	expires      time.Time
	lastModified string // as MET Norway wrote it, to be echoed
}

// at returns the first known hour that begins at t, and its source.
func at(all []*series, t time.Time) (hour, source) {
	for _, s := range all {
		i := int(t.Sub(s.start) / s.step)
		if !t.Before(s.start) && i < len(s.hours) && s.hours[i].temperature.known() {
			return s.hours[i], s.source
		}
	}
	return unknownHour, ""
}
