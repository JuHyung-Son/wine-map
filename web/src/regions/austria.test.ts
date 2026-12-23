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
import { ORIGIN_CATALOG } from "../origins";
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

it("lists the Rieden of the three named regions in the catalogue, and no others", () => {
  const listed = ORIGIN_CATALOG.units.filter(u => u.kind === "Ried");
  const drawn = (["wachau", "kamptal", "kremstal"] as const).flatMap(id => riedenOf(id).filter(f => f.geometry.type !== "Point"));
  expect(new Map(listed.map(u => [u.id, u.origin_id]))).toEqual(new Map(drawn.map(f => [f.properties.id, f.properties.origin_id])));
  expect(new Set(listed.map(u => `${u.origin_id} ${u.name}`)).size).toBe(listed.length);
  for (const f of drawn) expect(listed.find(u => u.id === f.properties.id)!.boundary!.bbox, f.properties.id).toEqual(extent(f.geometry.coordinates));
});

it("loads each register as its own file", () => {
  const { sources, layers } = geographicalBoundaries(Object.values(AUSTRIA_REGIONS), true);
  expect(Object.keys(sources).sort()).toEqual(Object.keys(registers).map(id => `${id}-rieden`).sort());
  for (const id of Object.keys(registers)) expect(layers.find(l => l.id === `${id}-rieden-geography-fill`)?.minzoom).toBe(10);
});
