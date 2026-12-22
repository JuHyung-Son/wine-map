package ign

import (
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"image"
	"image/jpeg"
	"net/http"
)

type worldTile struct{ z, x, y int }

func (t worldTile) resource() resource {
	provider := mapProviders["world"]
	return resource{world: &t, host: provider.host, ctype: provider.ctype, maxAge: 30 * 86400,
		key:      fmt.Sprintf("maps/world/%d/%d/%d", t.z, t.x, t.y),
		upstream: fmt.Sprintf("%s/%d/%d/%d", provider.path, t.z, t.y, t.x)}
}

// Esri returns this "Map data not yet available" JPEG with HTTP 200.
// Size alone would reject some real photographs.
func worldPlaceholder(body []byte) bool {
	return len(body) == 2521 && fmt.Sprintf("%x", sha256.Sum256(body)) == "9eafd300d61393184a4abc1d458564cfd1cd9b6f9c4e9c74687045c0a0e5b858"
}

// Limit extra upstream work even over gaps. Siblings share the normal parent
// cache and in-flight request. Never return a placeholder on failure.
func (p *Proxy) overzoomWorld(ctx context.Context, res resource) ([]byte, int, string) {
	t := *res.world
	for d := 1; d <= 2 && d <= t.z; d++ {
		parent := worldTile{t.z - d, t.x >> d, t.y >> d}
		body, status, src := p.raw(ctx, parent.resource())
		if status != http.StatusOK {
			return nil, status, "error"
		}
		if worldPlaceholder(body) {
			continue
		}
		img, err := jpeg.Decode(bytes.NewReader(body))
		if err != nil || img.Bounds() != image.Rect(0, 0, 256, 256) {
			break
		}
		size := 256 >> d
		left, top := (t.x-(parent.x<<d))*size, (t.y-(parent.y<<d))*size
		dst := image.NewRGBA(img.Bounds())
		for y := 0; y < 256; y++ {
			for x := 0; x < 256; x++ {
				dst.Set(x, y, img.At(left+(x>>d), top+(y>>d)))
			}
		}
		var out bytes.Buffer
		if jpeg.Encode(&out, dst, &jpeg.Options{Quality: 90}) != nil {
			break
		}
		if src != "stale" {
			p.write(res.key, out.Bytes())
		}
		return out.Bytes(), http.StatusOK, "overzoom"
	}
	return nil, http.StatusBadGateway, "error"
}
