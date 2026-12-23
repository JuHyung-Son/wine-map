import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { expect, it, vi } from "vitest";
import { applyCyclones } from "./cycloneLayer";
import { closestApproaches, cycloneAt, cycloneCategory, cycloneSeason, recordedInstant, seasonFeatures, type Cyclone } from "./cyclones";

const start = Date.parse("2023-02-11T00:00:00Z") / 1000;
const storm = (values: Partial<Cyclone> = {}): Cyclone => ({
  id: "g", name: "GABRIELLE", provisional: false, time: [start, start + 21600, start + 43200],
  lat: [-30, -32, -34], lon: [178, -179, -176], wind: [70, 90, null], ...values,
});

it("counts southern seasons from July", () => {
  expect(cycloneSeason("2022-07-01", -41)).toBe(2023);
  expect(cycloneSeason("2023-02-12", -41)).toBe(2023);
  expect(cycloneSeason("2022-07-01", 35)).toBe(2022);
});

it.each([[33, "열대저압부"], [34, "열대폭풍"], [64, "1등급"], [82, "1등급"], [83, "2등급"], [96, "3등급"], [113, "4등급"], [137, "5등급"], [null, "강도 미상"]])(
  "classifies %s knots", (knots, label) => expect(cycloneCategory(knots).label).toBe(label));

it("moves along the track across the date line and exists only while recorded", () => {
  const at = cycloneAt(storm(), (start + 10800) * 1000)!;
  expect(at.lat).toBe(-31);
  expect(at.lng).toBeCloseTo(179.5);
  expect(at.wind).toBe(70);
  expect(cycloneAt(storm(), start * 1000)!.lat).toBe(-30);
  expect(cycloneAt(storm(), (start - 1) * 1000)).toBeNull();
  expect(cycloneAt(storm(), (start + 43201) * 1000)).toBeNull();
  expect(cycloneAt(storm({ time: [start, start + 200_000, start + 221_600] }), (start + 3600) * 1000)).toBeNull();
});

it("draws no line around the world at the date line", () => {
  const { features } = seasonFeatures([storm()]);
  for (const { geometry } of features) {
    if (geometry.type === "LineString") expect(Math.abs(geometry.coordinates[1][0] - geometry.coordinates[0][0])).toBeLessThan(10);
  }
  expect(features.filter(f => f.properties?.kind === "segment")).toHaveLength(2);
  expect(features.find(f => f.properties?.kind === "name")?.properties?.label).toBe("GABRIELLE 2/11");
});

it("finds the closest approach, nearest storm first", () => {
  const far = storm({ id: "far", lat: [10, 11, 12] }), close = storm({ id: "close", lat: [-40, -41.3, -43], lon: [170, 174.8, 180] });
  const found = closestApproaches([storm({ lat: [-38, -39, -40], lon: [180, 178, 176] }), far, close], -41.3, 174.8, 500);
  expect(found.map(a => a.storm.id)).toEqual(["close", "g"]);
  expect(found[0]).toMatchObject({ km: 0, time: (start + 21600) * 1000, wind: 90 });
});

it("shows the last recorded point for later moments", () => {
  const data = { season: 2027, updated: "2026-12-20", through: Date.parse("2026-12-16T18:00:00Z") / 1000, storms: [] };
  expect(recordedInstant(data, Date.parse("2026-12-20T00:00:00Z"))).toBe(Date.parse("2026-12-16T18:00:00Z"));
  expect(recordedInstant(data, Date.parse("2026-12-01T12:00:00Z"))).toBe(Date.parse("2026-12-01T12:00:00Z"));
});

it("adds once, updates only what changed, survives a style change and removes everything", () => {
  const sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>(), layers = new Set<string>();
  const map = {
    getSource: (id: string) => sources.get(id) as unknown as GeoJSONSource, addSource: (id: string) => { sources.set(id, { setData: vi.fn() }); },
    removeSource: (id: string) => sources.delete(id), getLayer: (id: string) => layers.has(id),
    addLayer: ({ id }: { id: string }) => { layers.add(id); }, removeLayer: (id: string) => layers.delete(id), setFilter: vi.fn(),
  };
  const ml = map as unknown as MLMap;
  const data = { season: 2023, updated: "2026-12-20", through: start + 43200, storms: [storm()] };
  applyCyclones(ml, { data, instant: start * 1000 });
  applyCyclones(ml, { data, instant: (start + 3600) * 1000 });
  expect(sources.get("cyclone-tracks")!.setData).toHaveBeenCalledTimes(1);
  expect(sources.get("cyclone-now")!.setData).toHaveBeenCalledTimes(2);
  expect(map.setFilter).toHaveBeenCalledTimes(2);
  sources.clear(); layers.clear(); // setStyle
  applyCyclones(ml, { data, instant: (start + 3600) * 1000 });
  expect(sources.get("cyclone-tracks")!.setData).toHaveBeenCalledTimes(1);
  applyCyclones(ml, null);
  expect(sources.size + layers.size).toBe(0);
});
