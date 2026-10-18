// Package shp reads polygon shapefiles (.shp/.shx/.dbf) without external
// dependencies. Only what the INAO export uses is supported: shape type 5
// (Polygon) and character DBF fields.
package shp

import (
	"bufio"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"strings"
)

// Point is a projected coordinate.
type Point struct{ X, Y float64 }

// Ring is a closed ring as stored (first point == last point).
type Ring []Point

// Record is one shape with its attributes.
type Record struct {
	Attrs map[string]string
	Rings []Ring
}

// ReadAttrs reads only the DBF attributes; keep returns whether the record's
// geometry is wanted. It returns the indexes of kept records and their attrs.
func ReadAttrs(base string, keep func(map[string]string) bool) ([]int, []map[string]string, error) {
	f, err := os.Open(base + ".dbf")
	if err != nil {
		return nil, nil, err
	}
	defer f.Close()
	r := bufio.NewReaderSize(f, 1<<20)
	head := make([]byte, 32)
	if _, err := io.ReadFull(r, head); err != nil {
		return nil, nil, err
	}
	count := int(binary.LittleEndian.Uint32(head[4:8]))
	headerLen := int(binary.LittleEndian.Uint16(head[8:10]))
	recLen := int(binary.LittleEndian.Uint16(head[10:12]))
	type field struct {
		name string
		len  int
	}
	var fields []field
	read := 32
	for {
		b := make([]byte, 32)
		if _, err := io.ReadFull(r, b[:1]); err != nil {
			return nil, nil, err
		}
		read++
		if b[0] == 0x0D {
			break
		}
		if _, err := io.ReadFull(r, b[1:]); err != nil {
			return nil, nil, err
		}
		read += 31
		name := strings.TrimRight(string(b[:11]), "\x00")
		fields = append(fields, field{name, int(b[16])})
	}
	if _, err := r.Discard(headerLen - read); err != nil {
		return nil, nil, err
	}
	var idx []int
	var attrs []map[string]string
	rec := make([]byte, recLen)
	for i := 0; i < count; i++ {
		if _, err := io.ReadFull(r, rec); err != nil {
			return nil, nil, fmt.Errorf("dbf record %d: %w", i, err)
		}
		if rec[0] == '*' {
			continue
		}
		m := make(map[string]string, len(fields))
		pos := 1
		for _, fl := range fields {
			m[fl.name] = strings.TrimSpace(string(rec[pos : pos+fl.len]))
			pos += fl.len
		}
		if keep(m) {
			idx = append(idx, i)
			attrs = append(attrs, m)
		}
	}
	return idx, attrs, nil
}

// ReadShapes reads the polygons for the given record indexes (in order).
func ReadShapes(base string, idx []int) ([][]Ring, error) {
	shx, err := os.ReadFile(base + ".shx")
	if err != nil {
		return nil, err
	}
	f, err := os.Open(base + ".shp")
	if err != nil {
		return nil, err
	}
	defer f.Close()
	out := make([][]Ring, len(idx))
	for k, i := range idx {
		p := 100 + 8*i
		if p+8 > len(shx) {
			return nil, fmt.Errorf("shx: record %d out of range", i)
		}
		off := int64(binary.BigEndian.Uint32(shx[p:])) * 2
		clen := int64(binary.BigEndian.Uint32(shx[p+4:])) * 2
		buf := make([]byte, clen)
		if _, err := f.ReadAt(buf, off+8); err != nil {
			return nil, fmt.Errorf("shp record %d: %w", i, err)
		}
		rings, err := parsePolygon(buf)
		if err != nil {
			return nil, fmt.Errorf("shp record %d: %w", i, err)
		}
		out[k] = rings
	}
	return out, nil
}

func parsePolygon(b []byte) ([]Ring, error) {
	if len(b) < 44 {
		if len(b) >= 4 && binary.LittleEndian.Uint32(b) == 0 {
			return nil, nil // null shape
		}
		return nil, errors.New("short polygon")
	}
	if t := binary.LittleEndian.Uint32(b); t != 5 {
		return nil, fmt.Errorf("shape type %d", t)
	}
	np := int(binary.LittleEndian.Uint32(b[36:]))
	npt := int(binary.LittleEndian.Uint32(b[40:]))
	if len(b) < 44+4*np+16*npt {
		return nil, errors.New("truncated polygon")
	}
	parts := make([]int, np+1)
	for i := 0; i < np; i++ {
		parts[i] = int(binary.LittleEndian.Uint32(b[44+4*i:]))
	}
	parts[np] = npt
	base := 44 + 4*np
	rings := make([]Ring, 0, np)
	for i := 0; i < np; i++ {
		ring := make(Ring, 0, parts[i+1]-parts[i])
		for j := parts[i]; j < parts[i+1]; j++ {
			o := base + 16*j
			ring = append(ring, Point{
				math.Float64frombits(binary.LittleEndian.Uint64(b[o:])),
				math.Float64frombits(binary.LittleEndian.Uint64(b[o+8:])),
			})
		}
		if len(ring) >= 4 {
			rings = append(rings, ring)
		}
	}
	return rings, nil
}
