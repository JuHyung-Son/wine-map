import { expect, it } from "vitest";
import { cameraAt, cameraWarnings, smoothElevation } from "./camera.mjs";

const a = { center: [3.8, 47.8], zoom: 14, pitch: 60, bearing: 170 };
const b = { center: [3.9, 47.9], zoom: 15, pitch: 65, bearing: -170 };
const c = { center: [4, 48], zoom: 17, pitch: 60, bearing: -160 };
const path = [{ ...a, t: 0 }, { ...b, t: 1 }, { ...c, t: 5 }];

it("eases the elevation reference between endpoints and holds it during orbit", () => {
  const times = [0, 1, 2, 3, 4, 6];
  expect(times.map(t => smoothElevation(200, 360, 4, t))).toEqual([200, 225, 280, 335, 360, 360]);
  expect(times.map(t => smoothElevation(360, 200, 4, t))).toEqual([360, 335, 280, 225, 200, 200]);
});

it("permits wide shots without rotation and rotation from zoom 12", () => {
  const wide = { ...path[0], zoom: 10 };
  expect(cameraWarnings({ path: [wide, { ...wide, t: 1 }, { ...wide, t: 2, bearing: -190 }] })).toEqual([]);
  expect(cameraWarnings({ path: [{ ...wide, zoom: 12 }, path[1], path[2]] })).toEqual([]);
});

it("flags each rotating leg with any portion below zoom 12, even between frames", () => {
  const dip = { ...path[1], t: 0.01, zoom: 11 };
  const legs = [path[0], dip, { ...path[2], t: 0.02 }];
  const warnings = cameraWarnings({ path: legs });
  expect(warnings).toMatchObject([{ code: "WIDE_ROTATION" }, { code: "WIDE_ROTATION", t: 0.01 }]);
  expect(cameraAt({ path: legs }, warnings[0].t).zoom).toBeCloseTo(12, 3);
});

it("checks orbit only at the final zoom and only for a nonzero rate", () => {
  const wide = [{ ...path[0], zoom: 11 }, { ...path[0], t: 2, zoom: 10 }];
  const orbit = { bearingPerSecond: -5 };
  expect(cameraWarnings({ path: wide, orbit })).toMatchObject([{ code: "WIDE_ROTATION", t: 2 }]);
  expect(cameraWarnings({ path: wide, orbit: { bearingPerSecond: 0 } })).toEqual([]);
  expect(cameraWarnings({ path, orbit })).toEqual([]);
});

it("hits exact endpoints and crosses the bearing seam along the shortest arc", () => {
  const scene = { path: path.slice(0, 2) };
  expect(cameraAt(scene, 0)).toEqual(a);
  expect(cameraAt(scene, 0.5).bearing).toBe(180);
  expect(cameraAt(scene, 1)).toEqual(b);
  expect(cameraAt({ path: [{ ...b, t: 0 }, { ...a, t: 1 }] }, 0.5).bearing).toBe(-180);
});

it("passes through unevenly spaced points at continuous velocity without overshoot", () => {
  const sample = t => cameraAt({ path }, t);
  expect(sample(1)).toEqual(b);
  expect(sample(5)).toEqual(c);
  const before = (b.zoom - sample(0.99999).zoom) / 0.00001;
  const after = (sample(1.00001).zoom - b.zoom) / 0.00001;
  expect(before).toBeGreaterThan(0);
  expect(after).toBeCloseTo(before, 4);
  for (let i = 1; i <= 150; i++) {
    const current = sample(i / 30);
    expect(current.zoom).toBeGreaterThan(sample((i - 1) / 30).zoom);
    expect(current.pitch).toBeLessThanOrEqual(65);
  }
});

it("uses outgoing easing, then holds or orbits from the final pose", () => {
  const legs = [{ ...path[0], ease: "linear" }, { ...path[1], ease: "easeInOut" }, path[2]];
  expect(cameraAt({ path: legs }, 0.25).zoom).toBe(14.25);
  expect(cameraAt({ path: legs }, 2).zoom).toBe(15.3125);
  expect(cameraAt({ path }, 7)).toEqual(c);
  const orbit = { bearingPerSecond: -5 };
  expect(cameraAt({ path, orbit }, 7)).toEqual({ ...c, bearing: -170 });
  expect(cameraAt({ path: [path[0]], orbit }, 1)).toEqual({ ...a, bearing: 165 });
});
