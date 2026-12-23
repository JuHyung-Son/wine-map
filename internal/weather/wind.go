package weather

import (
	"math"
	"net/url"
	"slices"
	"strconv"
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

func (l lattice) patience() time.Duration { return latticePatience }

func (l lattice) daily() bool { return l.date.Before(firstHourlyDay) }

// keys returns one key for each point, or none if nobody has data for the day.
func (l lattice) keys(today time.Time) []key {
	var keys []key
	for row := range l.rows {
		for col := range l.cols {
			lat, lon := l.south+row*l.step, wrap(l.west+col*l.step)
			if l.daily() {
				keys = append(keys, nasaDaily.key(lat, lon, l.date))
			} else if k, ok := hourlyKey(lat, lon, l.date, today); ok {
				keys = append(keys, k)
			}
		}
	}
	return keys
}

// windResponse is the public answer. Points are row by row from the south-west
// corner; values are km/h and the degrees the wind comes from.
type windResponse struct {
	Time      []int64   `json:"time"` // unix seconds
	Speed     [][]value `json:"speed"`
	Direction [][]value `json:"direction"`
}

func (l lattice) answer(all []*series) any {
	hours := 24
	if l.daily() {
		hours = 1
	}
	var res windResponse
	for i := range hours {
		res.Time = append(res.Time, l.date.Add(time.Duration(i)*time.Hour).Unix())
	}
	for point := range l.cols * l.rows {
		var own []*series
		if len(all) > 0 {
			own = all[point : point+1]
		}
		var speed, direction []value
		for i := range hours {
			h, _ := at(own, l.date.Add(time.Duration(i)*time.Hour))
			speed = append(speed, h.windSpeed)
			direction = append(direction, h.windFrom)
		}
		res.Speed = append(res.Speed, speed)
		res.Direction = append(res.Direction, direction)
	}
	return res
}
