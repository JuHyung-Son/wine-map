import { expect, it } from "vitest";
import { dropCount, dropPhase, DROPS, rainScale, rainSpots, sized, spawnDrop, stepDrops, type Drop, type Ground } from "./rainParticles";
import { rainCells, type RainField } from "./regionRain";
import { REGIONS } from "../regions";
import { groundWind, groundView, type Camera } from "./windField";

const camera = (zoom: number, pitch = 0, lng = -0.475, lat = 44.9) => ({
  getCenter: () => ({ lng, lat }), getZoom: () => zoom, getPitch: () => pitch, getBearing: () => 0, getPadding: () => ({}),
  getVerticalFieldOfView: () => 36.87,
}) as unknown as Camera;
const view = (zoom: number, pitch = 0) => groundView(camera(zoom, pitch), 1440, 900);
const bordeaux = (effect: Partial<RainField[number]["effect"]>): RainField => rainCells()
  .filter(({ area }) => area === REGIONS.bordeaux.box)
  .map(cell => ({ ...cell, effect: { rain: 0, snow: 0, mist: 0, cloud: 1, windSpeed: 0, windToward: 0, ...effect } }));
const mercator = (lng: number, lat: number) => ({
  x: (lng + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI) });
/** A slope that rises to the east. */
const ground: Ground = (lng, lat) => ({ ...mercator(lng, lat), z: 1e-5 * (lng + 1), slope: [3.6e-3, 0] });
const lngOf = (drop: Drop) => drop.land[0] * 360 - 180;
function seeded() {
  let state = 7;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}
const fall = (field: RainField, zoom = 11, pitch = 60, wind?: Parameters<typeof spawnDrop>[1]) => {
  const spots = rainSpots(view(zoom, pitch), field), random = seeded();
  return Array.from({ length: 300 }, () => spawnDrop(spots, wind, ground, random));
};

it("ends every drop on the ground under it", () => {
  for (const drop of fall(bordeaux({ rain: 0.8, windSpeed: 30, windToward: 90 }))) {
    expect(drop.land[2]).toBeCloseTo(1e-5 * (lngOf(drop) + 1), 12);
    expect(drop.sky[2]).toBeGreaterThan(0);
    drop.age = drop.fall;
    expect(dropPhase(drop)).toBe(1);
  }
});

it("falls straight in calm air and comes from upwind otherwise, by the wind field first", () => {
  for (const { sky } of fall(bordeaux({ rain: 0.5 }))) expect([sky[0], sky[1]]).toEqual([expect.closeTo(0, 12), expect.closeTo(0, 12)]);
  const slant = (kmh: number) => fall(bordeaux({ rain: 0.5, windSpeed: kmh, windToward: 90 }))[0].sky;
  // Air moving east brings drops from the west; stronger wind, more slant, up to a limit.
  const [light, strong, storm] = [10, 25, 200].map(slant);
  expect(light[0]).toBeLessThan(0);
  expect(strong[0] / strong[2]).toBeLessThan(light[0] / light[2]);
  expect(-storm[0] / storm[2]).toBeCloseTo(0.6);
  const grid = { west: -2, south: 43, step: 2.5, cols: 2, rows: 2 };
  const north = groundWind(grid, { time: [0], speed: Array(4).fill([20]), direction: Array(4).fill([0]) }, 0);
  const [x, y] = fall(bordeaux({ rain: 0.5, windSpeed: 25, windToward: 90 }), 11, 60, north)[0].sky;
  expect(x).toBeCloseTo(0, 12);
  expect(y).toBeLessThan(0); // y grows to the south, so the drop starts north of where it lands
});

it("mixes many fine drops with a few large ones that are longer and faster", () => {
  const drops = fall(bordeaux({ rain: 0.5 })), mean = (of: Drop[], value: (drop: Drop) => number) => of.reduce((sum, drop) => sum + value(drop), 0) / of.length;
  const fine = drops.filter(({ size }) => size < 0.3), large = drops.filter(({ size }) => size > 0.7);
  expect(fine.length).toBeGreaterThan(large.length * 1.5);
  expect(large.length).toBeGreaterThan(20);
  const length = (drop: Drop) => drop.streak * drop.sky[2], pace = (drop: Drop) => drop.sky[2] / drop.fall;
  expect(mean(large, length)).toBeGreaterThan(mean(fine, length) * 1.5);
  expect(mean(large, pace)).toBeGreaterThan(mean(fine, pace));
});

it("keeps its size on screen on wide maps, and its size on the ground close up", () => {
  const rain = bordeaux({ rain: 0.5 });
  const mean = (zoom: number, value: (drop: Drop) => number) => { const all = fall(rain, zoom, 65); return all.reduce((sum, drop) => sum + value(drop), 0) / all.length; };
  const pixels = (zoom: number, value: (drop: Drop) => number) => mean(zoom, value) * 512 * 2 ** zoom;
  const height = (drop: Drop) => drop.sky[2], streak = (drop: Drop) => drop.sky[2] * drop.streak;
  for (const of of [height, streak]) {
    expect(pixels(13, of) / pixels(11, of)).toBeCloseTo(1, 1);
    // One zoom level closer is twice as large.
    expect(pixels(17, of) / pixels(16, of)).toBeGreaterThan(1.7);
    expect(pixels(18, of) / pixels(17, of)).toBeCloseTo(2, 1);
  }
  // The same drop falls equally long from near and far, so it crosses the screen faster close up.
  expect(mean(18, drop => drop.fall)).toBeCloseTo(mean(16, drop => drop.fall), 1);
  const metre = (zoom: number) => rainScale(view(zoom)).metre;
  expect(metre(17)).toBeCloseTo(1 / (40030228.9 * Math.cos(44.9 * Math.PI / 180) / (512 * 2 ** 17)), 4);
  expect(sized(rainScale(view(18)), 7, 4)).toBeCloseTo(4 * metre(18), 2);
  expect(sized(rainScale(view(12)), 7, 4)).toBeCloseTo(7, 6);
  // Never smaller and no jump on the way.
  for (let zoom = 14; zoom < 16.5; zoom += 0.1) {
    const step = pixels(zoom + 0.1, streak) / pixels(zoom, streak);
    expect(step).toBeGreaterThan(0.999);
    expect(step).toBeLessThan(1.1);
  }
});

it("lands inside the raining region only and stays over it when the region is small on screen", () => {
  const [w, s, e, n] = bordeaux({})[0].area, field = bordeaux({ rain: 1, windSpeed: 60, windToward: 90 });
  const small = fall(field, 5.5, 50);
  for (const drop of small) {
    expect(lngOf(drop)).toBeGreaterThan(w - 0.3);
    expect(lngOf(drop)).toBeLessThan(e + 0.3);
    expect(drop.sky[2] * 360).toBeLessThanOrEqual((e - w) / 2);
  }
  expect(n).toBeGreaterThan(s);
  const spots = rainSpots(view(5.5, 50), field);
  expect(spots.share).toBeLessThan(0.1);
  expect(dropCount(spots, "on")).toBeGreaterThan(60);
});

it("shows few drops in a drizzle, more in heavy rain, and none where it is dry", () => {
  const count = (rain: number, level: "on" | "lite" = "on") => dropCount(rainSpots(view(11), bordeaux({ rain })), level);
  expect(count(0.16)).toBeGreaterThan(100);
  expect(count(0.16)).toBeLessThan(DROPS.on / 5);
  expect(count(1)).toBeGreaterThan(DROPS.on * 0.9);
  expect(count(1)).toBeLessThanOrEqual(DROPS.on);
  expect(count(1, "lite")).toBeLessThanOrEqual(DROPS.lite);
  expect(dropCount(rainSpots(view(11), []), "on")).toBe(0);
});

it("lets snow fall slowly, and mixes it with rain by share", () => {
  const snow = fall(bordeaux({ snow: 0.7 })), rain = fall(bordeaux({ rain: 0.7 }));
  expect(snow.every(drop => drop.snow)).toBe(true);
  expect(rain.some(drop => drop.snow)).toBe(false);
  expect(Math.min(...snow.map(drop => drop.fall))).toBeGreaterThan(Math.max(...rain.map(drop => drop.fall)));
  const sleet = fall(bordeaux({ rain: 0.5, snow: 0.5 })).filter(drop => drop.snow).length;
  expect(sleet).toBeGreaterThan(100);
  expect(sleet).toBeLessThan(200);
});

it("keeps a steady number, replaces landed drops, and lets the last ones finish when the rain stops", () => {
  const spots = rainSpots(view(11, 60), bordeaux({ rain: 0.8 })), random = seeded();
  let drops = stepDrops([], spots, 200, 0, undefined, ground, random);
  expect(drops).toHaveLength(200);
  const falling = () => drops.filter(drop => dropPhase(drop) < 1).length;
  // Always some in the air and some on the ground, never all in step.
  const mixed: number[] = [];
  const first = new Set(drops);
  for (let i = 0; i < 120; i++) drops = stepDrops(drops, spots, 200, 1 / 60, undefined, ground, random);
  for (let i = 0; i < 120; i++) { drops = stepDrops(drops, spots, 200, 1 / 60, undefined, ground, random); mixed.push(falling()); }
  expect(Math.min(...mixed)).toBeGreaterThan(50);
  expect(Math.max(...mixed)).toBeLessThan(170);
  expect(drops).toHaveLength(200);
  expect(drops.some(drop => first.has(drop))).toBe(false);
  drops = stepDrops(drops, spots, 0, 1 / 60, undefined, ground, random);
  expect(drops.length).toBeGreaterThan(80);
  for (let i = 0; i < 120; i++) drops = stepDrops(drops, spots, 0, 1 / 60, undefined, ground, random);
  expect(drops).toEqual([]);
});

it("moves by one short step after a background pause", () => {
  const spots = rainSpots(view(11), bordeaux({ snow: 0.8 }));
  const [drop] = stepDrops([], spots, 1, 0, undefined, ground, () => 0.1);
  const before = drop.age;
  stepDrops([drop], spots, 1, 3600, undefined, ground);
  expect(drop.age - before).toBeCloseTo(0.1);
});
