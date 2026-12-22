import { expect, it } from "vitest";
import raw from "../../content/us-avas.geojson?raw";
import { REGIONS, type RegionId } from "./regions";
import { US_REGIONS } from "./regions/us";
import { viewportRegion } from "./map/regionViewport";
import { avaLayers, MAX_BOUNDS } from "./map/style";
import { dissolveAVARegions } from "./map/avaGeometry";
import { setLocale, translate } from "./locale";

const data = JSON.parse(raw);
type Row = { properties: { id: string; name: string; region: RegionId; cfr: string; Within: string }; geometry: { coordinates: unknown } };
const rows: Row[] = data.features;
function extent(c: unknown, b = [180, 90, -180, -90]): number[] {
  const list = c as unknown[];
  if (typeof list[0] === "number") {
    const [x, y] = list as number[];
    return [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)];
  }
  return list.reduce<number[]>((all, part) => extent(part, all), b);
}

it("holds every AVA of the UC Davis dataset once, under a configured region", () => {
  expect(rows).toHaveLength(276);
  expect(new Set(rows.map(r => r.properties.cfr)).size).toBe(276);
  expect(data.provenance).toMatchObject({ license: "CC0-1.0", output_crs: "EPSG:4326" });
  for (const { properties: p } of rows) {
    expect(REGIONS[p.region].appellationKind, p.name).toBe("ava");
    expect(p.id).toBe("ava-" + p.cfr.replace(".", "-"));
  }
});

it("frames each named region's AVAs and keeps every AVA inside the camera limits", () => {
  for (const { properties: p, geometry } of rows) {
    const [w, s, e, n] = extent(geometry.coordinates);
    expect(w, p.name).toBeGreaterThan(MAX_BOUNDS[0]);
    expect(n, p.name).toBeLessThan(MAX_BOUNDS[3]);
    if (!(p.region in US_REGIONS) || p.region === "us-ava") continue;
    const box = REGIONS[p.region].box;
    expect(w >= box[0] && s >= box[1] && e <= box[2] && n <= box[3], p.name).toBe(true);
  }
  for (const r of Object.values(US_REGIONS)) {
    if (r.parentAVA) expect(rows.find(x => x.properties.id === r.parentAVA)?.properties.region).toBe(r.id);
  }
});

it("lets a named region take over from the national one as the camera moves", () => {
  expect(viewportRegion("us-ava", { lng: -122.4, lat: 38.45 }, 10)).toBe("napa");
  expect(viewportRegion("us-ava", { lng: -120.6, lat: 35.6 }, 10)).toBe("paso-robles");
  expect(viewportRegion("napa", { lng: -98.9, lat: 30.3 }, 10)).toBe("us-ava");
  expect(viewportRegion("us-ava", { lng: -98.9, lat: 30.3 }, 10)).toBe("us-ava");
  expect(viewportRegion("napa", { lng: -122.4, lat: 38.45 }, 10)).toBe("napa");
});

it("dissolves the national fill without losing a region and colours each one", () => {
  const parents = new Set(rows.flatMap(r => r.properties.Within.split(", ")));
  const features = data.features.map((f: Row) => ({ ...f, properties: { ...f.properties, broad: parents.has(f.properties.name) } }));
  const fills = dissolveAVARegions({ type: "FeatureCollection", features }).features;
  expect(new Set(fills.map(f => f.properties!.region))).toEqual(new Set(rows.map(r => r.properties.region)));
  const width = (id: string) => { const [w, , e] = extent(fills.find(f => f.properties!.region === id)!.geometry.coordinates); return e - w; };
  expect(width("walla-walla")).toBeGreaterThan(0.6); // the whole valley, not only The Rocks District
  expect(width("finger-lakes")).toBeGreaterThan(1.5);
  const paint = JSON.stringify(avaLayers(REGIONS.napa, true, []).find(l => l.id === "ava-region-fill")?.paint);
  for (const r of Object.values(US_REGIONS)) expect(paint).toContain(`"${r.id}","${r.avaColor}"`);
});

it("names the regions in every language", () => {
  for (const lang of ["en", "ja"] as const) {
    setLocale(lang, false);
    for (const r of Object.values(US_REGIONS)) expect(translate(r.name)).not.toMatch(/[가-힣]/);
  }
  setLocale("ko", false);
});
