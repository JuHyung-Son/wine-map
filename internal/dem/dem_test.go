package dem

import (
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestKeyFromName(t *testing.T) {
	k, ok := KeyFromName("RGEALTI_FXX_0780_6670_MNT_LAMB93_IGN69.asc")
	if !ok || k != (Key{156, 1334}) {
		t.Fatalf("key %v %v", k, ok)
	}
}

// writeTile stores a synthetic tile: a plane rising 1 m per cell to the west
// (so slopes face east), with one NoData cell.
func writeTile(t *testing.T, dir string) Key {
	k := Key{156, 1334}
	v := make([]int16, Size*Size)
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			v[r*Size+c] = int16((Size - c) * 10)
		}
	}
	v[5] = NoData
	if err := WriteTile(dir, k, v); err != nil {
		t.Fatal(err)
	}
	return k
}

func TestStoreAtAndSlope(t *testing.T) {
	dir := t.TempDir()
	writeTile(t, dir)
	s, err := Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	// Top-left cell centre of tile 0780_6670 is (780000, 6670000).
	if v := s.At(156000, 1334000); v != Size*10 {
		t.Fatalf("top-left = %d", v)
	}
	if v := s.At(156005, 1334000); v != NoData {
		t.Fatalf("nodata = %d", v)
	}
	if v := s.At(155999, 1334000); v != NoData {
		t.Fatalf("outside = %d", v)
	}
	el, ok := s.Elevation(780000+2.5+5*100, 6670000-5*10)
	if !ok || math.Abs(el-(float64(Size)-100.5)) > 1e-6 {
		t.Fatalf("elevation = %v %v", el, ok)
	}
	slope, aspect, ok := s.SlopeAspect(156000+500, 1334000-500)
	// 1 m rise per 5 m -> atan(0.2) = 11.31°, facing east (90°).
	if !ok || math.Abs(slope-11.3099) > 0.01 || math.Abs(aspect-90) > 1e-6 {
		t.Fatalf("slope %v aspect %v ok %v", slope, aspect, ok)
	}
}

func TestParseASC(t *testing.T) {
	var b strings.Builder
	b.WriteString("ncols 1000\nnrows 1000\nxllcorner 779997.5\nyllcorner 6665002.5\ncellsize 5\nNODATA_value -99999.00\n")
	for r := 0; r < Size; r++ {
		for c := 0; c < Size; c++ {
			switch {
			case r == 0 && c == 0:
				b.WriteString("-99999.00")
			case r == 0 && c == 1:
				b.WriteString("-3.25")
			default:
				fmt.Fprintf(&b, "%.2f", 271.37)
			}
			if c < Size-1 {
				b.WriteByte(' ')
			}
		}
		b.WriteByte('\n')
	}
	path := filepath.Join(t.TempDir(), "x.asc")
	if err := os.WriteFile(path, []byte(b.String()), 0o644); err != nil {
		t.Fatal(err)
	}
	v, err := ParseASC(path)
	if err != nil {
		t.Fatal(err)
	}
	if v[0] != NoData || v[1] != -33 || v[2] != 2714 || v[Size*Size-1] != 2714 {
		t.Fatalf("values %v %v %v %v", v[0], v[1], v[2], v[Size*Size-1])
	}
}

func TestMerge(t *testing.T) {
	a := []int16{NoData, 5, NoData}
	Merge(a, []int16{1, 9, NoData})
	if a[0] != 1 || a[1] != 5 || a[2] != NoData {
		t.Fatal(a)
	}
}
