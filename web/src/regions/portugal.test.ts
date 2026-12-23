import { describe, expect, it } from "vitest";
import { SOURCE_COLORS } from "../map/cartography";
import { geographicalBoundaries, regionBoundaries } from "../map/regionBoundaryLayers";
import { PORTUGAL_REGIONS } from "./portugal";

interface Feature {
  geometry: { type: string; coordinates: unknown };
  properties: { id: string; origin_id: string; name: string; kind: string; color: string; approx: boolean; label?: string; fill_opacity?: number; source_url: string };
}
const files = import.meta.glob("../../public/data/{douro,vinho-verde,dao,madeira,portugal}{,-subregions}.geojson", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const read = (name: string) => JSON.parse(files[`../../public/data/${name}.geojson`]).features as Feature[];
const shapes = (name: string) => read(name).filter(f => f.geometry.type !== "Point");
const regions = Object.values(PORTUGAL_REGIONS);
const units = regions.filter(r => r.geographicalBoundaries).flatMap(r => shapes(`${r.id}-subregions`));
const positions = (c: unknown): number[][] => Array.isArray(c) && typeof c[0] === "number" ? [c as number[]] : (c as unknown[]).flatMap(positions);

describe("Portuguese origins", () => {
  const origins = regions.flatMap(r => shapes(r.id));

  it("holds the 30 DOPs and 14 IGPs, each once", () => {
    expect(new Set(origins.map(f => f.properties.id)).size).toBe(44);
    expect(origins.filter(f => f.properties.kind === "DOP")).toHaveLength(30);
    expect(origins.filter(f => f.properties.kind === "IGP")).toHaveLength(14);
    for (const f of [...origins, ...units]) expect(f.properties.source_url).toMatch(/^https:/);
  });

  it("puts the three Douro sub-regions and every other one under an origin of the same region", () => {
    expect(shapes("douro-subregions").map(f => f.properties.name).sort()).toEqual(["Baixo Corgo", "Cima Corgo", "Douro Superior"]);
    expect(units).toHaveLength(44);
    for (const r of regions) {
      const ids = shapes(r.id).map(f => f.properties.id);
      if (r.geographicalBoundaries) for (const f of shapes(`${r.id}-subregions`)) expect(ids).toContain(f.properties.origin_id);
    }
  });

  it("only outlines an IGP or a repeated area, and draws the filled DOP last so a click opens it", () => {
    for (const r of regions) {
      const outlined = shapes(r.id).map(f => f.properties.fill_opacity === 0);
      expect(outlined, r.id).toEqual([...outlined].sort((a, b) => Number(b) - Number(a)));
    }
    for (const { properties: p } of origins) if (p.kind === "IGP") expect(p.fill_opacity, p.id).toBe(0);
    expect(shapes("douro").at(-1)?.properties.id).toBe("douro");
  });

  it("lists every filled DOP in the legend in its map colour", () => {
    for (const r of regions) {
      const names = shapes(r.id).filter(f => f.properties.fill_opacity !== 0).map(f => [SOURCE_COLORS[f.properties.color], f.properties.name]);
      for (const [color, name] of names) {
        expect(r.areaLegend.items.find(([, label]) => label.split(" · ").some(l => l.replace(/ DOP$/, "") === name))?.[0], name).toBe(color);
      }
    }
  });
});

it("frames each region, and keeps the Azores on the background but out of the mainland view", () => {
  const inside = (b: number[], [x, y]: number[]) => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3];
  for (const r of regions) for (const f of shapes(r.id)) {
    const points = positions(f.geometry.coordinates);
    expect(points.every(p => inside(r.planBackground!.bounds, p) && inside(r.satelliteBackground!.bounds, p)), f.properties.id).toBe(true);
    const azores = ["acores", "biscoitos", "graciosa", "pico"].includes(f.properties.id);
    expect(points.every(p => inside(r.box, p) && inside(r.elevation!.bounds, p)), f.properties.id).toBe(!azores);
  }
});

it("dashes a sub-region only where the drawn area is wider than the law", () => {
  const outline = geographicalBoundaries(regions, true).layers.find(l => l.id === "douro-subregions-geography-outline");
  expect(JSON.stringify(outline)).toContain('["get","approx"]');
  expect(shapes("vinho-verde-subregions").every(f => !f.properties.approx)).toBe(true);
  const { layers } = regionBoundaries(regions, true);
  expect(layers.find(l => l.id === "douro-boundary-outline")).toMatchObject({ paint: { "line-dasharray": [3, 2] } });
  expect(layers.find(l => l.id === "vinho-verde-boundary-outline")).toMatchObject({ paint: { "line-dasharray": [1, 0] } });
});
