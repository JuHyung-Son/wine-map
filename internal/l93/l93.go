// Package l93 converts between Lambert-93 (EPSG:2154) and geographic
// coordinates on RGF93, which is treated as equal to WGS84 (sub-metre
// difference). Formulas follow IGN notes ALG0001/ALG0002/ALG0004.
package l93

import "math"

const (
	e   = 0.08181919104281579 // GRS80 first eccentricity
	n   = 0.7256077650532670
	c   = 11754255.426096
	xs  = 700000.0
	ys  = 12655612.049876
	lon = 3.0 * math.Pi / 180
)

// ToLonLat converts Lambert-93 metres to degrees.
func ToLonLat(x, y float64) (float64, float64) {
	dx, dy := x-xs, ys-y
	r := math.Hypot(dx, dy)
	gamma := math.Atan2(dx, dy)
	lambda := lon + gamma/n
	latIso := -math.Log(r/c) / n
	phi := 2*math.Atan(math.Exp(latIso)) - math.Pi/2
	for i := 0; i < 20; i++ {
		s := e * math.Sin(phi)
		next := 2*math.Atan(math.Pow((1+s)/(1-s), e/2)*math.Exp(latIso)) - math.Pi/2
		if math.Abs(next-phi) < 1e-12 {
			phi = next
			break
		}
		phi = next
	}
	return lambda * 180 / math.Pi, phi * 180 / math.Pi
}

// FromLonLat converts degrees to Lambert-93 metres.
func FromLonLat(lonDeg, latDeg float64) (float64, float64) {
	phi := latDeg * math.Pi / 180
	s := e * math.Sin(phi)
	latIso := math.Log(math.Tan(math.Pi/4+phi/2) * math.Pow((1-s)/(1+s), e/2))
	r := c * math.Exp(-n*latIso)
	gamma := n * (lonDeg*math.Pi/180 - lon)
	return xs + r*math.Sin(gamma), ys - r*math.Cos(gamma)
}

// Scale returns the point scale factor of the projection at a latitude, used
// to turn projected areas into ground areas (area scale = k*k).
func Scale(latDeg float64) float64 {
	phi := latDeg * math.Pi / 180
	s := e * math.Sin(phi)
	latIso := math.Log(math.Tan(math.Pi/4+phi/2) * math.Pow((1-s)/(1+s), e/2))
	r := c * math.Exp(-n*latIso)
	nu := 6378137.0 / math.Sqrt(1-s*s) // prime vertical radius
	return n * r / (nu * math.Cos(phi))
}
