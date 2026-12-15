import { expect, it } from "vitest";
import { cameraAt } from "./camera.mjs";

const a = { center: [3.8, 47.8], zoom: 14, pitch: 60, bearing: 170 };
const b = { center: [3.9, 47.9], zoom: 15, pitch: 65, bearing: -170 };
const c = { center: [4, 48], zoom: 17, pitch: 60, bearing: -160 };
const path = [{ ...a, t: 0 }, { ...b, t: 1 }, { ...c, t: 5 }];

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
