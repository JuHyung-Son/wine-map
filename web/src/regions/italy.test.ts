import { describe, expect, it } from "vitest";
import { ORIGIN_CATALOG } from "../origins";
import { SOURCE_COLORS } from "../map/cartography";
import { REGION_LIST, REGIONS, regionGeographies, type RegionConfig } from "../regions";
import { regionCountry } from "../visitIntent";
import { italyRegions } from "./italy";

const { planBackground, contextMap, elevation, terrain, appellationKind, chips, overlays, features, detailZoom } = REGIONS.etna;
const regions = italyRegions({ planBackground, contextMap, elevation, terrain, appellationKind, chips, overlays, features, detailZoom });
const list = Object.values(regions) as RegionConfig[];
// Written by scripts/build_italy_national.py. A missing file is undefined and fails the data tests below.
const files = import.meta.glob<string>("../../public/data/{montalcino,bolgheri,montepulciano,alto-adige,soave,valpolicella,conegliano-valdobbiadene,franciacorta,alto-adige-uga,alto-adige-vigna}.geojson", { query: "?raw", import: "default", eager: true });
interface Zone { type: "Feature"; properties: { id: string; origin_id: string; name: string; kind: string; color: string; approx: boolean; license: string; label: string }; geometry: { type: string; coordinates: unknown } }
const zones = (id: string): Zone[] => JSON.parse(files[`../../public/data/${id}.geojson`]).features;
function extent(c: unknown, b = [180, 90, -180, -90]): number[] {
  const l = c as unknown[];
  if (typeof l[0] === "number") { const [x, y] = l as number[]; return [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; }
  return l.reduce<number[]>((all, part) => extent(part, all), b);
}

describe("Italian region settings", () => {
  it("reuses the shared Italian background and terrain, which already cover each box", () => {
    for (const r of list) {
      expect(r.elevation).toBe(REGIONS.barolo.elevation);
      for (const [w, s, e, n] of [r.elevation!.bounds, r.planBackground!.bounds]) {
        expect(r.box[0] >= w && r.box[1] >= s && r.box[2] <= e && r.box[3] <= n, r.id).toBe(true);
      }
      expect(r.boundary).toMatchObject({ url: `/data/${r.id}.geojson`, byOrigin: true });
    }
  });
  it("has close-up imagery everywhere, regional where a licensed orthophoto covers the region", () => {
    expect(Object.fromEntries(list.map(r => [r.id, r.satelliteBackground?.id]))).toEqual({
      montalcino: "it-toscana-imagery", bolgheri: "it-toscana-imagery", montepulciano: "it-toscana-imagery", "alto-adige": "it-alto-adige-imagery",
      soave: "italy-imagery", valpolicella: "italy-imagery", "conegliano-valdobbiadene": "italy-imagery", franciacorta: "italy-imagery",
    });
    expect(REGIONS["chianti-classico"].satelliteBackground).toBe(regions.bolgheri.satelliteBackground);
    // World imagery fills in below the orthophotos, so each region box lies inside it whatever the orthophoto leaves out.
    const [w, s, e, n] = regions.valpolicella.satelliteBackground!.bounds;
    for (const r of list) expect(r.box[0] >= w && r.box[1] >= s && r.box[2] <= e && r.box[3] <= n, r.id).toBe(true);
  });
  it("offers the 12 curated regions and no national catch-all", () => {
    const italian = REGION_LIST.filter(r => regionCountry(r.id) === "italy");
    expect(italian.map(r => r.id).sort()).toEqual(["alto-adige", "barbaresco", "barolo", "bolgheri", "chianti-classico", "conegliano-valdobbiadene",
      "etna", "franciacorta", "montalcino", "montepulciano", "soave", "valpolicella"]);
    expect(italian.filter(r => r.catchAll)).toEqual([]);
    const ids = new Set<string>(italian.map(r => r.id));
    expect(ORIGIN_CATALOG.origins.filter(o => o.country === "IT" && !ids.has(o.region_id))).toEqual([]);
  });
  it("leaves existing boxes alone", () => {
    for (const r of list) {
      for (const id of ["barolo", "barbaresco", "chianti-classico", "etna"] as const) {
        const [a, b] = [r.box, REGIONS[id].box];
        expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], `${r.id} / ${id}`).toBe(false);
      }
    }
  });
});

/** Zones that reach past their region's box on purpose. */
const WIDER = ["terratico-di-bibbona", "mitterberg"];
const COUNT: Record<string, number> = { montalcino: 4, bolgheri: 6, montepulciano: 1, "alto-adige": 3, soave: 1, valpolicella: 4, "conegliano-valdobbiadene": 1, franciacorta: 1 };

describe("Italian boundary files", () => {
  it.each(list.map(r => r.id))("%s holds one outline and one label per origin, with its licence", id => {
    const rows = zones(id);
    const areas = rows.filter(f => f.geometry.type !== "Point");
    expect(areas).toHaveLength(COUNT[id]);
    expect(rows).toHaveLength(areas.length * 2);
    expect(new Set(areas.map(f => f.properties.id)).size).toBe(areas.length);
    // Every origin is named on the map, also where several share one outline.
    const labels = rows.filter(f => f.geometry.type === "Point").flatMap(f => f.properties.label.replaceAll("\u00a0", " ").split("\n")).filter(Boolean);
    expect(labels.sort()).toEqual(areas.map(f => f.properties.name).sort());
    for (const { properties: p, geometry } of areas) {
      expect(SOURCE_COLORS[p.color], p.name).toBeDefined();
      expect(p.approx ? "CC-BY-4.0" : p.license, p.name).toBe(p.license);
      const origin = ORIGIN_CATALOG.origins.find(o => o.id === p.origin_id);
      expect(origin, p.name).toMatchObject({ name: p.name, designation: p.kind, boundary: { approx: p.approx, url: `/data/${id}.geojson` } });
      if (WIDER.includes(p.id)) continue;
      const [w, s, e, n] = extent(geometry.coordinates);
      const box = regions[id as keyof typeof regions].box;
      expect(w > box[0] && s > box[1] && e < box[2] && n < box[3], p.name).toBe(true);
    }
  });
  it.each([["alto-adige", "alto-adige-uga", "UGA", 86], ["alto-adige", "alto-adige-vigna", "Vigna", 85]] as const)("%s draws the units in %s", (id, file, kind, count) => {
    expect(regionGeographies(list.find(r => r.id === id)!).find(g => g.id === file)).toMatchObject({ url: `/data/${file}.geojson` });
    const areas = zones(file).filter(f => f.geometry.type !== "Point");
    expect(areas).toHaveLength(count);
    for (const { properties: p } of areas) {
      expect(SOURCE_COLORS[p.color], p.name).toBeDefined();
      expect(ORIGIN_CATALOG.units.find(u => u.id === p.id), p.name).toMatchObject({ name: p.name, kind, origin_id: p.origin_id });
    }
  });
});
