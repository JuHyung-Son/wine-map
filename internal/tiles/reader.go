package tiles

import (
	"bytes"
	"fmt"
	"io"
	"os"

	"github.com/protomaps/go-pmtiles/pmtiles"
)

// Reader reads tiles from a local PMTiles archive with its directories held
// in memory.
type Reader struct {
	f      *os.File
	Header pmtiles.HeaderV3
	// entries holds the fully expanded leaf + root directory.
	entries []pmtiles.EntryV3
}

// OpenReader loads the header and all directories.
func OpenReader(path string) (*Reader, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	head := make([]byte, pmtiles.HeaderV3LenBytes)
	if _, err := io.ReadFull(f, head); err != nil {
		f.Close()
		return nil, err
	}
	h, err := pmtiles.DeserializeHeader(head)
	if err != nil {
		f.Close()
		return nil, err
	}
	r := &Reader{f: f, Header: h}
	err = pmtiles.IterateEntries(h, func(off, length uint64) ([]byte, error) {
		b := make([]byte, length)
		_, err := f.ReadAt(b, int64(off))
		return b, err
	}, func(e pmtiles.EntryV3) {
		r.entries = append(r.entries, e)
	})
	if err != nil {
		f.Close()
		return nil, err
	}
	return r, nil
}

// Close releases the file.
func (r *Reader) Close() error { return r.f.Close() }

// Get returns a tile's bytes or nil when absent.
func (r *Reader) Get(z uint8, x, y uint32) ([]byte, error) {
	e, ok := pmtiles.FindTile(r.entries, pmtiles.ZxyToID(z, x, y))
	if !ok {
		return nil, nil
	}
	b := make([]byte, e.Length)
	if _, err := r.f.ReadAt(b, int64(r.Header.TileDataOffset+e.Offset)); err != nil {
		return nil, fmt.Errorf("tile %d/%d/%d: %w", z, x, y, err)
	}
	return b, nil
}

// Each calls fn for every addressed tile id (run lengths expanded).
func (r *Reader) Each(fn func(t Tile, length uint32)) {
	for _, e := range r.entries {
		for i := uint32(0); i < e.RunLength; i++ {
			z, x, y := pmtiles.IDToZxy(e.TileID + uint64(i))
			fn(Tile{z, x, y}, e.Length)
		}
	}
}

// Metadata returns the decoded JSON metadata.
func (r *Reader) Metadata() (map[string]interface{}, error) {
	b := make([]byte, r.Header.MetadataLength)
	if _, err := r.f.ReadAt(b, int64(r.Header.MetadataOffset)); err != nil {
		return nil, err
	}
	return pmtiles.DeserializeMetadata(bytes.NewReader(b), r.Header.InternalCompression)
}
