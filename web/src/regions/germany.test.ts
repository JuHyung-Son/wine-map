import { expect, it } from "vitest";
import { SOURCE_COLORS } from "../map/cartography";
import { MAX_BOUNDS } from "../map/style";
import { ORIGIN_CATALOG } from "../origins";
import type { RegionConfig } from "../regions";
import { GERMANY_REGIONS } from "./germany";

const files = import.meta.glob<string>("../../public/data/{mosel,pfalz,rheinhessen,nahe,ahr,mittelrhein,germany}*.geojson", { query: "?raw", import: "default", eager: true });
interface Row { geometry: { type: string; coordinates: unknown }; properties: { id: string; origin_id: string; name: string; label?: string; color?: string; bereich: string; approx: boolean } }
const read = (url: string): Row[] => JSON.parse(files[`../../public${url}`]).features;
const list = Object.values(GERMANY_REGIONS) as RegionConfig[];
const register = list.filter(r => r.geographicalBoundaries);
function extent(c: unknown, b = [180, 90, -180, -90]): number[] {
  const l = c as unknown[];
  if (typeof l[0] === "number") { const [x, y] = l as number[]; return [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
  return l.reduce<number[]>((all, part) => extent(part, all), b);
}
const inside = (a: readonly number[], b: readonly number[]) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];

it.each([["mosel", 455], ["pfalz", 322], ["rheinhessen", 412], ["nahe", 251], ["ahr", 38], ["mittelrhein", 95]] as const)(
  "draws every registered Einzellage of %s once, coloured by the Bereich in the legend", (id, count) => {
    const { geographicalBoundaries: g, box, elevation } = GERMANY_REGIONS[id] as RegionConfig;
    const rows = read(g!.url);
    const areas = rows.filter(f => f.geometry.type !== "Point");
    expect(areas).toHaveLength(count);
    expect(rows).toHaveLength(count * 2);
    expect(new Set(areas.map(f => f.properties.id)).size).toBe(count);
    const drawn = new Set(areas.map(f => `${SOURCE_COLORS[f.properties.color!]} Bereich ${f.properties.bereich}`));
    expect(drawn).toEqual(new Set(g!.legend.items.map(([color, label]) => `${color} ${label}`)));
    for (const f of areas) {
      const b = extent(f.geometry.coordinates);
      expect(inside(b, box) && inside(b, elevation!.bounds), f.properties.name).toBe(true);
    }
  });

it("keeps one outline per region, and marks only the municipal ones as approximate", () => {
  for (const r of register) {
    const rows = read(r.boundary!.url);
    expect(rows).toHaveLength(1);
    expect(rows[0].properties).toMatchObject({ id: r.id, approx: false });
    expect(r.boundary!.approx).toBeUndefined();
  }
  const others = read("/data/germany.geojson");
  const named = others.filter(f => f.geometry.type === "Point");
  expect(named.map(f => [SOURCE_COLORS[f.properties.color!], f.properties.label])).toEqual(GERMANY_REGIONS.germany.areaLegend.items);
  expect(others.every(f => f.properties.approx)).toBe(true);
  expect(GERMANY_REGIONS.germany.boundary.approx).toBe(true);
});

// These two need the handoff applied to content/origins.json and MAX_BOUNDS.
it("lists the same origins and Einzellagen in the catalogue as on the map", () => {
  for (const r of list) {
    const drawn = new Set(read(r.boundary!.url).map(f => f.properties.id));
    expect(new Set(ORIGIN_CATALOG.origins.filter(o => o.region_id === r.id).map(o => o.id))).toEqual(drawn);
  }
  for (const r of register) {
    const drawn = read(r.geographicalBoundaries!.url).map(f => f.properties.id);
    expect(new Set(ORIGIN_CATALOG.units.filter(u => u.origin_id === r.id).map(u => u.id))).toEqual(new Set(drawn));
    expect(r.originClassification?.id).toBe(r.id);
  }
});

it("fits inside the camera limits", () => {
  for (const r of list) expect(inside(r.box, MAX_BOUNDS), r.id).toBe(true);
});
