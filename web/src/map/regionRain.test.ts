import { expect, it } from "vitest";
import { REGION_LIST, REGIONS } from "../regions";
import { cellURL, MAX_CELLS, rainAt, rainCells, rainField, visibleCells, type RainCell } from "./regionRain";
import type { WeatherHours } from "./weather";

const cells = rainCells();
const BORDEAUX = { lng: -0.5, lat: 44.9 }, BURGUNDY = { lng: 4.4, lat: 47.1 }, PARIS = { lng: 2.35, lat: 48.6 };
const FRANCE = { west: -5, south: 42, east: 9, north: 51 };
const START = Date.parse("2021-04-08") / 1000;
const hours = (precipitation: number): WeatherHours => ({
  resolution: "hourly", timezone: "Europe/Paris", time: [START, START + 3600], source: ["nasa", "nasa"],
  temperature: [10, 10], precipitation: [precipitation, precipitation], snowfall: [0, 0], wind_speed: [20, 20], wind_direction: [270, 270],
  cloud_cover: [90, 90], humidity: [90, 90], weather_code: [61, 61],
});
const covers = (cell: RainCell, { lng, lat }: { lng: number; lat: number }) =>
  cell.box[0] <= lng && cell.box[2] >= lng && cell.box[1] <= lat && cell.box[3] >= lat;
const instant = START * 1000 + 1_800_000;

it("rains over the wet region only, by its amount, while both are in view", () => {
  const visible = visibleCells(cells, FRANCE, { lng: 2, lat: 46 });
  const at = (bordeaux: number, burgundy: number) => rainField(visible,
    cell => hours(covers(cell, BORDEAUX) ? bordeaux : covers(cell, BURGUNDY) ? burgundy : 0), instant);
  const wet = at(3, 0);
  expect(rainAt(wet, BORDEAUX.lng, BORDEAUX.lat)!.strength).toBeGreaterThan(0.5);
  expect(rainAt(wet, BURGUNDY.lng, BURGUNDY.lat)).toBeNull();
  const both = at(0.2, 6);
  expect(rainAt(both, BURGUNDY.lng, BURGUNDY.lat)!.strength).toBeGreaterThan(3 * rainAt(both, BORDEAUX.lng, BORDEAUX.lat)!.strength);
  expect(at(0, 0)).toEqual([]);
});

it("never rains outside the wine regions, even if all of them are wet", () => {
  const field = rainField(cells, () => hours(8), instant);
  expect(rainAt(field, PARIS.lng, PARIS.lat)).toBeNull();
  expect(rainAt(field, -30, 45)).toBeNull();
  for (const { box: [w, s, e, n], catchAll } of REGION_LIST) {
    if (!catchAll) expect(rainAt(field, (w + e) / 2, (s + n) / 2)!.strength).toBeGreaterThan(0.99);
  }
});

it("fades toward the edge of a region", () => {
  const [w, s, e, n] = REGIONS.bordeaux.box, lat = (s + n) / 2;
  const field = rainField(cells.filter(({ area }) => area === REGIONS.bordeaux.box), () => hours(8), instant);
  const strengths = [0.5, 0.92, 0.97].map(share => rainAt(field, w + (e - w) * share, lat)?.strength ?? 0);
  expect(strengths[0]).toBe(1);
  expect(strengths[1]).toBeLessThan(1);
  expect(strengths[2]).toBeLessThan(strengths[1]);
});

it("takes the panel's weather for the cells around the map centre and no others", () => {
  const visible = visibleCells(cells, FRANCE, BORDEAUX);
  const effect = { rain: 0.6, snow: 0, mist: 0, cloud: 1, windSpeed: 10, windToward: 90 };
  const field = rainField(visible, () => hours(0), instant, { ...BORDEAUX, effect });
  expect(field.filter(cell => cell.effect.rain > 0).map(cell => cell.area)).toEqual([REGIONS.bordeaux.box]);
  const dryHere = rainField(visible, () => hours(4), instant, { ...BORDEAUX, effect: { ...effect, rain: 0 } });
  expect(rainAt(dryHere, BORDEAUX.lng, BORDEAUX.lat)).toBeNull();
});

it("keeps a dry region dry where the box of a wet neighbour reaches into it", () => {
  // Sauternes and Pauillac lie in Bordeaux, but Sauternes also in the box of the south-west.
  const SAUTERNES = [-0.34, 44.53] as const, GAILLAC = [1.9, 43.9] as const;
  const at = (bordeaux: number, southWest: number) => rainField(cells,
    ({ area }) => hours(area === REGIONS.bordeaux.box ? bordeaux : area === REGIONS["sud-ouest"].box ? southWest : 0), instant);
  expect(rainAt(at(0, 8), ...SAUTERNES)).toBeNull();
  expect(rainAt(at(0, 8), ...GAILLAC)).not.toBeNull();
  expect(rainAt(at(8, 0), ...SAUTERNES)).not.toBeNull();
  expect(rainAt(at(8, 0), ...GAILLAC)).toBeNull();
});

it("stays dry until a region's weather has arrived, and outside its hours", () => {
  expect(rainField(cells, () => undefined, instant)).toEqual([]);
  expect(rainField(cells, () => hours(5), instant + 86_400_000)).toEqual([]);
});

it("covers every region, and the origins of the country-wide ones instead of the whole country", () => {
  const areas = new Set(cells.map(cell => cell.area.join()));
  for (const { box, catchAll } of REGION_LIST) expect(areas.has(box.join())).toBe(!catchAll);
  expect(cells.some(cell => covers(cell, { lng: -7.7, lat: 38.5 }))).toBe(true); // Alentejo
  expect(cells.some(cell => covers(cell, { lng: 174.55, lat: -36.77 }))).toBe(true); // Kumeu has a point, no boundary
  for (const { box: [w, s, e, n] } of cells) expect(Math.max(e - w, n - s)).toBeLessThanOrEqual(2.5 + 1e-9);
  const ava = rainCells([[-121.5, 37.9, -120.9, 38.4]]);
  expect(ava.some(cell => covers(cell, { lng: -121.2, lat: 38.1 }))).toBe(true);
});

it("asks for a bounded number of nearby cells, by rounded place", () => {
  const world = visibleCells(cells, { west: -180, south: -85, east: 180, north: 85 }, BORDEAUX);
  expect(world).toHaveLength(MAX_CELLS);
  expect(covers(world[0], BORDEAUX)).toBe(true);
  expect(visibleCells(cells, { west: -0.6, south: 44.8, east: -0.4, north: 45 }, BORDEAUX).length).toBeLessThanOrEqual(2);
  expect(cellURL(world[0], "2021-04-08")).toMatch(/^\/api\/weather\?lat=44\.9&lon=-0\.\d&date=2021-04-08$/);
});
