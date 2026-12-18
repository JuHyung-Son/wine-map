package ign

import (
	"fmt"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
)

// All origins and WMS parameters are server-owned; this is not an open proxy.
type mapProvider struct {
	host, path, layer, ctype string
	maxZoom                  int
	bounds                   [4]float64
}

// OpenStreetMap standard tiles: XYZ .png paths and an origin-only Referer.
const osmHost = "https://tile.openstreetmap.org"

// Cover the full portrait overview so the shaded relief doesn't end mid-screen.
var galiciaView = [4]float64{-9.7, 39.4, -5.8, 45.3}

var mapProviders = map[string]mapProvider{
	"italy-plan":          {osmHost, "", "", "image/png", 19, [4]float64{6.6, 35.4, 18.6, 47.2}},
	"au-plan":             {osmHost, "", "", "image/png", 19, [4]float64{112.5, -36.5, 129.5, -13.5}},
	"it-piemonte-imagery": {"https://geomap.reteunitaria.piemonte.it", "/mapproxy/service", "rp_ortofoto_2010", "image/png", 18, [4]float64{7.5, 44.2, 8.6, 45.1}},
	"it-toscana-imagery":  {"https://www502.regione.toscana.it", "/ows_ofc/com.rt.wms.RTmap/wms?map=owsofc_rt", "rt_ofc.5k21.32bit", "image/png", 19, [4]float64{10.5, 42.9, 12.0, 44.1}},
	"italy-terrain":       {"https://s3.amazonaws.com", "/elevation-tiles-prod/terrarium", "", "image/png", 15, [4]float64{6.6, 35.4, 18.6, 47.2}},
	"ribera-terrain":      {"https://s3.amazonaws.com", "/elevation-tiles-prod/terrarium", "", "image/png", 15, [4]float64{-4.6, 41.3, -2.9, 42}},
	"rioja-terrain":       {"https://s3.amazonaws.com", "/elevation-tiles-prod/terrarium", "", "image/png", 15, [4]float64{-3.3, 41.8, -1.5, 42.9}},
	"galicia-terrain":     {"https://s3.amazonaws.com", "/elevation-tiles-prod/terrarium", "", "image/png", 15, galiciaView},
	"world":               {"https://services.arcgisonline.com", "/ArcGIS/rest/services/World_Imagery/MapServer/tile", "", "image/jpeg", 19, [4]float64{-180, -90, 180, 90}},
	"us-imagery":          {"https://basemap.nationalmap.gov", "/arcgis/rest/services/USGSImageryOnly/MapServer/tile", "", "image/jpeg", 16, [4]float64{-126, 24, -66, 50}},
	"us-topo":             {"https://basemap.nationalmap.gov", "/arcgis/rest/services/USGSTopo/MapServer/tile", "", "image/jpeg", 16, [4]float64{-126, 24, -66, 50}},
	"es-imagery":          {"https://www.ign.es", "/wms-inspire/pnoa-ma", "OI.OrthoimageCoverage", "image/png", 19, [4]float64{-9.3, 41.3, -1.5, 43.4}},
	"es-plan":             {"https://www.ign.es", "/wms-inspire/ign-base", "IGNBaseTodo", "image/png", 19, [4]float64{-4.6, 41.3, -1.5, 42.9}},
	"galicia-plan":        {"https://www.ign.es", "/wms-inspire/ign-base", "IGNBaseTodo", "image/png", 19, galiciaView},
	"cat-imagery":         {"https://geoserveis.icgc.cat", "/servei/catalunya/mapa-base/wms", "orto", "image/png", 18, [4]float64{0.15, 40.4, 3.4, 42.9}},
	"cat-plan":            {"https://geoserveis.icgc.cat", "/servei/catalunya/mapa-base/wms", "topografic", "image/png", 18, [4]float64{0.15, 40.4, 3.4, 42.9}},
	"cat-terrain":         {"https://geoserveis.icgc.cat", "/servei/catalunya/contextmaps-terreny-5m-rgb/wmts", "", "image/png", 16, [4]float64{0.15, 40.4, 3.4, 42.9}},
}

func (p *Proxy) externalTile(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("provider")
	provider, ok := mapProviders[id]
	if !ok {
		http.NotFound(w, r)
		return
	}
	z, ez := strconv.Atoi(r.PathValue("z"))
	x, ex := strconv.Atoi(r.PathValue("x"))
	y, ey := strconv.Atoi(r.PathValue("y"))
	if ez != nil || ex != nil || ey != nil || z < 0 || z > provider.maxZoom || x < 0 || y < 0 || x >= 1<<z || y >= 1<<z {
		http.NotFound(w, r)
		return
	}
	n := float64(int(1) << z)
	lon := func(v int) float64 { return float64(v)/n*360 - 180 }
	lat := func(v int) float64 { return math.Atan(math.Sinh(math.Pi*(1-2*float64(v)/n))) * 180 / math.Pi }
	b := provider.bounds
	if lon(x+1) < b[0] || lon(x) > b[2] || lat(y) < b[1] || lat(y+1) > b[3] {
		http.NotFound(w, r)
		return
	}
	osm := provider.host == osmHost
	path := fmt.Sprintf("%s/%d/%d/%d", provider.path, z, y, x)
	if osm || strings.HasSuffix(id, "-terrain") {
		path = fmt.Sprintf("%s/%d/%d/%d.png", provider.path, z, x, y)
	}
	if provider.layer != "" {
		const halfWorld = 20037508.342789244
		step := 2 * halfWorld / n
		bbox := fmt.Sprintf("%.9f,%.9f,%.9f,%.9f", -halfWorld+float64(x)*step, halfWorld-float64(y+1)*step, -halfWorld+float64(x+1)*step, halfWorld-float64(y)*step)
		q := url.Values{"SERVICE": {"WMS"}, "VERSION": {"1.1.1"}, "REQUEST": {"GetMap"}, "LAYERS": {provider.layer}, "STYLES": {""}, "FORMAT": {"image/png"}, "SRS": {"EPSG:3857"}, "BBOX": {bbox}, "WIDTH": {"256"}, "HEIGHT": {"256"}}
		endpoint, err := url.Parse(provider.path)
		if err != nil {
			http.Error(w, "invalid map provider", http.StatusInternalServerError)
			return
		}
		for key, values := range endpoint.Query() {
			q[key] = values
		}
		endpoint.RawQuery = q.Encode()
		path = endpoint.String()
	}
	p.serve(func(r *http.Request) (resource, bool) {
		referer := ""
		if osm {
			// OSM needs the actual web origin, not private page paths or query strings.
			if u, err := url.Parse(r.Referer()); err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Host != "" {
				referer = u.Scheme + "://" + u.Host + "/"
			}
		}
		return resource{referer: referer, key: fmt.Sprintf("maps/%s/%d/%d/%d", id, z, x, y), host: provider.host, upstream: path, ctype: provider.ctype, maxAge: 86400}, true
	})(w, r)
}
