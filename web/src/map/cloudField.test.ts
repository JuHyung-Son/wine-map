import { expect, it } from "vitest";
import { cloudBase, cloudDrift, cloudFill, cloudLevels, cloudOpacity, cloudReach, cloudsAround, cloudShadow } from "./cloudField";

const middle = { x: 0.513, y: 0.355 }, still = { x: 0, y: 0 };
const under = (cover: number, wet = 0, cap = 56, drift = still) => cloudsAround(middle, 13, cap, drift, () => ({ cover, wet }));

it("fills the sky with the cloud cover, and has clouds wherever it rains", () => {
  expect(under(0)).toEqual([]);
  expect(cloudFill(0.05, 0)).toBe(0);
  const counts = [0.3, 0.6, 1].map(cover => under(cover).length);
  expect(counts[0]).toBeGreaterThan(0);
  expect(counts[1]).toBeGreaterThan(counts[0]);
  expect(counts[2]).toBeGreaterThan(counts[1]);
  expect(cloudFill(0, 0.5)).toBeGreaterThan(cloudFill(0.5, 0));
  expect(under(0, 0.5).every(cloud => cloud.wet === 0.5)).toBe(true);
});

it("never draws more clouds than the cap, all within reach", () => {
  for (const cap of [5, 24, 56]) {
    const clouds = under(1, 1, cap);
    expect(clouds.length).toBeLessThanOrEqual(cap);
    for (const { x, y } of clouds) expect(Math.hypot(x - middle.x, y - middle.y)).toBeLessThanOrEqual(cloudReach(13, cap));
  }
});

it("keeps a cloud in its place on the ground while the camera moves", () => {
  const [cloud] = under(0.8), moved = { x: middle.x + cloudReach(13, 56) / 4, y: middle.y };
  const same = cloudsAround(moved, 13, 56, still, () => ({ cover: 0.8, wet: 0 })).find(({ seed }) => seed === cloud.seed);
  expect(same).toMatchObject({ x: cloud.x, y: cloud.y, width: cloud.width, base: cloud.base });
});

it("drifts the way the wind blows, faster in stronger wind", () => {
  const east = cloudDrift({ u: 20, v: 0 }), north = cloudDrift({ u: 0, v: 40 });
  expect(east.x).toBeGreaterThan(0);
  expect(east.y).toBeCloseTo(0);
  expect(north.y).toBeLessThan(-east.x); // y points south
  expect(cloudDrift({ u: 0, v: 0 })).toEqual({ x: 0, y: -0 });
  const shift = cloudReach(13, 56) / 20, [cloud] = under(0.8);
  expect(under(0.8, 0, 56, { x: shift, y: 0 }).find(({ seed }) => seed === cloud.seed)!.x).toBeCloseTo(cloud.x + shift, 12);
});

it("throws shadows away from the sun, longer when it is low, and none at night", () => {
  const noon = cloudShadow(180, 60, 0)!, morning = cloudShadow(90, 25, 0)!;
  expect(noon.x).toBeCloseTo(0);
  expect(noon.y).toBeCloseTo(-1 / Math.tan(Math.PI / 3)); // sun in the south, shadow to the north
  expect(morning.x).toBeLessThan(0); // sun in the east, shadow to the west
  expect(Math.hypot(morning.x, morning.y)).toBeGreaterThan(Math.hypot(noon.x, noon.y));
  expect(cloudShadow(180, 60, 1)!.strength).toBeLessThan(noon.strength);
  expect(cloudShadow(270, 0, 0)).toBeNull();
  expect(cloudShadow(0, -20, 0)).toBeNull();
});

it("goes over from one level of detail to the next, with lower clouds close up", () => {
  expect(cloudLevels(13.4)).toEqual([{ level: 13, weight: 1 }]);
  const both = cloudLevels(13.9);
  expect(both.map(({ level }) => level)).toEqual([13, 14]);
  expect(both[0].weight + both[1].weight).toBeCloseTo(1);
  expect(cloudLevels(19)).toEqual([{ level: 16, weight: 1 }]);
  expect(cloudBase(13)).toBe(1000);
  expect(cloudBase(16)).toBeLessThan(cloudBase(14));
});

it("shows only in a tilted view of the satellite map", () => {
  expect(cloudOpacity("satellite", 60, 13)).toBe(1);
  expect(cloudOpacity("satellite", 0, 13)).toBe(0);
  expect(cloudOpacity("satellite", 60, 8)).toBe(0);
  expect(cloudOpacity("atlas", 60, 13)).toBe(0);
});
