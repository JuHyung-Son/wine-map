package server

import (
	"bytes"
	"compress/gzip"
	"fmt"
	"io"
	"testing"
)

func TestGzipResponses(t *testing.T) {
	for i := 0; i < 12; i++ {
		t.Run(fmt.Sprint(i), func(t *testing.T) {
			t.Parallel()
			payload := bytes.Repeat([]byte(fmt.Sprint(i)), 1000+i)
			compressed := gz(payload)
			reader, err := gzip.NewReader(bytes.NewReader(compressed))
			if err != nil {
				t.Fatal(err)
			}
			defer reader.Close()
			got, err := io.ReadAll(reader)
			if err != nil || !bytes.Equal(got, payload) {
				t.Fatalf("gzip roundtrip failed: %v", err)
			}
		})
	}
}
func BenchmarkGzipParcel(b *testing.B) {
	payload := bytes.Repeat([]byte(`{"id":"ribera-sigpac-test","region":"ribera","source":"sigpac"}`), 4)
	b.ReportAllocs()
	for b.Loop() {
		_ = gz(payload)
	}
}
