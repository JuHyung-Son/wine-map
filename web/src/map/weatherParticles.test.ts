import { describe, expect, it } from "vitest";
import {
  createParticles, eachParticle, EDGE, FX_CAP, fxCounts, fxVelocity, hazeAlpha, MAX_STEP, mistPuffs, screenWind,
  stepParticles, type FxCounts, type FxEffect, type FxParticles,
} from "./weatherParticles";

const calm: FxEffect = { rain: 0, snow: 0, mist: 0, cloud: 0, windSpeed: 0, windToward: 0 };
const size = { width: 800, height: 600 };
const total = (counts: FxCounts) => counts.rain + counts.snow + counts.wind;

function seeded() {
  let state = 7;
  return createParticles(() => (state = state * 16807 % 2147483647) / 2147483647);
}

function positions(particles: FxParticles, kind: "rain" | "snow" | "wind", count: number) {
  const found: { x: number; y: number }[] = [];
  eachParticle(particles, kind, count, size, (x, y) => found.push({ x, y }));
  return found;
}

describe("particle counts", () => {
  it("draws nothing in dry, calm air, however cloudy or misty", () => {
    expect(total(fxCounts({ ...calm, mist: 1, cloud: 1, windSpeed: 20 }, "on"))).toBe(0);
  });

  it("adds a few wind streaks above 20 km/h, and only while it is dry", () => {
    const dry = fxCounts({ ...calm, windSpeed: 30 }, "on");
    expect(dry.wind).toBeGreaterThan(0);
    expect(fxCounts({ ...calm, windSpeed: 200 }, "on").wind).toBeLessThanOrEqual(40);
    expect(fxCounts({ ...calm, windSpeed: 30, rain: 0.5 }, "on").wind).toBe(0);
  });

  it("never passes the cap, and lite draws about a third", () => {
    for (const effect of [
      { ...calm, rain: 1 }, { ...calm, snow: 1 }, { ...calm, rain: 1, snow: 1, windSpeed: 90 }, { ...calm, rain: 9 },
    ]) {
      const on = total(fxCounts(effect, "on")), lite = total(fxCounts(effect, "lite"));
      expect(on).toBeLessThanOrEqual(FX_CAP);
      expect(on).toBeGreaterThan(FX_CAP * 0.95);
      expect(lite / on).toBeCloseTo(1 / 3, 1);
      expect(total(fxCounts(effect, "off"))).toBe(0);
    }
  });

  it("shows more drops in heavier rain and still shows a drizzle in lite", () => {
    const drizzle = fxCounts({ ...calm, rain: 0.05 }, "lite").rain;
    expect(drizzle).toBeGreaterThan(10);
    expect(fxCounts({ ...calm, rain: 0.8 }, "lite").rain).toBeGreaterThan(drizzle);
  });
});

describe("screen wind", () => {
  // x to the right, y down. Bearing 90 puts east at the top of the screen.
  it.each([
    [0, 0, 0, -1], [90, 0, 1, 0], [180, 0, 0, 1], [270, 0, -1, 0],
    [90, 90, 0, -1], [0, 90, -1, 0], [0, 180, 0, 1], [0, -90, 1, 0], [350, 350, 0, -1],
  ])("points air moving toward %i at bearing %i along (%i, %i)", (toward, bearing, x, y) => {
    const wind = screenWind(toward, bearing);
    expect(wind.x).toBeCloseTo(x);
    expect(wind.y).toBeCloseTo(y);
  });

  it("flattens motion toward the horizon in 3D and leaves sideways motion alone", () => {
    expect(screenWind(0, 0, 60).y).toBeCloseTo(-0.5);
    expect(screenWind(90, 0, 60).x).toBeCloseTo(1);
  });

  it("slants rain with the wind while it keeps falling", () => {
    const east = fxVelocity({ ...calm, rain: 1, windSpeed: 40, windToward: 90 }, 0, 0).rain;
    const west = fxVelocity({ ...calm, rain: 1, windSpeed: 40, windToward: 270 }, 0, 0).rain;
    expect(east.x).toBeGreaterThan(0);
    expect(west.x).toBeCloseTo(-east.x);
    expect(east.y).toBeGreaterThan(Math.abs(east.x));
  });
});

describe("stepping", () => {
  const storm = { ...calm, rain: 1, windSpeed: 60, windToward: 270 };
  const counts = fxCounts(storm, "on");
  const velocity = fxVelocity(storm, 0, 0);

  it("wraps at every edge, so the screen stays evenly filled", () => {
    for (const windToward of [0, 90, 180, 270]) {
      const effect = { ...calm, windSpeed: 60, windToward };
      const wind = fxCounts(effect, "on"), rain = { rain: FX_CAP, snow: FX_CAP, wind: wind.wind };
      const particles = seeded();
      for (let i = 0; i < 900; i++) stepParticles(particles, rain, fxVelocity(effect, 0, 0), size, 1 / 60);
      for (const kind of ["rain", "snow", "wind"] as const) {
        for (const { x, y } of positions(particles, kind, rain[kind])) {
          expect(x).toBeGreaterThanOrEqual(-EDGE);
          expect(x).toBeLessThanOrEqual(size.width + EDGE);
          expect(y).toBeGreaterThanOrEqual(-EDGE);
          expect(y).toBeLessThanOrEqual(size.height + EDGE);
        }
      }
      const drops = positions(particles, "rain", FX_CAP);
      const upperLeft = drops.filter(({ x, y }) => x < size.width / 2 && y < size.height / 2).length;
      expect(upperLeft / FX_CAP).toBeGreaterThan(0.15);
      expect(upperLeft / FX_CAP).toBeLessThan(0.35);
    }
  });

  it("treats a long gap as one short step and ignores a clock that runs backwards", () => {
    const start = seeded(), short = seeded(), long = seeded(), back = seeded();
    stepParticles(short, counts, velocity, size, MAX_STEP);
    stepParticles(long, counts, velocity, size, 3600);
    stepParticles(back, counts, velocity, size, -5);
    expect(positions(long, "rain", 50)).toEqual(positions(short, "rain", 50));
    expect(positions(short, "rain", 50)).not.toEqual(positions(start, "rain", 50));
    expect(positions(back, "rain", 50)).toEqual(positions(start, "rain", 50));
  });
});

describe("haze", () => {
  it("keeps the stacked alpha at or under 0.35 anywhere", () => {
    let highest = 0;
    for (const mist of [0, 0.5, 1, 5]) for (const cloud of [0, 1, 5]) for (const pitch of [0, 60, 85]) for (const night of [false, true]) {
      const alpha = hazeAlpha({ ...calm, mist, cloud }, pitch, night);
      for (const veil of [alpha.top, alpha.bottom]) {
        highest = Math.max(highest, 1 - (1 - alpha.cloud) * (1 - veil) * (1 - alpha.puff));
      }
    }
    expect(highest).toBeLessThanOrEqual(0.35);
    expect(highest).toBeGreaterThan(0.25);
  });

  it("never lets neighbouring puffs add up to more than one, and covers the full width", () => {
    for (const screen of [size, { width: 390, height: 844 }, { width: 2560, height: 1080 }]) {
      for (let drift = -3000; drift <= 3000; drift += 170) {
        const { radius, xs } = mistPuffs(drift, screen);
        for (let x = 0; x <= screen.width; x += 10) {
          const strength = xs.reduce((sum, puff) => sum + Math.max(0, 1 - Math.abs(x - puff) / radius), 0);
          expect(strength).toBeCloseTo(1, 6);
        }
      }
    }
  });

  it("thickens the top with pitch and the cloud tone at night, and is absent in clear air", () => {
    const misty = { ...calm, mist: 1, cloud: 1 };
    expect(hazeAlpha(misty, 60, false).top).toBeGreaterThan(hazeAlpha(misty, 0, false).top);
    expect(hazeAlpha(misty, 0, true).cloud).toBeGreaterThan(hazeAlpha(misty, 0, false).cloud);
    expect(hazeAlpha(calm, 60, true)).toEqual({ cloud: 0, top: 0, bottom: 0, puff: 0 });
  });
});
