package weather

import (
	"encoding/json"
	"math"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
)

const maxPoints = 24

// latticeSteps are the allowed distances between points, in hundredths of a degree.
var latticeSteps = []int{25, 50, 100, 250, 500, 1000}

// lattice is the request for one UTC day of wind on a grid of points. Its
// angles are in hundredths of a degree, and its corner is a multiple of step,
// so that nearby views ask for the same points.
type lattice struct {
	west, south, step int
	cols, rows        int
	date              time.Time // midnight UTC
}

func parseLattice(v url.Values, now time.Time) (request, bool) {
	var l lattice
	var ok [6]bool
	l.west, ok[0] = parseHundredths(v.Get("west"))
	l.south, ok[1] = parseHundredths(v.Get("south"))
	l.step, ok[2] = parseHundredths(v.Get("step"))
	l.cols, ok[3] = parseCount(v.Get("cols"))
	l.rows, ok[4] = parseCount(v.Get("rows"))
	l.date, ok[5] = parseDate(v.Get("date"), now)
	if slices.Contains(ok[:], false) || !slices.Contains(latticeSteps, l.step) || l.cols*l.rows > maxPoints ||
		l.west%l.step != 0 || l.west < -18000 || l.west > 18000 ||
		l.south%l.step != 0 || l.south < -8500 || l.south+(l.rows-1)*l.step > 8500 {
		return nil, false
	}
	l.west = wrap(l.west)
	return l, true
}

// parseHundredths accepts whole hundredths only.
func parseHundredths(s string) (int, bool) {
	v, err := strconv.ParseFloat(s, 64)
	h := math.Round(v * 100)
	if err != nil || !(math.Abs(v) <= 180) || math.Abs(v*100-h) > 1e-6 {
		return 0, false
	}
	return int(h), true
}

func parseCount(s string) (int, bool) {
	n, err := strconv.Atoi(s)
	return n, err == nil && n >= 2 && n <= 6
}

// wrap brings a longitude of at least -180 degrees into [-180,180).
func wrap(lon int) int { return (lon+18000)%36000 - 18000 }

func (l lattice) locations() int { return l.cols * l.rows }

func (l lattice) days() (first, last time.Time) { return l.date, l.date }

func (l lattice) params() url.Values {
	var lats, lons []string
	for row := range l.rows {
		for col := range l.cols {
			lats = append(lats, formatHundredths(l.south+row*l.step))
			lons = append(lons, formatHundredths(wrap(l.west+col*l.step)))
		}
	}
	return url.Values{
		"latitude":  {strings.Join(lats, ",")},
		"longitude": {strings.Join(lons, ",")},
		"timezone":  {"GMT"},
		"hourly":    {"wind_speed_10m,wind_direction_10m"},
	}
}

func formatHundredths(h int) string { return strconv.FormatFloat(float64(h)/100, 'f', -1, 64) }

// windResponse is the public answer. Points are row by row from the south-west
// corner; values are km/h and the degrees the wind comes from, null if missing.
type windResponse struct {
	Source    string       `json:"source"`
	Time      []*int64     `json:"time"` // unix seconds, never null
	Speed     [][]*float64 `json:"speed"`
	Direction [][]*float64 `json:"direction"`
}

// answer rejects a body without exactly one location per point or with hours
// that differ between them.
func (l lattice) answer(raw []byte, source string) (any, bool) {
	var up []struct {
		Hourly struct {
			Time      []*int64   `json:"time"`
			Speed     []*float64 `json:"wind_speed_10m"`
			Direction []*float64 `json:"wind_direction_10m"`
		} `json:"hourly"`
	}
	if json.Unmarshal(raw, &up) != nil || len(up) != l.locations() {
		return nil, false
	}
	res := windResponse{Source: source, Time: up[0].Hourly.Time}
	for _, location := range up {
		h := location.Hourly
		if !aligned(h.Time, h.Speed, h.Direction) ||
			!slices.EqualFunc(h.Time, res.Time, func(a, b *int64) bool { return *a == *b }) {
			return nil, false
		}
		res.Speed = append(res.Speed, h.Speed)
		res.Direction = append(res.Direction, h.Direction)
	}
	return res, true
}
