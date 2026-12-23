package cyclone

import (
	"encoding/csv"
	"errors"
	"fmt"
	"io"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"
)

const (
	step    = 6 * 60 * 60 // seconds between the kept points
	minWind = 34          // knots; weaker systems are not named storms
)

// point is one kept row. Positions are in tenths of a degree.
type point struct {
	main     bool // reanalysed, not provisional
	storm    bool // either agency has at least minWind here
	basin    string
	lat, lon int
	wind     *int
}

// parse reads an IBTrACS v04r01 CSV into storms by season, with the filters
// that scripts/build_cyclones.py applies to the bundled history. A row it does
// not understand fails the whole file.
func parse(r io.Reader) (map[int][]Storm, error) {
	rows := csv.NewReader(r)
	rows.ReuseRecord = true
	header, err := rows.Read()
	if err != nil {
		return nil, fmt.Errorf("header: %w", err)
	}
	var sid, season, name, isoTime, basin, lat, lon, wmoWind, usaWind, trackType int
	for column, index := range map[string]*int{
		"SID": &sid, "SEASON": &season, "NAME": &name, "ISO_TIME": &isoTime, "BASIN": &basin, "LAT": &lat, "LON": &lon,
		"WMO_WIND": &wmoWind, "USA_WIND": &usaWind, "TRACK_TYPE": &trackType,
	} {
		if *index = slices.Index(header, column); *index < 0 {
			return nil, fmt.Errorf("no column %s", column)
		}
	}
	if _, err := rows.Read(); err != nil { // units
		return nil, fmt.Errorf("units: %w", err)
	}

	type track struct {
		name   string
		season int
		points map[int64]point
	}
	tracks := map[string]*track{}
	for {
		row, err := rows.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		if t := row[trackType]; t != "main" && t != "PROVISIONAL" && t != "US-PROVISIONAL" {
			continue // spurs
		}
		at, err := time.Parse(time.DateTime, row[isoTime])
		if err != nil {
			return nil, err
		}
		if at.Unix()%step != 0 {
			continue
		}
		t := tracks[row[sid]]
		if t == nil {
			year, err := strconv.Atoi(row[season])
			if err != nil {
				return nil, fmt.Errorf("season: %w", err)
			}
			// Cloned: a field is a slice of its whole row.
			t = &track{name: strings.Clone(row[name]), season: year, points: map[int64]point{}}
			tracks[strings.Clone(row[sid])] = t
		}
		p := point{main: row[trackType] == "main", basin: strings.Clone(row[basin])}
		if old, ok := t.points[at.Unix()]; ok && (old.main || !p.main) {
			continue
		}
		var errs [4]error
		var wmo *int
		p.lat, errs[0] = tenths(row[lat], 90)
		p.lon, errs[1] = tenths(row[lon], 360)
		p.wind, errs[2] = knots(row[usaWind])
		wmo, errs[3] = knots(row[wmoWind])
		if err := errors.Join(errs[:]...); err != nil {
			return nil, err
		}
		p.lon = (p.lon+1800+3600)%3600 - 1800
		p.storm = p.wind != nil && *p.wind >= minWind || wmo != nil && *wmo >= minWind
		t.points[at.Unix()] = p
	}

	seasons := map[int][]Storm{}
	for id, t := range tracks {
		times := make([]int64, 0, len(t.points))
		storm := false
		for at, p := range t.points {
			times = append(times, at)
			storm = storm || p.storm
		}
		if !storm || len(times) < 2 {
			continue
		}
		slices.Sort(times)
		s := Storm{ID: id, Name: t.name, Basin: t.points[times[0]].basin, Time: times}
		for _, at := range times {
			p := t.points[at]
			s.Provisional = s.Provisional || !p.main
			s.Lat = append(s.Lat, float64(p.lat)/10)
			s.Lon = append(s.Lon, float64(p.lon)/10)
			s.Wind = append(s.Wind, p.wind)
		}
		seasons[t.season] = append(seasons[t.season], s)
	}
	if len(seasons) == 0 {
		return nil, errors.New("no storms")
	}
	for _, storms := range seasons {
		slices.SortFunc(storms, byStart)
	}
	return seasons, nil
}

func tenths(s string, limit float64) (int, error) {
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0, err
	}
	if !(math.Abs(v) <= limit) { // also NaN
		return 0, fmt.Errorf("position %q is out of range", s)
	}
	return int(math.Floor(v*10 + 0.5)), nil
}

// knots returns nil for a blank wind.
func knots(s string) (*int, error) {
	if s = strings.TrimSpace(s); s == "" {
		return nil, nil
	}
	v, err := strconv.Atoi(s)
	return &v, err
}
