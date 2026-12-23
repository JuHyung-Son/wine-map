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

const altoAdigeImagery = "it-alto-adige-imagery"

// LINZ Basemaps needs a registered key on public sites. Without LINZ_BASEMAPS_KEY
// the relay answers with the world imagery tile instead.
const nzImagery = "nz-imagery"

var mapProviders = map[string]mapProvider{
	// it-toscana-imagery stays PNG: outside the region it is transparent, and JPEG would paint white over the overview (checked 2026-12-22).
	"italy-plan":          {osmHost, "", "", "image/png", 19, [4]float64{6.6, 35.4, 18.6, 47.2}},
	"germany-plan":        {osmHost, "", "", "image/png", 19, [4]float64{6.2, 47.4, 15.1, 52.6}},
	"austria-plan":        {osmHost, "", "", "image/png", 19, [4]float64{9.3, 46.2, 17.4, 49.2}},
	"pt-plan":             {osmHost, "", "", "image/png", 19, [4]float64{-31.4, 32.4, -6.1, 42.2}},
	"south-america-plan":  {osmHost, "", "", "image/png", 19, [4]float64{-110, -47, -61, -21}},
	"au-plan":             {osmHost, "", "", "image/png", 19, [4]float64{112.5, -45, 152.5, -13.5}},
	"nz-plan":             {osmHost, "", "", "image/png", 19, [4]float64{165, -48, 179.9, -33.5}},
	"za-plan":             {osmHost, "", "", "image/png", 19, [4]float64{15, -36, 34, -21}},
	nzImagery:             {"https://basemaps.linz.govt.nz", "/v1/tiles/aerial/WebMercatorQuad", "", "image/webp", 19, [4]float64{165, -48, 179.9, -33.5}},
	"it-piemonte-imagery": {"https://geomap.reteunitaria.piemonte.it", "/mapproxy/service", "rp_ortofoto_2010", "image/jpeg", 18, [4]float64{7.5, 44.2, 8.6, 45.1}},
	"it-toscana-imagery":  {"https://www502.regione.toscana.it", "/ows_ofc/com.rt.wms.RTmap/wms?map=owsofc_rt", "rt_ofc.5k21.32bit", "image/png", 19, [4]float64{10.3, 42.9, 12.0, 44.1}},
	// MapProxy "mixed" tiles: JPEG inside the province, transparent PNG at and beyond its border (checked 2026-12-23).
	altoAdigeImagery: {"https://geoservices.buergernetz.bz.it", "/mapproxy/root/wmts/p_bz-Orthoimagery:Aerial-2023-RGB/EPSG_3857", "", "image/png", 19, [4]float64{10.35, 46.17, 12.53, 47.15}},
	// basemap.at paints everything outside Austria white; see clearOutside.
	"at-imagery":   {"https://mapsneu.wien.gv.at", "/basemap/bmaporthofoto30cm/normal/google3857", "", "image/jpeg", 19, [4]float64{9.5, 46.35, 17.2, 49.05}},
	"world":        {"https://services.arcgisonline.com", "/ArcGIS/rest/services/World_Imagery/MapServer/tile", "", "image/jpeg", 19, [4]float64{-180, -90, 180, 90}},
	"us-imagery":   {"https://basemap.nationalmap.gov", "/arcgis/rest/services/USGSImageryOnly/MapServer/tile", "", "image/jpeg", 16, [4]float64{-126, 24, -66, 50}},
	"us-topo":      {"https://basemap.nationalmap.gov", "/arcgis/rest/services/USGSTopo/MapServer/tile", "", "image/jpeg", 16, [4]float64{-126, 24, -66, 50}},
	"es-imagery":   {"https://www.ign.es", "/wmts/pnoa-ma", "OI.OrthoimageCoverage", "image/jpeg", 19, [4]float64{-9.3, 41.3, -1.5, 43.4}},
	"es-plan":      {"https://www.ign.es", "/wmts/ign-base", "IGNBaseTodo", "image/jpeg", 19, [4]float64{-4.6, 41.3, -1.5, 42.9}},
	"galicia-plan": {"https://www.ign.es", "/wmts/ign-base", "IGNBaseTodo", "image/jpeg", 19, galiciaView},
	// ICGC advertises JPEG only on WMS; its WMTS rejects FORMAT=image/jpeg (checked 2026-12-22).
	"cat-imagery": {"https://geoserveis.icgc.cat", "/servei/catalunya/mapa-base/wms", "orto", "image/jpeg", 18, [4]float64{0.15, 40.4, 3.4, 42.9}},
	"cat-plan":    {"https://geoserveis.icgc.cat", "/servei/catalunya/mapa-base/wms", "topografic", "image/png", 18, [4]float64{0.15, 40.4, 3.4, 42.9}},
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
	ys := r.PathValue("y")
	if provider.ctype == "image/jpeg" {
		ys = strings.TrimSuffix(ys, ".jpg")
	}
	y, ey := strconv.Atoi(ys)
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
	if osm || id == altoAdigeImagery {
		path = fmt.Sprintf("%s/%d/%d/%d.png", provider.path, z, x, y)
	}
	secret := ""
	if id == nzImagery {
		if p.linzKey == "" {
			p.serve(func(*http.Request) (resource, bool) { return worldTile{z, x, y}.resource(), true })(w, r)
			return
		}
		path = fmt.Sprintf("%s/%d/%d/%d.webp", provider.path, z, x, y)
		secret = "?api=" + url.QueryEscape(p.linzKey)
	}
	var convert func([]byte) []byte
	if id == "at-imagery" {
		path += ".jpeg"
		convert = clearOutside
	}
	if strings.HasPrefix(provider.path, "/wmts/") {
		q := url.Values{
			"SERVICE": {"WMTS"}, "REQUEST": {"GetTile"}, "VERSION": {"1.0.0"},
			"LAYER": {provider.layer}, "STYLE": {"default"}, "FORMAT": {provider.ctype},
			"TILEMATRIXSET": {"GoogleMapsCompatible"}, "TILEMATRIX": {strconv.Itoa(z)},
			"TILECOL": {strconv.Itoa(x)}, "TILEROW": {strconv.Itoa(y)},
		}
		path = provider.path + "?" + q.Encode()
		id += "-wmts" // Do not serve cached WMS PNGs as JPEG.
	} else if provider.layer != "" {
		const halfWorld = 20037508.342789244
		step := 2 * halfWorld / n
		bbox := fmt.Sprintf("%.9f,%.9f,%.9f,%.9f", -halfWorld+float64(x)*step, halfWorld-float64(y+1)*step, -halfWorld+float64(x+1)*step, halfWorld-float64(y)*step)
		q := url.Values{"SERVICE": {"WMS"}, "VERSION": {"1.1.1"}, "REQUEST": {"GetMap"}, "LAYERS": {provider.layer}, "STYLES": {""}, "FORMAT": {provider.ctype}, "SRS": {"EPSG:3857"}, "BBOX": {bbox}, "WIDTH": {"256"}, "HEIGHT": {"256"}}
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
		if provider.ctype == "image/jpeg" {
			id += "-jpeg" // Do not serve cached WMS PNGs as JPEG.
		}
	}
	p.serve(func(r *http.Request) (resource, bool) {
		if id == "world" {
			return worldTile{z, x, y}.resource(), true
		}
		referer := ""
		if osm {
			// OSM needs the actual web origin, not private page paths or query strings.
			if u, err := url.Parse(r.Referer()); err == nil && (u.Scheme == "https" || u.Scheme == "http") && u.Host != "" {
				referer = u.Scheme + "://" + u.Host + "/"
			}
		}
		return resource{referer: referer, key: fmt.Sprintf("maps/%s/%d/%d/%d", id, z, x, y), host: provider.host, upstream: path, secret: secret, ctype: provider.ctype, convert: convert, mixed: id == altoAdigeImagery, maxAge: 30 * 86400}, true
	})(w, r)
}
