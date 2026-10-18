// Package tiles writes PMTiles v3 archives and holds the Web Mercator helpers
// shared by the vector and terrain builders.
package tiles

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"sort"

	"github.com/protomaps/go-pmtiles/pmtiles"
)

// LonLatToWorld maps degrees to normalised Web Mercator [0,1] (y down).
func LonLatToWorld(lon, lat float64) (float64, float64) {
	x := (lon + 180) / 360
	s := math.Sin(lat * math.Pi / 180)
	y := 0.5 - math.Log((1+s)/(1-s))/(4*math.Pi)
	return x, y
}

// WorldToLonLat is the inverse of LonLatToWorld.
func WorldToLonLat(x, y float64) (float64, float64) {
	lon := x*360 - 180
	lat := math.Atan(math.Sinh(math.Pi*(1-2*y))) * 180 / math.Pi
	return lon, lat
}

// Tile is a z/x/y address.
type Tile struct {
	Z    uint8
	X, Y uint32
}

// Range returns the tiles at zoom z covering a lon/lat box.
func Range(z uint8, minLon, minLat, maxLon, maxLat float64) (x0, y0, x1, y1 uint32) {
	n := float64(uint32(1) << z)
	wx0, wy0 := LonLatToWorld(minLon, maxLat)
	wx1, wy1 := LonLatToWorld(maxLon, minLat)
	clamp := func(v float64) uint32 {
		if v < 0 {
			return 0
		}
		if v > n-1 {
			return uint32(n - 1)
		}
		return uint32(v)
	}
	return clamp(wx0 * n), clamp(wy0 * n), clamp(wx1 * n), clamp(wy1 * n)
}

// Writer collects tiles and writes a PMTiles archive. Identical tile
// contents are stored once.
type Writer struct {
	TileType    pmtiles.TileType
	Compression pmtiles.Compression
	MinZoom     uint8
	MaxZoom     uint8
	Bounds      [4]float64 // minLon, minLat, maxLon, maxLat
	Center      [3]float64 // lon, lat, zoom
	Metadata    map[string]interface{}

	tmp     *os.File
	tmpLen  uint64
	entries []pmtiles.EntryV3
	seen    map[[32]byte]pmtiles.EntryV3
}

// NewWriter creates a writer spooling tile data to a temporary file.
func NewWriter(tmpDir string, tt pmtiles.TileType, c pmtiles.Compression) (*Writer, error) {
	f, err := os.CreateTemp(tmpDir, "tiles-*.bin")
	if err != nil {
		return nil, err
	}
	return &Writer{TileType: tt, Compression: c, tmp: f, seen: map[[32]byte]pmtiles.EntryV3{}, MinZoom: 255}, nil
}

// Add stores one tile (data already compressed per Compression).
func (w *Writer) Add(t Tile, data []byte) error {
	if len(data) == 0 {
		return nil
	}
	if t.Z < w.MinZoom {
		w.MinZoom = t.Z
	}
	if t.Z > w.MaxZoom {
		w.MaxZoom = t.Z
	}
	id := pmtiles.ZxyToID(t.Z, t.X, t.Y)
	h := sha256.Sum256(data)
	if e, ok := w.seen[h]; ok {
		w.entries = append(w.entries, pmtiles.EntryV3{TileID: id, Offset: e.Offset, Length: e.Length, RunLength: 1})
		return nil
	}
	if _, err := w.tmp.Write(data); err != nil {
		return err
	}
	e := pmtiles.EntryV3{TileID: id, Offset: w.tmpLen, Length: uint32(len(data)), RunLength: 1}
	w.tmpLen += uint64(len(data))
	w.seen[h] = e
	w.entries = append(w.entries, e)
	return nil
}

// Count returns the number of tiles added.
func (w *Writer) Count() int { return len(w.entries) }

// Finish writes the archive to path and removes the spool file.
func (w *Writer) Finish(path string) error {
	defer os.Remove(w.tmp.Name())
	defer w.tmp.Close()
	if len(w.entries) == 0 {
		return fmt.Errorf("no tiles for %s", path)
	}
	sort.Slice(w.entries, func(i, j int) bool { return w.entries[i].TileID < w.entries[j].TileID })
	// Run-length merge consecutive ids pointing at the same data.
	merged := []pmtiles.EntryV3{w.entries[0]}
	for _, e := range w.entries[1:] {
		last := &merged[len(merged)-1]
		if e.TileID == last.TileID+uint64(last.RunLength) && e.Offset == last.Offset && e.Length == last.Length {
			last.RunLength++
			continue
		}
		merged = append(merged, e)
	}
	root, leaves, _ := pmtiles.BuildDirectories(merged, 16384-pmtiles.HeaderV3LenBytes, pmtiles.Gzip)
	meta := w.Metadata
	if meta == nil {
		meta = map[string]interface{}{}
	}
	metaBytes, err := pmtiles.SerializeMetadata(meta, pmtiles.Gzip)
	if err != nil {
		return err
	}
	h := pmtiles.HeaderV3{
		SpecVersion:         3,
		RootOffset:          pmtiles.HeaderV3LenBytes,
		RootLength:          uint64(len(root)),
		Clustered:           false,
		InternalCompression: pmtiles.Gzip,
		TileCompression:     w.Compression,
		TileType:            w.TileType,
		MinZoom:             w.MinZoom,
		MaxZoom:             w.MaxZoom,
		MinLonE7:            int32(w.Bounds[0] * 1e7),
		MinLatE7:            int32(w.Bounds[1] * 1e7),
		MaxLonE7:            int32(w.Bounds[2] * 1e7),
		MaxLatE7:            int32(w.Bounds[3] * 1e7),
		CenterLonE7:         int32(w.Center[0] * 1e7),
		CenterLatE7:         int32(w.Center[1] * 1e7),
		CenterZoom:          uint8(w.Center[2]),
		AddressedTilesCount: uint64(len(w.entries)),
		TileEntriesCount:    uint64(len(merged)),
		TileContentsCount:   uint64(len(w.seen)),
	}
	h.MetadataOffset = h.RootOffset + h.RootLength
	h.MetadataLength = uint64(len(metaBytes))
	h.LeafDirectoryOffset = h.MetadataOffset + h.MetadataLength
	h.LeafDirectoryLength = uint64(len(leaves))
	h.TileDataOffset = h.LeafDirectoryOffset + h.LeafDirectoryLength
	h.TileDataLength = w.tmpLen

	out, err := os.Create(path)
	if err != nil {
		return err
	}
	bw := bufio.NewWriterSize(out, 4<<20)
	for _, part := range [][]byte{pmtiles.SerializeHeader(h), root, metaBytes, leaves} {
		if _, err := bw.Write(part); err != nil {
			out.Close()
			return err
		}
	}
	if _, err := w.tmp.Seek(0, 0); err != nil {
		out.Close()
		return err
	}
	if _, err := bufio.NewReader(w.tmp).WriteTo(bw); err != nil {
		out.Close()
		return err
	}
	if err := bw.Flush(); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

// MustJSON is a small helper for metadata values.
func MustJSON(v interface{}) json.RawMessage {
	b, _ := json.Marshal(v)
	return bytes.TrimSpace(b)
}
