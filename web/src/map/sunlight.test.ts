import { describe, expect, it } from "vitest";
import {
  defaultSunlight, equationOfTime, formatSunlight, hillshadeDirection, lastWeatherDate, readSkyParam, readSunlightParam, resolveSun, SEASON_DATES, solarClock, solarInstant,
  solarPosition, sunCompass, SUN_MAX, SUN_MIN, SUN_STEP, sunLightPosition, writeSkyParam, writeSunlightParam,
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

describe("solar time and UTC", () => {
  const minutesOff = (a: number, b: string) => Math.abs(a - Date.parse(b)) / 60_000;

  // Published equation-of-time extremes and zero crossing.
  it.each([["2021-02-11", -14.2], ["2021-04-15", 0], ["2021-07-26", -6.5], ["2021-11-03", 16.4]])(
    "equation of time on %s", (date, minutes) => {
      expect(Math.abs(equationOfTime(Date.parse(date)) - minutes)).toBeLessThan(1);
    });

  // NOAA solar noon: longitude and the equation of time both count, civil time zones do not.
  it.each([
    ["Beaune, summer time", "2003-08-12", 4.84, "2003-08-12T11:45:40Z"],
    ["Napa", "2021-11-03", -122.3, "2021-11-03T19:52:48Z"],
    ["Barossa, UTC+10:30", "2003-02-11", 139, "2003-02-11T02:58:12Z"],
    ["Marlborough, UTC noon is the previous day", "2021-04-15", 173.9, "2021-04-15T00:24:24Z"],
  ] as const)("solar noon at %s", (_, date, lng, utc) => {
    expect(minutesOff(solarInstant(date, 720, lng), utc)).toBeLessThan(1.5);
  });

  it("converts back to the same solar date and minute", () => {
    for (const lng of [-122.3, 4.84, 139, 179.9]) {
      for (const date of ["1981-01-01", "2020-02-29", "2021-12-31"] as const) {
        for (const minutes of [0, 5, 720, 1439]) {
          const clock = solarClock(solarInstant(date, minutes, lng) + 1000, lng);
          const drift = (Date.parse(clock.date) - Date.parse(date)) / 60_000 + clock.minutes - minutes;
          expect(Math.abs(drift)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("resolves live to the solar day where the map is", () => {
    const now = Date.parse("2026-12-23T23:30:00Z");
    const live = { on: true, date: "live", minutes: 0 } as const;
    expect(resolveSun(live, 139, now).date).toBe("2026-12-24");
    expect(resolveSun(live, -122.3, now).date).toBe("2026-12-23");
    expect(resolveSun({ ...live, date: "0621", minutes: 900 }, 139, now)).toEqual({ on: true, date: "0621", minutes: 900 });
  });

  it("ends the pickable dates nine days ahead", () => {
    expect(lastWeatherDate("2026-12-23")).toBe("2027-01-01");
  });

  it("uses the declination of the actual day", () => {
    expect(solarPosition(47.2, 5, "2021-06-21", 720)).toEqual(solarPosition(47.2, 5, "0621", 720));
    expect(solarPosition(47.2, 5, "2021-04-08", 720).elevation).toBeCloseTo(50, 0);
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

  it("round-trips dated and live links", () => {
    const dated = { on: true, date: "2021-04-08", minutes: 1437 } as const;
    expect(writeSunlightParam(dated)).toBe("2021-04-08-2357");
    expect(readSunlightParam("2021-04-08-2357")).toEqual({ date: "2021-04-08", minutes: 1437 });
    expect(writeSunlightParam({ ...dated, date: "live" })).toBe("live");
    expect(readSunlightParam("live")?.date).toBe("live");
  });

  it("round-trips the extras and ignores unknown ones", () => {
    const base = defaultSunlight(47);
    expect(writeSkyParam(base)).toBe("");
    for (const extras of [{ wind: true }, { cyclones: true, fx: "off" }, { wind: true, cyclones: true, fx: "lite" }] as const) {
      expect(readSkyParam(writeSkyParam({ ...base, ...extras }))).toEqual(extras);
    }
    expect(readSkyParam("wind.max.<x>")).toEqual({ wind: true });
    expect(readSkyParam(null)).toEqual({});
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

  it.each([null, "", "0221-1500", "0621-550", "0621-0560", "0621-2400", "1221-1960",
    "2023-02-29-1200", "1980-12-31-1200", "2021-4-8-0600", "Live", "0621-15:00", "0621-1500x"])("rejects %s", value => {
    expect(readSunlightParam(value)).toBeNull();
  });

  it("formats dates and padded times without using the browser timezone", () => {
    const state = { ...defaultSunlight(47), minutes: 360 };
    expect(formatSunlight(state, "ko")).toBe("6월 21일 · 06:00");
    expect(formatSunlight(state, "ja")).toBe("6月21日 · 06:00");
    expect(formatSunlight(state, "en")).toBe("Jun 21 · 06:00");
  });
});
