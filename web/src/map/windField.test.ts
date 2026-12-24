import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createWindParticles, eachTrail, fetchWind, flowSpeed, gridCovers, groundView, groundWind, sampleScreen, screenToLngLat,
  screenWind, stepWind, TRAIL, trailShape, utcDate, viewBounds, windAt, windGrid, windInstant, type Camera, type GroundView, type WindGrid, type WindHours,
} from "./windField";

const box = (west: number, south: number, east: number, north: number) => ({ west, south, east, north });
const DAY = Date.UTC(2026, 8, 20);
const grid: WindGrid = { west: 4, south: 46, step: 1, cols: 2, rows: 2 };

/** The same wind all day at each lattice point. */
const steady = (points: ([speed: number | null, from: number | null])[]): WindHours => ({
  time: Array.from({ length: 24 }, (_, hour) => DAY / 1000 + hour * 3600),
  speed: points.map(([speed]) => Array(24).fill(speed)),
  direction: points.map(([, from]) => Array(24).fill(from)),
});
const everywhere = (speed: number, from: number) => steady(Array(4).fill([speed, from]));

const camera = (pitch = 0, bearing = 0, zoom = 11, center = { lng: 4.5, lat: 46.5 }): Camera => ({
  getCenter: () => center, getZoom: () => zoom, getPitch: () => pitch, getBearing: () => bearing,
  getPadding: () => ({ top: 0, bottom: 0, left: 0, right: 0 }), getVerticalFieldOfView: () => 36.87,
}) as unknown as Camera;

afterEach(() => vi.unstubAllGlobals());

describe("lattice", () => {
  it("takes the finest step that covers the view, snapped outward", () => {
    expect(windGrid(box(4.3, 46.8, 5.1, 47.3))).toEqual({ west: 4.25, south: 46.75, step: 0.25, cols: 5, rows: 4 });
    expect(windGrid(box(4.1, 46.6, 5.6, 47.4))).toEqual({ west: 4, south: 46.5, step: 0.5, cols: 5, rows: 3 });
    expect(windGrid(box(4.6, 46.6, 4.61, 46.61))).toEqual({ west: 4.5, south: 46.5, step: 0.25, cols: 2, rows: 2 });
  });

  it("stays inside every server limit and covers the view, wherever it is", () => {
    let served = 0;
    for (let i = 0; i < 4000; i++) {
      const wide = 60 * (i / 4000) ** 3 + 0.001, high = wide * (0.3 + (i % 7) / 4);
      const west = (i * 37.13) % 540 - 270, south = (i * 13.7) % 170 - 85;
      const view = box(west, south, west + wide, Math.min(85, south + high));
      const found = windGrid(view);
      if (!found) continue;
      served++;
      expect([0.25, 0.5, 1, 2.5, 5, 10]).toContain(found.step);
      expect(found.west % found.step + 0).toBeCloseTo(0, 9);
      expect(found.south % found.step + 0).toBeCloseTo(0, 9);
      for (const side of [found.cols, found.rows]) { expect(side).toBeGreaterThanOrEqual(2); expect(side).toBeLessThanOrEqual(6); }
      expect(found.cols * found.rows).toBeLessThanOrEqual(24);
      expect(found.west).toBeGreaterThanOrEqual(-180);
      expect(found.west).toBeLessThanOrEqual(180);
      expect(found.south).toBeGreaterThanOrEqual(-85);
      expect(found.south + (found.rows - 1) * found.step).toBeLessThanOrEqual(85);
      expect(gridCovers(found, view, found)).toBe(true);
    }
    expect(served).toBeGreaterThan(2000);
  });

  it("crosses the dateline and accepts a view given in either turn", () => {
    const expected = { west: 179.5, south: -17, step: 0.25, cols: 5, rows: 3 };
    expect(windGrid(box(179.6, -16.9, 180.4, -16.6))).toEqual(expected);
    expect(windGrid(box(-180.4, -16.9, -179.6, -16.6))).toEqual(expected);
    expect(gridCovers(expected, box(-180.3, -16.9, -179.7, -16.6), expected)).toBe(true);
  });

  it("gives up when ten degrees is not enough", () => {
    expect(windGrid(box(-60, 20, 60, 60))).toBeNull();
    expect(windGrid(box(-180, -85, 180, 85))).toBeNull();
  });

  it("serves a view it contains at the same or the next step only", () => {
    const loaded = windGrid(box(4.1, 46.6, 5.6, 47.4))!;
    const covers = (view: ReturnType<typeof box>) => gridCovers(loaded, view, windGrid(view)!);
    expect(covers(box(4.2, 46.7, 5.7, 47.45))).toBe(true);
    expect(covers(box(4.2, 46.7, 4.6, 46.9))).toBe(true);
    expect(covers(box(3.9, 46.7, 5.4, 47.45))).toBe(false);
    expect(gridCovers({ ...loaded, step: 1, west: 3 }, box(4.2, 46.7, 4.6, 46.9), windGrid(box(4.2, 46.7, 4.6, 46.9))!)).toBe(false);
  });
});

describe("wind between points and hours", () => {
  it("averages 350 and 10 degrees as a north wind, across space and time", () => {
    const space = windAt(groundWind(grid, steady([[10, 350], [10, 10], [10, 350], [10, 10]]), DAY), 4.5, 46.5)!;
    expect(space.u).toBeCloseTo(0);
    expect(space.v).toBeCloseTo(-10 * Math.cos(Math.PI / 18));

    const turning = everywhere(10, 350);
    turning.direction.forEach(hours => { hours[7] = 10; });
    const between = windAt(groundWind(grid, turning, DAY + 6.5 * 3_600_000), 4.2, 46.9)!;
    expect(between.u).toBeCloseTo(0);
    expect(between.v).toBeCloseTo(-10 * Math.cos(Math.PI / 18));
  });

  it("weighs hours and points by distance", () => {
    const rising = everywhere(10, 270);
    rising.speed.forEach(hours => { hours[7] = 30; });
    expect(windAt(groundWind(grid, rising, DAY + 6.25 * 3_600_000), 4.5, 46.5)!.u).toBeCloseTo(15);
    const across = groundWind(grid, steady([[0, 270], [20, 270], [0, 270], [20, 270]]), DAY);
    expect(windAt(across, 4.25, 46.5)!.u).toBeCloseTo(5);
  });

  it("holds the last hour until midnight", () => {
    const hours = everywhere(10, 270);
    hours.speed.forEach(point => { point[23] = 22; });
    expect(windAt(groundWind(grid, hours, DAY + 23.9 * 3_600_000), 4.5, 46.5)!.u).toBeCloseTo(22);
  });

  it("holds a day's single mean at any instant", () => {
    const mean = { time: [DAY / 1000], speed: Array(4).fill([20]), direction: Array(4).fill([270]) };
    for (const hour of [-10, 0, 13.5, 30]) {
      expect(windAt(groundWind(grid, mean, DAY + hour * 3_600_000), 4.5, 46.5)!.u).toBeCloseTo(20);
    }
  });

  it("takes daily means by the chosen date where UTC is still on the day before", () => {
    const morning = Date.parse("1985-02-09T20:44:00Z");
    expect(utcDate(windInstant("1985-02-10", morning))).toBe("1985-02-10");
    expect(windInstant("2001-01-01", morning)).toBe(morning);
  });

  it("leaves a cell with an unknown corner empty and its neighbour intact", () => {
    const wide = { ...grid, cols: 3 };
    const wind = groundWind(wide, steady([[null, 270], [10, 270], [10, 270], [10, 270], [10, 270], [10, 270]]), DAY);
    expect(windAt(wind, 4.5, 46.5)).toBeNull();
    expect(windAt(wind, 5.5, 46.5)!.u).toBeCloseTo(10);
    expect(windAt(wind, 6.5, 46.5)).toBeNull();
  });

  it("uses an hour that is known even when the next one is not", () => {
    const hours = everywhere(10, 270);
    hours.speed.forEach(point => { point[13] = null; });
    expect(windAt(groundWind(grid, hours, DAY + 12 * 3_600_000), 4.5, 46.5)!.u).toBeCloseTo(10);
    expect(windAt(groundWind(grid, hours, DAY + 12.5 * 3_600_000), 4.5, 46.5)).toBeNull();
  });
});

describe("on screen", () => {
  const at = (view: GroundView, from: number, x: number, y: number, speed = 20) =>
    sampleScreen(screenWind(view, groundWind(grid, everywhere(speed, from), DAY)), x, y)!;

  it("blows a west wind right when north is up and up the screen when east is up", () => {
    const north = at(groundView(camera(), 800, 600), 270, 400, 300);
    expect(north.x).toBeCloseTo(flowSpeed(20));
    expect(north.y).toBeCloseTo(0);
    const east = at(groundView(camera(0, 90), 800, 600), 270, 400, 300);
    expect(east.x).toBeCloseTo(0);
    expect(east.y).toBeCloseTo(-flowSpeed(20));
    expect(at(groundView(camera(), 800, 600), 0, 400, 300).y).toBeGreaterThan(0);
  });

  it("matches a small step along the wind projected through a tilted camera", () => {
    const view = groundView(camera(60, 30), 800, 600);
    const wind = at(view, 200, 650, 200);
    const seconds = 0.001;
    const before = screenToLngLat(view, 650, 200);
    const after = screenToLngLat(view, 650 + wind.x * seconds, 200 + wind.y * seconds);
    const ground = view.worldSize / 360 / seconds;
    const east = (after.lng - before.lng) * ground;
    const north = (after.lat - before.lat) * ground / Math.cos(before.lat * Math.PI / 180);
    expect(east).toBeCloseTo(flowSpeed(20) * Math.sin(20 * Math.PI / 180), 0);
    expect(north).toBeCloseTo(flowSpeed(20) * Math.cos(20 * Math.PI / 180), 0);
  });

  it("shrinks toward the horizon and shows nothing above it", () => {
    const view = groundView(camera(75, 0, 13), 800, 600);
    expect(view.top).toBeGreaterThan(50);
    const near = at(view, 270, 400, 500), far = at(view, 270, 400, view.top + 60);
    expect(near.x).toBeGreaterThan(far.x * 2);
    expect(at(view, 270, 400, view.top - 1)).toBeNull();
    expect(viewBounds(view).north).toBeLessThan(47);
  });

  it("keeps faster wind faster and calm air nearly still", () => {
    const speeds = [0, 1, 5, 20, 50, 120].map(speed => at(groundView(camera(), 800, 600), 270, 400, 300, speed).x);
    expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
    expect(speeds[0]).toBe(0);
    expect(speeds[1]).toBeLessThan(10);
  });
});

describe("particles", () => {
  const size = { width: 800, height: 600 };
  const field = (points: [number | null, number][]) =>
    screenWind(groundView(camera(), 800, 600), groundWind(grid, steady(points), DAY));
  const heads = (particles: ReturnType<typeof createWindParticles>) => {
    const found: { x: number; y: number; back: number }[] = [];
    eachTrail(particles, 0, (x1, y1, x2) => found.push({ x: x1, y: y1, back: x1 - x2 }));
    return found;
  };

  it("trails upwind, fades to nothing and keeps respawning", () => {
    const particles = createWindParticles(50), wind = field(Array(4).fill([20, 270]));
    for (let i = 0; i < 600; i++) stepWind(particles, wind, size, 1 / 60);
    const now = heads(particles);
    expect(now.length).toBeGreaterThan(20);
    for (const { x, y, back } of now) {
      expect(back).toBeGreaterThan(0);
      expect(x).toBeLessThan(size.width + 10);
      expect(y).toBeGreaterThanOrEqual(0);
    }
    const shapes = Array.from({ length: TRAIL }, (_, piece) => trailShape(particles, piece));
    expect(shapes[0].alpha).toBeGreaterThan(0.9);
    expect(shapes[TRAIL - 1].alpha).toBeGreaterThanOrEqual(0);
    expect(shapes[TRAIL - 1].alpha).toBeLessThan(0.1);
    // A slim tip, widest just behind it, then a taper to nothing.
    const widths = shapes.map(({ width }) => width), widest = widths.indexOf(Math.max(...widths));
    expect(widest).toBeGreaterThan(0);
    expect(widest).toBeLessThan(TRAIL / 4);
    for (let i = widest + 1; i < TRAIL; i++) expect(widths[i]).toBeLessThan(widths[i - 1]);
    expect(widths[TRAIL - 1]).toBeLessThan(0.05);
  });

  it("curves long ribbons to both sides of the wind without turning it", () => {
    const wind = field(Array(4).fill([26, 270])), particles = createWindParticles(1);
    particles.life[0] = 10_000;
    particles.path.fill(0);
    for (let i = 0; i < particles.path.length; i += 2) { particles.path[i] = 100; particles.path[i + 1] = 300; }
    const angles: number[] = [];
    for (let i = 0; i < 310; i++) { // one full swing
      const [x, y] = particles.path;
      stepWind(particles, wind, size, 1 / 60);
      angles.push(Math.atan2(particles.path[1] - y, particles.path[0] - x) * 180 / Math.PI);
    }
    expect(Math.max(...angles)).toBeGreaterThan(8);
    expect(Math.min(...angles)).toBeLessThan(-8);
    expect(Math.max(...angles.map(Math.abs))).toBeLessThan(12);
    expect(Math.abs(angles.reduce((sum, a) => sum + a, 0) / angles.length)).toBeLessThan(2);
    const { path } = particles;
    expect(path[0] - path[TRAIL * 2]).toBeGreaterThan(120); // long
  });

  it("keeps the same density when only a corner of the screen has wind", () => {
    const wind = groundWind(grid, everywhere(20, 270), DAY), view = groundView(camera(), 800, 600);
    const flowing = (skip?: (lng: number, lat: number) => boolean) => {
      const particles = createWindParticles(300), shown = screenWind(view, wind, skip);
      for (let i = 0; i < 300; i++) stepWind(particles, shown, size, 1 / 60);
      return heads(particles).length;
    };
    const all = flowing(), corner = flowing((lng, lat) => lng < 4.55 || lat < 46.52);
    expect(corner).toBeGreaterThan(0);
    expect(corner).toBeLessThan(all / 4);
  });

  it("never enters unknown air", () => {
    const particles = createWindParticles(50), wind = field([[null, 270], [20, 270], [20, 270], [20, 270]]);
    for (let i = 0; i < 100; i++) stepWind(particles, wind, size, 1 / 60);
    expect(heads(particles)).toEqual([]);
  });

  it("moves a tenth of a second at most after a long gap", () => {
    const particles = createWindParticles(1), wind = field(Array(4).fill([20, 270]));
    stepWind(particles, wind, size, 0, () => 0.5);
    stepWind(particles, wind, size, 3600, () => 0.5);
    expect(particles.path[0] - 400).toBeCloseTo(flowSpeed(20) * 0.1, 3);
  });
});

describe("request", () => {
  const reply = (body: unknown, ok = true) => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => ({ ok, status: ok ? 200 : 502, json: async () => body }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  const load = () => fetchWind(grid, "2026-09-20", new AbortController().signal);

  it("asks for the lattice and rejects failures and short bodies, but not a day without data", async () => {
    const fetch = reply(everywhere(10, 270));
    await expect(load()).resolves.toMatchObject({ time: expect.any(Array) });
    expect(fetch.mock.calls[0][0]).toBe("/api/wind?west=4&south=46&step=1&cols=2&rows=2&date=2026-09-20");
    reply(everywhere(10, 270), false);
    await expect(load()).rejects.toThrow("wind: 502");
    reply({ ...everywhere(10, 270), speed: [[1]] });
    await expect(load()).rejects.toThrow("wind: body");
    reply(steady(Array(4).fill([null, null])));
    await expect(load()).resolves.toMatchObject({ time: expect.any(Array) });
  });
});
