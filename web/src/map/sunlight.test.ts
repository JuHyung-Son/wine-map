import { describe, expect, it } from "vitest";
import {
  defaultSunlight, formatSunlight, hillshadeDirection, readSunlightParam, SEASON_DATES,
  solarPosition, sunCompass, SUN_MAX, SUN_MIN, SUN_STEP, sunLightPosition, writeSunlightParam,
} from "./sunlight";

describe("local solar time", () => {
  it.each([
    [47.2, "0621", 180, 66.25],
    [47.2, "1221", 180, 19.35],
    [-34.5, "0621", 0, 32.05],
    [-34.5, "1221", 0, 78.95],
    [47.2, "0321", 180, 42.4],
    [-34.5, "0921", 0, 55.7],
  ] as const)("noon at %s° on %s", (lat, date, bearing, height) => {
    const sun = solarPosition(lat, 0, date, 720);
    expect(sun.azimuth).toBeCloseTo(bearing);
    expect(sun.elevation).toBeCloseTo(height, 1);
  });

  it("illuminates east before noon and west after noon in either hemisphere", () => {
    for (const lat of [47.2, -34.5]) {
      for (const date of SEASON_DATES) {
        const morning = solarPosition(lat, 5, date, 540);
        const afternoon = solarPosition(lat, 5, date, 900);
        expect(morning.azimuth).toBeGreaterThan(0);
        expect(morning.azimuth).toBeLessThan(180);
        expect(afternoon.azimuth).toBeCloseTo(360 - morning.azimuth);
        expect(afternoon.elevation).toBeCloseTo(morning.elevation);
        expect(solarPosition(lat, -122, date, 540)).toEqual(morning);
      }
    }
    expect(solarPosition(47.2, 5, "1221", 540).azimuth).toBeGreaterThan(90);
  });

  it("preserves negative winter elevations and maps bearings to the two distinct MapLibre conventions", () => {
    expect(solarPosition(47.2, 5, "1221", 360).elevation).toBeLessThan(0);
    expect(solarPosition(-34.5, 139, "0621", 1200).elevation).toBeLessThan(0);
    expect(sunLightPosition(180, 66)).toEqual([1.5, 90, 24]);
    expect(sunLightPosition(0, 79)).toEqual([1.5, -90, 11]);
    expect(hillshadeDirection(90)).toBe(90);
  });
});

describe("sunlight controls", () => {
  it.each([
    [0, 90, "북", 270], [22.5, 0, "북동", 22.5], [90, -30, "동", 120],
    [135, 45, "남동", 90], [180, 180, "남", 0], [225, -180, "남서", 45],
    [270, 0, "서", 270], [315, 15, "북서", 300], [359, -1, "북", 0],
  ] as const)("keeps %s° geographic while rotating the dial by minus %s°", (azimuth, bearing, direction, screenAngle) => {
    expect(sunCompass(azimuth, bearing)).toEqual({ direction, screenAngle });
  });

  it("starts disabled at 15:00 in the local summer", () => {
    expect(defaultSunlight(47)).toEqual({ on: false, date: "0621", minutes: 900 });
    expect(defaultSunlight(-34)).toEqual({ on: false, date: "1221", minutes: 900 });
  });

  it("round-trips every selectable clock value", () => {
    for (const date of SEASON_DATES) {
      for (let minutes = SUN_MIN; minutes <= SUN_MAX; minutes += SUN_STEP) {
        const value = writeSunlightParam({ date, minutes, on: true });
        expect(readSunlightParam(value)).toEqual({ date, minutes });
      }
    }
    expect(readSunlightParam("0321-0610")).toEqual({ date: "0321", minutes: 370 });
    expect(writeSunlightParam(defaultSunlight(47))).toBe("0621-1500");
  });

  it.each([null, "", "0221-1500", "0621-550", "0621-0550", "0621-0560", "1221-1960",
    "1221-2010", "1221-1851", "0621-15:00", "0621-1500x"])("rejects %s", value => {
    expect(readSunlightParam(value)).toBeNull();
  });

  it("formats dates and padded times without using the browser timezone", () => {
    const state = { ...defaultSunlight(47), minutes: 360 };
    expect(formatSunlight(state, "ko")).toBe("6월 21일 · 06:00");
    expect(formatSunlight(state, "ja")).toBe("6月21日 · 06:00");
    expect(formatSunlight(state, "en")).toBe("Jun 21 · 06:00");
  });
});
