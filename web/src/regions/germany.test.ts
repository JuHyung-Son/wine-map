import { expect, it } from "vitest";
import { PALETTE, SOURCE_COLORS } from "../map/cartography";
import { regionBoundaries } from "../map/regionBoundaryLayers";
import { MAX_BOUNDS } from "../map/style";
import { ORIGIN_CATALOG } from "../origins";
import { REGION_LIST, regionGeographies, type RegionConfig } from "../regions";
import { regionCountry } from "../visitIntent";
import { GERMANY_REGIONS } from "./germany";

const files = import.meta.glob<string>("../../public/data/{mosel,pfalz,rheinhessen,nahe,ahr,rheingau,franken,baden}.geojson", { query: "?raw", import: "default", eager: true });
const leftovers = import.meta.glob("../../public/data/{*einzellage*,germany,mittelrhein}.geojson", { query: "?url" });
type Ring = [number, number][];
interface Row { geometry: { type: "Polygon" | "MultiPolygon" | "Point"; coordinates: unknown }; properties: { id: string; origin_id: string; name: string; kind: string; label: string; color: string; approx: boolean } }
const read = (url: string): Row[] => JSON.parse(files[`../../public${url}`]).features;
const list = Object.values(GERMANY_REGIONS) as RegionConfig[];
/** Generalised from the vineyard register; the other three are municipal outlines. */
const REGISTER = ["mosel", "pfalz", "rheinhessen", "nahe", "ahr"];
const polygons = (r: RegionConfig): Ring[][] => {
  const { type, coordinates } = read(r.boundary!.url)[0].geometry;
  return type === "Polygon" ? [coordinates as Ring[]] : coordinates as Ring[][];
};
const extent = (points: Ring) => [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))];
const inside = (a: readonly number[], b: readonly number[]) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];

it("offers the eight curated regions, no catch-all and no vineyard dump", () => {
  const german = REGION_LIST.filter(r => regionCountry(r.id) === "germany");
  expect(german.map(r => r.id)).toEqual(["mosel", "pfalz", "rheinhessen", "nahe", "ahr", "rheingau", "franken", "baden"]);
  expect(german.filter(r => r.catchAll)).toEqual([]);
  expect(german.flatMap(regionGeographies)).toEqual([]);
  const origins = ORIGIN_CATALOG.origins.filter(o => o.country === "DE").map(o => o.id);
  expect([...origins].sort()).toEqual(german.map(r => r.id).sort());
  expect(ORIGIN_CATALOG.units.filter(u => origins.includes(u.origin_id))).toEqual([]);
  expect(Object.keys(leftovers)).toEqual([]);
});

it.each(list)("draws $id once, named once, as the catalogue and the legend describe it", r => {
  const rows = read(r.boundary!.url);
  const approx = !REGISTER.includes(r.id);
  expect(rows.map(f => f.geometry.type === "Point")).toEqual([false, true]);
  const [, name] = r.areaLegend.items[0];
  expect(rows.map(f => f.properties.label)).toEqual(["", name]);
  for (const { properties } of rows) {
    expect(properties).toMatchObject({ id: r.id, origin_id: r.id, name, kind: "Anbaugebiet", approx });
    expect(SOURCE_COLORS[properties.color]).toBe(r.areaLegend.items[0][0]);
  }
  expect(!!r.boundary!.approx).toBe(approx);
  const box = extent(polygons(r).flat(2));
  expect(ORIGIN_CATALOG.origins.find(o => o.id === r.id)).toMatchObject({
    region_id: r.id, name, units_status: "not_collected", boundary: { url: r.boundary!.url, approx, bbox: box },
  });
});

it("keeps the register outlines whole: no holes and few parts", () => {
  for (const id of REGISTER) {
    const parts = polygons(list.find(r => r.id === id)!);
    expect(parts.filter(rings => rings.length > 1), id).toEqual([]);
    expect(parts.length, id).toBeLessThan(20);
  }
});

it("frames each outline within the camera and terrain limits", () => {
  for (const r of list) {
    const outside = polygons(r).filter(rings => !inside(extent(rings[0]), r.box));
    // Rheingau has a small part near Kassel, far from the Rhine.
    expect(outside.length, r.id).toBe(r.id === "rheingau" ? 1 : 0);
    expect(inside(r.box, MAX_BOUNDS) && inside(r.box, r.elevation!.bounds), r.id).toBe(true);
  }
});

it("draws the eight regions in one tone, each in its own palette colour", () => {
  const colors = list.map(r => r.boundary!.color);
  expect(new Set(colors).size).toBe(8);
  for (const color of colors) expect(Object.values(PALETTE)).toContain(color);
  const { layers } = regionBoundaries(list, true);
  const paint = (id: string, key: string) => (layers.find(l => l.id === id)!.paint as Record<string, unknown>)[key];
  for (const r of list) {
    expect(paint(`${r.id}-boundary-fill`, "fill-opacity")).toEqual(paint("mosel-boundary-fill", "fill-opacity"));
    expect(paint(`${r.id}-boundary-outline`, "line-width")).toEqual(paint("mosel-boundary-outline", "line-width"));
  }
});
