import { MercatorCoordinate, type Map as MLMap } from "maplibre-gl";
import { expect, it, vi } from "vitest";
import { attachLayer } from "../components/WeatherFx";
import { elevationGrid, RAIN_LAYER_ID, rainLayer } from "./rainLayer";
import { onSettled } from "./settled";

it("reads the terrain once per grid point, at the place where the drop then lands", () => {
  let zoom = 12.3;
  const queryTerrainElevation = vi.fn(() => 250 as number | null);
  const grid = elevationGrid({ getZoom: () => zoom, queryTerrainElevation });
  const point = grid.ground(4.86, 47.12);
  const reads = queryTerrainElevation.mock.calls.length;
  expect(grid.ground(4.86001, 47.12)).toBe(point);
  expect(queryTerrainElevation).toHaveBeenCalledTimes(reads);
  const place = new MercatorCoordinate(point.x, point.y).toLngLat();
  expect(point.z).toBeCloseTo(MercatorCoordinate.fromLngLat(place, 250).z, 12);
  expect(Math.abs(place.lng - 4.86)).toBeLessThan(0.002);
  grid.clear();
  queryTerrainElevation.mockReturnValue(null); // no terrain: 2D, or a region without heights
  expect(grid.ground(4.86, 47.12).z).toBe(0);
  zoom = 13;
  grid.ground(4.86, 47.12);
  expect(queryTerrainElevation).toHaveBeenCalledTimes(3 * reads);
});

it("lands exactly on a steep slope close up, and knows its tilt", () => {
  const metres = (lng: number) => (lng - 4.84) * Math.cos(45.075 * Math.PI / 180) * 6371008.8 * Math.PI / 180;
  // 30 degrees, rising to the east.
  const height = (lng: number) => 200 + metres(lng) * Math.tan(Math.PI / 6);
  const grid = elevationGrid({ getZoom: () => 16.4, queryTerrainElevation: place => height((place as { lng: number }).lng) });
  for (const lng of [4.8401, 4.84013, 4.842]) {
    const { x, y, z, slope } = grid.ground(lng, 45.075), exact = MercatorCoordinate.fromLngLat([lng, 45.075], height(lng));
    expect([x, y]).toEqual([exact.x, exact.y]);
    expect(z).toBeCloseTo(exact.z, 14);
    expect(slope[0]).toBeCloseTo(Math.tan(Math.PI / 6), 3);
    expect(slope[1]).toBeCloseTo(0, 2);
  }
});

function fakeMap() {
  const events = new Map<string, Set<() => void>>(), layers = new Set(["aoc-fill"]);
  const map = {
    on: (type: string, run: () => void) => { events.set(type, (events.get(type) ?? new Set()).add(run)); },
    off: (type: string, run: () => void) => { events.get(type)?.delete(run); },
    getLayer: (id: string) => layers.has(id) || undefined,
    addLayer: ({ id }: { id: string }) => { layers.add(id); },
    removeLayer: (id: string) => { layers.delete(id); },
  };
  return { map: map as unknown as MLMap, layers, fire: (type: string) => { for (const run of [...events.get(type) ?? []]) run(); },
    held: () => [...events.values()].reduce((sum, set) => sum + set.size, 0) };
}

it("puts the rain back after a new style and takes it off at the end", () => {
  const { map, layers, fire, held } = fakeMap();
  layers.clear(); // the style is not there yet
  const detach = attachLayer(map, rainLayer(() => undefined));
  expect(layers.has(RAIN_LAYER_ID)).toBe(false);
  layers.add("aoc-fill");
  fire("styledata");
  expect(layers.has(RAIN_LAYER_ID)).toBe(true);
  layers.delete(RAIN_LAYER_ID);
  fire("styledata");
  expect(layers.has(RAIN_LAYER_ID)).toBe(true);
  detach();
  expect(layers.has(RAIN_LAYER_ID)).toBe(false);
  expect(held()).toBe(0);
});

it("does not call an idle map changed after every frame of rain", () => {
  const { map, fire, held } = fakeMap(), run = vi.fn();
  const detach = onSettled(map, run);
  for (let i = 0; i < 5; i++) fire("idle");
  expect(run).toHaveBeenCalledTimes(1);
  fire("move");
  fire("data");
  fire("idle");
  fire("idle");
  expect(run).toHaveBeenCalledTimes(2);
  detach();
  expect(held()).toBe(0);
});
