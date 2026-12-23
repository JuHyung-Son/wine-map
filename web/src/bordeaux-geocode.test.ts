import { expect, it } from "vitest";
import producers from "../../content/producers.json";
import report from "../../docs/bordeaux-producer-geocode-report-2026-12-13.json";
import rawAppellations from "../public/data/bordeaux-appellations.geojson?raw";

const appellations = JSON.parse(rawAppellations) as { features: { properties?: { id?: string; role?: string }; geometry: { type: string; coordinates: unknown } }[] };

type Producer = {
  id: string;
  region?: string;
  lonlat?: [number, number] | null;
  coord_src?: string;
  coord_evidence?: string;
};

const catalog = producers as Producer[];
const bordeaux = catalog.filter(producer => producer.region === "bordeaux");
const byId = new Map(bordeaux.map(producer => [producer.id, producer]));

it("keeps only the Bordeaux coordinates the geocode report accepted", () => {
  expect(report.before).toEqual({ bordeaux_producers: 290, with_coordinates: 33 });
  expect(report.accepted_count).toBe(report.accepted.length);
  expect(report.after.with_coordinates).toBe(report.before.with_coordinates + report.accepted_count);
  expect(bordeaux.filter(producer => producer.lonlat).length).toBe(report.after.with_coordinates);
  for (const row of report.accepted) {
    const producer = byId.get(row.id);
    expect(producer?.lonlat, row.id).toEqual(row.lonlat);
    expect(producer?.coord_src, row.id).toBe(row.coord_src);
    expect(producer?.coord_evidence, row.id).toBe(row.coord_evidence);
    expect(row.lonlat[0]).toBeGreaterThan(-1.35);
    expect(row.lonlat[0]).toBeLessThan(0.55);
    expect(row.lonlat[1]).toBeGreaterThan(44.15);
    expect(row.lonlat[1]).toBeLessThan(45.65);
    if (row.coord_src === "osm") expect(row.coord_evidence).toMatch(/openstreetmap\.org|OpenStreetMap contributors/);
  }
  for (const row of [...report.rejected, ...report.ambiguous]) {
    expect(byId.get(row.id)?.lonlat ?? null, row.id).toBeNull();
  }
});

it("draws broader Bordeaux appellations as outlines and a district-only fill", () => {
  const roles = new Map<string, Set<string>>();
  for (const feature of appellations.features) {
    const id = String(feature.properties?.id);
    const role = String(feature.properties?.role);
    expect(id.startsWith("bx-"), id).toBe(true);
    expect(["exclusive", "hit", "outline"]).toContain(role);
    if (!roles.has(id)) roles.set(id, new Set());
    roles.get(id)?.add(role);
  }
  expect(roles.has("bx-cotes-de-bordeaux-sainte-foy")).toBe(false);
  expect(roles.get("bx-pauillac")).toBeUndefined();
  expect(roles.get("bx-haut-medoc")).toEqual(new Set(["exclusive"]));
  expect(roles.get("bx-bordeaux")?.has("outline")).toBe(true);
  expect(roles.get("bx-bordeaux")?.has("hit")).toBe(true);
  expect(roles.get("bx-bordeaux-superieur")).toEqual(new Set(["hit"]));
  expect(roles.get("bx-medoc")?.has("exclusive")).toBe(true);
});

it("draws a parent appellation as its outer limit, not as chords across the parcels", () => {
  // About 7 x 6.5 km around Sainte-Croix-du-Mont, where four parents overlap.
  const [west, south, east, north] = [-0.33, 44.56, -0.24, 44.62];
  let nearby = 0;
  for (const { properties, geometry } of appellations.features) {
    if (properties?.role !== "outline") continue;
    const lines = (geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates) as number[][][];
    for (const line of lines) {
      expect(line[0], properties.id).toEqual(line.at(-1));
      line.slice(1).forEach(([x, y], i) => {
        const [x0, y0] = line[i];
        if (x0 > west && x0 < east && y0 > south && y0 < north) nearby += Math.hypot((x - x0) * 79, (y - y0) * 111);
      });
    }
  }
  expect(nearby).toBeGreaterThan(10); // km
  expect(nearby).toBeLessThan(60); // 457 km when every parcel was traced
});
