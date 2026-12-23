package cyclone

import (
	"bytes"
	"cmp"
	"compress/gzip"
	_ "embed"
	"encoding/json"
	"strings"
	"time"
)

// Storm is one tropical cyclone with a point every six hours.
type Storm struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"` // UNNAMED when it got no name
	Basin       string    `json:"basin"`
	Provisional bool      `json:"provisional"`
	Time        []int64   `json:"time"` // unix seconds
	Lat         []float64 `json:"lat"`
	Lon         []float64 `json:"lon"`  // [-180,180); a track may cross the antimeridian
	Wind        []*int    `json:"wind"` // knots, one-minute mean; nil when unknown
}

func byStart(a, b Storm) int {
	return cmp.Or(cmp.Compare(a.Time[0], b.Time[0]), cmp.Compare(a.ID, b.ID))
}

// dataset is one version of the source file.
type dataset struct {
	updated string // its Last-Modified date
	through int64  // unix seconds of its newest point; the record trails the file date by days
	seasons map[int][]Storm
}

func newDataset(updated string, seasons map[int][]Storm) dataset {
	d := dataset{updated: updated, seasons: seasons}
	for _, storms := range seasons {
		for _, s := range storms {
			d.through = max(d.through, s.Time[len(s.Time)-1])
		}
	}
	return d
}

// during returns the storms of a season, led by those of the season before
// that were still alive when it began: a storm keeps the season it started in.
func (d dataset) during(season int) []Storm {
	storms := []Storm{}
	for _, s := range d.seasons[season-1] {
		start := time.Date(season, time.January, 1, 0, 0, 0, 0, time.UTC)
		if strings.HasPrefix(s.Basin, "S") { // the southern basins: SI, SP and SA
			start = time.Date(season-1, time.July, 1, 0, 0, 0, 0, time.UTC)
		}
		if s.Time[len(s.Time)-1] >= start.Unix() {
			storms = append(storms, s)
		}
	}
	return append(storms, d.seasons[season]...)
}

//go:embed tracks.json.gz
var bundled []byte

// loadBundle decodes the history that scripts/build_cyclones.py wrote. Steps
// (six hours since 1970) and positions (tenths of a degree) are stored as the
// first value followed by differences.
func loadBundle() (dataset, error) {
	var file struct {
		Updated string `json:"updated"`
		Storms  []struct {
			Storm
			Season int     `json:"season"`
			Steps  []int64 `json:"steps"`
			Lat    []int64 `json:"lat"` // hides Storm.Lat
			Lon    []int64 `json:"lon"`
		} `json:"storms"`
	}
	zr, err := gzip.NewReader(bytes.NewReader(bundled))
	if err != nil {
		return dataset{}, err
	}
	if err := json.NewDecoder(zr).Decode(&file); err != nil {
		return dataset{}, err
	}
	seasons := map[int][]Storm{}
	for _, f := range file.Storms {
		s := f.Storm
		n := len(f.Steps)
		s.Time, s.Lat, s.Lon = make([]int64, n), make([]float64, n), make([]float64, n)
		var at, lat, lon int64
		for i := range n {
			at, lat, lon = at+f.Steps[i], lat+f.Lat[i], lon+f.Lon[i]
			s.Time[i], s.Lat[i], s.Lon[i] = at*step, float64(lat)/10, float64(lon)/10
		}
		seasons[f.Season] = append(seasons[f.Season], s)
	}
	return newDataset(file.Updated, seasons), nil
}
