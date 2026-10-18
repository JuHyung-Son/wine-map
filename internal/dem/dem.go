// Package dem reads the IGN RGE ALTI 5 m ASCII grids, stores them as compact
// binary tiles (int16 decimetres) and answers elevation, slope and aspect
// queries in Lambert-93.
//
// Grid convention: cell centres lie on multiples of 5 m. Global column
// gi = x/5 and global row gj = y/5 (y up). A source tile named
// RGEALTI_FXX_XXXX_YYYY covers gi in [X*200, X*200+999] and
// gj in [Y*200-999, Y*200] where XXXX/YYYY are kilometres.
package dem

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"sync"
)

const (
	// Cell is the grid spacing in metres.
	Cell = 5.0
	// Size is the number of cells per tile side.
	Size = 1000
	// NoData marks a missing cell.
	NoData int16 = math.MinInt16
)

// Key identifies a tile by its index (tx covers gi tx*1000.., ty covers
// gj ..ty*1000).
type Key struct{ TX, TY int }

var nameRe = regexp.MustCompile(`FXX_(\d{4})_(\d{4})_`)

// KeyFromName parses the kilometre indexes in an IGN file name.
func KeyFromName(name string) (Key, bool) {
	m := nameRe.FindStringSubmatch(name)
	if m == nil {
		return Key{}, false
	}
	x, _ := strconv.Atoi(m[1])
	y, _ := strconv.Atoi(m[2])
	return Key{x / 5, y / 5}, true
}

// ParseASC reads an ESRI ASCII grid into decimetres.
func ParseASC(path string) ([]int16, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	out := make([]int16, Size*Size)
	nodata := -99999.0
	lines := 0
	i := 0
	// header: 6 "key value" lines
	for lines < 6 {
		nl := bytes.IndexByte(data[i:], '\n')
		if nl < 0 {
			return nil, fmt.Errorf("%s: short header", path)
		}
		f := bytes.Fields(data[i : i+nl])
		if len(f) == 2 {
			v, _ := strconv.ParseFloat(string(f[1]), 64)
			switch string(bytes.ToLower(f[0])) {
			case "ncols", "nrows":
				if int(v) != Size {
					return nil, fmt.Errorf("%s: %s=%v", path, f[0], v)
				}
			case "nodata_value":
				nodata = v
			}
		}
		i += nl + 1
		lines++
	}
	n := 0
	for i < len(data) && n < len(out) {
		for i < len(data) && (data[i] == ' ' || data[i] == '\n' || data[i] == '\r' || data[i] == '\t') {
			i++
		}
		j := i
		for j < len(data) && data[j] != ' ' && data[j] != '\n' && data[j] != '\r' && data[j] != '\t' {
			j++
		}
		if j == i {
			break
		}
		v := parseFloat(data[i:j])
		if v <= nodata+1 || v < -1000 {
			out[n] = NoData
		} else {
			out[n] = int16(math.Round(v * 10))
		}
		n++
		i = j
	}
	if n != len(out) {
		return nil, fmt.Errorf("%s: %d values", path, n)
	}
	return out, nil
}

// parseFloat handles the plain decimal numbers of the IGN files quickly.
func parseFloat(b []byte) float64 {
	neg := false
	if len(b) > 0 && b[0] == '-' {
		neg = true
		b = b[1:]
	}
	var ip, fp, scale float64 = 0, 0, 1
	i := 0
	for ; i < len(b) && b[i] != '.'; i++ {
		if b[i] < '0' || b[i] > '9' {
			v, _ := strconv.ParseFloat(string(b), 64)
			if neg {
				return -v
			}
			return v
		}
		ip = ip*10 + float64(b[i]-'0')
	}
	for i++; i < len(b); i++ {
		if b[i] < '0' || b[i] > '9' {
			break
		}
		fp = fp*10 + float64(b[i]-'0')
		scale *= 10
	}
	v := ip + fp/scale
	if neg {
		return -v
	}
	return v
}

// Merge fills NoData cells of dst from src.
func Merge(dst, src []int16) {
	for i, v := range src {
		if dst[i] == NoData {
			dst[i] = v
		}
	}
}

// Store is a directory of binary tiles with a small in-memory cache.
type Store struct {
	Dir  string
	mu   sync.Mutex
	keys map[Key]bool
	lru  []Key
	data map[Key][]int16
	Cap  int
}

// Open lists the tiles of a store directory.
func Open(dir string) (*Store, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.bin"))
	if err != nil {
		return nil, err
	}
	s := &Store{Dir: dir, keys: map[Key]bool{}, data: map[Key][]int16{}, Cap: 96}
	for _, f := range files {
		var k Key
		if _, err := fmt.Sscanf(filepath.Base(f), "%d_%d.bin", &k.TX, &k.TY); err == nil {
			s.keys[k] = true
		}
	}
	return s, nil
}

// Keys returns the tiles present.
func (s *Store) Keys() []Key {
	out := make([]Key, 0, len(s.keys))
	for k := range s.keys {
		out = append(out, k)
	}
	return out
}

// TilePath is where a tile is stored.
func TilePath(dir string, k Key) string {
	return filepath.Join(dir, fmt.Sprintf("%d_%d.bin", k.TX, k.TY))
}

// WriteTile stores a tile.
func WriteTile(dir string, k Key, v []int16) error {
	f, err := os.Create(TilePath(dir, k))
	if err != nil {
		return err
	}
	w := bufio.NewWriterSize(f, 1<<20)
	if err := binary.Write(w, binary.LittleEndian, v); err != nil {
		f.Close()
		return err
	}
	if err := w.Flush(); err != nil {
		f.Close()
		return err
	}
	return f.Close()
}

// ReadTile loads a stored tile.
func ReadTile(dir string, k Key) ([]int16, error) {
	b, err := os.ReadFile(TilePath(dir, k))
	if err != nil {
		return nil, err
	}
	if len(b) != Size*Size*2 {
		return nil, fmt.Errorf("tile %v: %d bytes", k, len(b))
	}
	v := make([]int16, Size*Size)
	for i := range v {
		v[i] = int16(binary.LittleEndian.Uint16(b[2*i:]))
	}
	return v, nil
}

func (s *Store) tile(k Key) []int16 {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.keys[k] {
		return nil
	}
	if v, ok := s.data[k]; ok {
		return v
	}
	v, err := ReadTile(s.Dir, k)
	if err != nil {
		delete(s.keys, k)
		return nil
	}
	if len(s.lru) >= s.Cap {
		delete(s.data, s.lru[0])
		s.lru = s.lru[1:]
	}
	s.lru = append(s.lru, k)
	s.data[k] = v
	return v
}

func floorDiv(a, b int) int {
	q := a / b
	if (a%b != 0) && ((a < 0) != (b < 0)) {
		q--
	}
	return q
}

// At returns the elevation in decimetres of global cell (gi, gj).
func (s *Store) At(gi, gj int) int16 {
	tx := floorDiv(gi, Size)
	ty := -floorDiv(-gj, Size) // ceil
	t := s.tile(Key{tx, ty})
	if t == nil {
		return NoData
	}
	row := ty*Size - gj
	col := gi - tx*Size
	return t[row*Size+col]
}

// Elevation returns the bilinear elevation in metres at Lambert-93 (x, y).
func (s *Store) Elevation(x, y float64) (float64, bool) {
	fx, fy := x/Cell, y/Cell
	gi, gj := int(math.Floor(fx)), int(math.Floor(fy))
	tx, ty := fx-float64(gi), fy-float64(gj)
	v00, v10 := s.At(gi, gj), s.At(gi+1, gj)
	v01, v11 := s.At(gi, gj+1), s.At(gi+1, gj+1)
	if v00 == NoData || v10 == NoData || v01 == NoData || v11 == NoData {
		// nearest valid
		best := NoData
		for _, v := range []int16{v00, v10, v01, v11} {
			if v != NoData {
				best = v
				break
			}
		}
		if best == NoData {
			return 0, false
		}
		return float64(best) / 10, true
	}
	a := float64(v00)*(1-tx) + float64(v10)*tx
	b := float64(v01)*(1-tx) + float64(v11)*tx
	return (a*(1-ty) + b*ty) / 10, true
}

// SlopeAspect returns the Horn slope (degrees) and the downslope azimuth
// (degrees clockwise from north) at global cell (gi, gj).
func (s *Store) SlopeAspect(gi, gj int) (slope, aspect float64, ok bool) {
	var z [3][3]float64
	for dj := -1; dj <= 1; dj++ {
		for di := -1; di <= 1; di++ {
			v := s.At(gi+di, gj+dj)
			if v == NoData {
				return 0, 0, false
			}
			z[1-dj][di+1] = float64(v) / 10 // row 0 = north
		}
	}
	dzdx := ((z[0][2] + 2*z[1][2] + z[2][2]) - (z[0][0] + 2*z[1][0] + z[2][0])) / (8 * Cell)
	dzdn := ((z[0][0] + 2*z[0][1] + z[0][2]) - (z[2][0] + 2*z[2][1] + z[2][2])) / (8 * Cell)
	g := math.Hypot(dzdx, dzdn)
	slope = math.Atan(g) * 180 / math.Pi
	if g == 0 {
		return slope, -1, true
	}
	aspect = math.Atan2(-dzdx, -dzdn) * 180 / math.Pi
	if aspect < 0 {
		aspect += 360
	}
	return slope, aspect, true
}
