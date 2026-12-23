import { expect, it } from "vitest";
import wachau from "../../public/data/wachau.geojson?raw";
import kamptal from "../../public/data/kamptal.geojson?raw";
import kremstal from "../../public/data/kremstal.geojson?raw";
import austria from "../../public/data/austria.geojson?raw";
import wachauRieden from "../../public/data/wachau-rieden.geojson?raw";
import kamptalRieden from "../../public/data/kamptal-rieden.geojson?raw";
import kremstalRieden from "../../public/data/kremstal-rieden.geojson?raw";
import niederoesterreichRieden from "../../public/data/niederoesterreich-rieden.geojson?raw";
import burgenlandRieden from "../../public/data/burgenland-rieden.geojson?raw";
import noeUnits from "../../../content/origin-units/niederoesterreich.json";
import bgldUnits from "../../../content/origin-units/burgenland.json";
import { chooseMapHit, type MapFeature } from "../map/pickHit";
import { selectionSources } from "../map/selection";
import { EMPTY_PICK } from "../map/style";
import { ORIGIN_CATALOG, ORIGINS, expandUnits, isLazyUnit, loadOriginUnit, originUnit, type LazyUnits } from "../origins";
import { SOURCE_COLORS } from "../map/cartography";
import { geographicalBoundaries, regionBoundaries } from "../map/regionBoundaryLayers";
import type { RegionConfig } from "../regions";
import type { BBox } from "../tree";
import { AUSTRIA_REGIONS } from "./austria";

interface Feature { geometry: { type: string }; properties: { id: string; origin_id: string; name: string; label: string; color?: string; fill_opacity?: number; approx: boolean; bbox: number[] } }
const files = { wachau, kamptal, kremstal, austria };
const ids = Object.keys(files) as (keyof typeof files)[];
const rows = (id: keyof typeof files) => JSON.parse(files[id]).features as Feature[];

it.each(ids)("joins every %s polygon and label to its catalogue entry, inside the camera and basemap bounds", id => {
  const region = AUSTRIA_REGIONS[id];
  const origins = ORIGIN_CATALOG.origins.filter(o => o.region_id === id);
  const areas = rows(id).filter(f => f.geometry.type !== "Point").map(f => f.properties);
  expect(areas.map(a => [a.id, a.name, a.bbox])).toEqual(origins.map(o => [o.id, o.name, o.boundary?.bbox]));
  expect(rows(id).filter(f => f.geometry.type === "Point").map(f => f.properties.label)).toEqual(areas.map(a => a.name));
  for (const area of areas) {
    expect(area).toMatchObject({ origin_id: area.id, label: "", approx: true });
    for (const box of [region.box, region.planBackground!.bounds, region.satelliteBackground!.bounds]) {
      expect(box[0] <= area.bbox[0] && box[1] <= area.bbox[1] && box[2] >= area.bbox[2] && box[3] >= area.bbox[3], area.id).toBe(true);
    }
  }
  expect(region.boundary).toMatchObject({ url: `/data/${id}.geojson`, approx: true, byOrigin: id === "austria" });
});

it("fills the specific regions in their legend colour and only outlines the state-wide ones", () => {
  const { items } = AUSTRIA_REGIONS.austria.areaLegend;
  const areas = rows("austria").filter(f => f.geometry.type !== "Point").map(f => f.properties);
  const filled = areas.filter(a => a.color);
  expect(filled.map(a => [SOURCE_COLORS[a.color!], a.name]).sort()).toEqual(items.slice(0, -1).map(i => [...i]).sort());
  for (const a of areas.filter(a => !a.color)) expect(a.fill_opacity, a.id).toBe(0);
  for (const id of ["wachau", "kamptal", "kremstal"] as const) {
    expect(SOURCE_COLORS[rows(id)[0].properties.color!]).toBe(AUSTRIA_REGIONS[id].areaLegend.items[0][0]);
  }
});

it("covers every growing area of the wine-growing east with relief", () => {
  const [w, s, e, n] = AUSTRIA_REGIONS.austria.elevation!.bounds;
  for (const id of ids) for (const { properties: p } of rows(id)) {
    if (!p.color) continue;
    expect(w <= p.bbox[0] && s <= p.bbox[1] && e >= p.bbox[2] && n >= p.bbox[3], p.id).toBe(true);
  }
});

it("draws the outlines dashed and hides them before vineyard zooms", () => {
  const { layers } = regionBoundaries(Object.values(AUSTRIA_REGIONS), true);
  for (const id of ids) {
    expect(layers.find(l => l.id === `${id}-boundary-outline`)).toMatchObject({ maxzoom: 12, paint: { "line-dasharray": [3, 2] } });
  }
});

const registers = { wachau: wachauRieden, kamptal: kamptalRieden, kremstal: kremstalRieden, niederoesterreich: niederoesterreichRieden, burgenland: burgenlandRieden };
interface Riede { geometry: { type: string; coordinates: unknown }; properties: { id: string; origin_id: string; name: string; parent?: string; color?: string; approx: boolean } }
const riedenOf = (id: keyof typeof registers) => JSON.parse(registers[id]).features as Riede[];
function extent(c: unknown, b: BBox = [180, 90, -180, -90]): BBox {
  const l = c as unknown[];
  if (typeof l[0] === "number") { const [x, y] = l as number[]; return [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
  return l.reduce<BBox>((all, part) => extent(part, all), b);
}

it.each([["wachau", 181, "wachau"], ["kamptal", 208, "kamptal"], ["kremstal", 216, "kremstal"], ["niederoesterreich", 2609, "austria"], ["burgenland", 1315, "austria"]] as const)(
  "draws every named Riede of %s once, inside the camera and relief bounds", (id, count, owner) => {
    const all = riedenOf(id), areas = all.filter(f => f.geometry.type !== "Point");
    expect(all).toHaveLength(count * 2);
    expect(new Set(areas.map(f => f.properties.id)).size).toBe(count);
    const { box, elevation } = AUSTRIA_REGIONS[owner] as RegionConfig;
    for (const { geometry, properties: p } of areas) {
      const b = extent(geometry.coordinates);
      for (const o of [box, elevation!.bounds]) expect(o[0] <= b[0] && o[1] <= b[1] && o[2] >= b[2] && o[3] >= b[3], p.id).toBe(true);
      expect(p.name, p.id).not.toMatch(/ohne Riednamen|Riedname/);
      expect(p.approx, p.id).toBe(false);
    }
  });

it("colours each Lower Austrian Riede like its growing area in the legend", () => {
  const legend = new Map(AUSTRIA_REGIONS.austria.geographicalBoundaries!.legend.items.map(([color, name]) => [name, color]));
  const names = new Map(ORIGIN_CATALOG.origins.map(o => [o.id, o.name]));
  const drawn = new Set<string>();
  for (const id of ["wachau", "kamptal", "kremstal", "niederoesterreich"] as const) for (const { properties: p } of riedenOf(id)) {
    if (!p.color) { expect(p.origin_id, p.id).toBe("niederoesterreich"); continue; }
    const name = names.get(p.origin_id)!;
    expect(SOURCE_COLORS[p.color], p.id).toBe(legend.get(name));
    drawn.add(name);
  }
  expect(drawn).toEqual(new Set(legend.keys()));
  expect(riedenOf("burgenland").every(f => f.properties.origin_id === "burgenland" && !f.properties.color)).toBe(true);
});

it("bundles only the Rieden of the three named regions", () => {
  const listed = ORIGIN_CATALOG.units.filter(u => u.kind === "Ried");
  const drawn = (["wachau", "kamptal", "kremstal"] as const).flatMap(id => riedenOf(id).filter(f => f.geometry.type !== "Point"));
  expect(new Map(listed.map(u => [u.id, u.origin_id]))).toEqual(new Map(drawn.map(f => [f.properties.id, f.properties.origin_id])));
  expect(new Set(listed.map(u => `${u.origin_id} ${u.name}`)).size).toBe(listed.length);
  for (const f of drawn) expect(listed.find(u => u.id === f.properties.id)!.boundary!.bbox, f.properties.id).toEqual(extent(f.geometry.coordinates));
});

const lazy = { niederoesterreich: noeUnits, burgenland: bgldUnits };
it.each(["niederoesterreich", "burgenland"] as const)("lists every drawn Riede of %s in its own file, with the drawn facts", id => {
  const units = new Map(expandUnits(lazy[id] as unknown as LazyUnits).map(u => [u.id, u]));
  const drawn = riedenOf(id).filter(f => f.geometry.type !== "Point");
  expect([...units.keys()].sort()).toEqual(drawn.map(f => f.properties.id).sort());
  for (const { geometry, properties: p } of drawn) {
    const u = units.get(p.id)!;
    expect(u.name === p.name || u.name.startsWith(p.name + " ("), p.id).toBe(true);
    expect(u, p.id).toMatchObject({ kind: "Ried", origin_id: p.origin_id, boundary: { url: `/data/${id}-rieden.geojson`, approx: false } });
    expect(u.boundary!.bbox, p.id).toEqual(extent(geometry.coordinates));
    expect(ORIGINS[u.origin_id].units_status).toBe("partial");
  }
});

it("gives every Riede an id of its own", () => {
  const all = [...ORIGIN_CATALOG.units, ...expandUnits(noeUnits as unknown as LazyUnits), ...expandUnits(bgldUnits as unknown as LazyUnits)].map(u => u.id);
  expect(new Set(all).size).toBe(all.length);
});

it("loads a register on first use and keeps it", async () => {
  for (const [id, name, other] of [["at-ried-b300010200", "Blumenstängl", "at-ried-10108-sand"], ["at-ried-10108-sand", "Sand (Etzmannsdorf bei Straning)", ""]]) {
    expect(originUnit(id)).toBeUndefined();
    expect(isLazyUnit(id)).toBe(true);
    expect(await loadOriginUnit(id)).toMatchObject({ id, name });
    expect(originUnit(id)).toBeDefined();
    expect(isLazyUnit(id)).toBe(false);
    if (other) expect(originUnit(other)).toBeUndefined();
  }
  expect(await loadOriginUnit("at-ried-b000000000")).toBeUndefined();
  expect(isLazyUnit("barolo-mga-cannubi")).toBe(false);
});

function inside([x, y]: number[], g: Riede["geometry"]) {
  const polygons = (g.type === "Polygon" ? [g.coordinates] : g.coordinates) as number[][][][];
  return polygons.some(rings => rings.reduce((odd, ring) => ring.reduce((o, [x1, y1], i) => {
    const [x2, y2] = ring[(i + 1) % ring.length];
    return (y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1 ? !o : o;
  }, odd), false));
}
it.each(["niederoesterreich", "burgenland"] as const)("picks each Riede of %s by its name, and by its area unless a Subriede lies there", id => {
  const layer = { id: `${id}-rieden-geography-fill` }, label = { id: `${id}-rieden-geography-label` };
  const all = riedenOf(id), areas = all.filter(f => f.geometry.type !== "Point").map(f => ({ ...f, box: extent(f.geometry.coordinates) })).reverse(); // the last one drawn is on top
  const missed: string[] = [];
  for (const { geometry, properties } of all.filter(f => f.geometry.type === "Point")) {
    const [x, y] = geometry.coordinates as number[];
    const under = areas.filter(({ box: b, geometry: g }) => b[0] <= x && x <= b[2] && b[1] <= y && y <= b[3] && inside([x, y], g)).map(f => ({ layer, properties: f.properties }));
    const pick = (features: MapFeature[]) => chooseMapHit(features, { geoLayers: [layer.id, label.id], municipalLayers: [], regionLayers: [], zoom: 14, entryName: () => undefined, placeName: () => undefined })?.id;
    const top = pick(under);
    if (top !== properties.id && under[0]?.properties.parent !== properties.name) missed.push(`${properties.id} -> ${top}`);
    expect(pick([{ layer: label, properties }, ...under])).toBe(properties.id);
  }
  expect(missed).toEqual([]);
});

it("outlines a selected Riede of either register", () => {
  const sources = selectionSources(null, { ...EMPTY_PICK, geography: ["at-ried-b300010200"] }).map(s => s.source);
  expect(sources).toEqual(expect.arrayContaining(["niederoesterreich-rieden", "burgenland-rieden"]));
});

it("loads each register as its own file", () => {
  const { sources, layers } = geographicalBoundaries(Object.values(AUSTRIA_REGIONS), true);
  expect(Object.keys(sources).sort()).toEqual(Object.keys(registers).map(id => `${id}-rieden`).sort());
  for (const id of Object.keys(registers)) expect(layers.find(l => l.id === `${id}-rieden-geography-fill`)?.minzoom).toBe(10);
});
