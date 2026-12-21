import { describe, expect, it } from "vitest";
import rawBasin from "../public/data/languedoc-roussillon-basin.geojson?raw";

type Ring = number[][];
type Polygon = { type: "Polygon"; coordinates: Ring[] };
type Collection = {
  provenance: {
    excluded_gard_communes_2014: number;
    communes: Record<string, number>;
    fragments_under_1km2_removed: number;
    license: string;
    nimes: string;
    hole: string;
  };
  features: { properties: { id: string; name: string; max_display_zoom: number }; geometry: Polygon }[];
};

const data = JSON.parse(rawBasin) as Collection;

function inRing(ring: Ring, lon: number, lat: number) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function covers(lon: number, lat: number) {
  const polygon = data.features[0].geometry;
  const [outer, ...holes] = polygon.coordinates;
  return inRing(outer, lon, lat) && holes.every(hole => !inRing(hole, lon, lat));
}

describe("Languedoc-Roussillon basin", () => {
  it("keeps the single-line name on the polygon without a duplicate map label", () => {
    expect(data.features).toEqual([expect.objectContaining({
      properties: { id: "lr-basin", name: "Languedoc-Roussillon basin (renamed Sud de France)", max_display_zoom: 11.5 },
      geometry: expect.objectContaining({ type: "Polygon" }),
    })]);
  });

  it("preserves the INSEE exclusion count and provenance", () => {
    expect(data.provenance.license).toBe("Licence Ouverte 2.0");
    expect(data.provenance.excluded_gard_communes_2014).toBe(111);
    expect(data.provenance.communes).toEqual({ "11": 433, "34": 341, "66": 226, "30": 239 });
    expect(data.provenance.fragments_under_1km2_removed).toBe(35);
    expect(data.provenance.nimes).toContain("30189");
    expect(data.provenance.hole).toContain("Llívia");
    expect(JSON.stringify(data).length).toBeLessThan(120_000);
  });

  it("covers the four departments and leaves Nîmes and Llívia outside", () => {
    for (const [lon, lat] of [[2.3491, 43.213], [3.8767, 43.6108], [2.8948, 42.6887], [4.081, 44.127], [3.7, 44.05]]) {
      expect(covers(lon, lat), `${lon},${lat}`).toBe(true);
    }
    for (const [lon, lat] of [[4.3601, 43.8367], [4.6433, 43.8081], [4.6486, 44.2564], [-0.5795, 44.8378], [1.98, 42.465]]) {
      expect(covers(lon, lat), `${lon},${lat}`).toBe(false);
    }
  });
});
