import { afterEach, expect, it, vi } from "vitest";
import { fetchWeather, hazeAlpha, vintagePresets, weatherAt, weatherEffect, weatherURL, type WeatherHours, type WeatherSample } from "./weather";

const start = Date.parse("2003-02-10T13:00:00Z") / 1000;
const series = (first: number) => [first, first + 1, first + 2];
const hours: WeatherHours = {
  resolution: "hourly", timezone: "Australia/Adelaide", time: [start, start + 3600, start + 7200], source: ["nasa", null, "met"],
  temperature: series(20), precipitation: series(1), snowfall: [0, 0, 0], wind_speed: series(5), wind_direction: series(90),
  cloud_cover: [10, null, 30], humidity: series(50), weather_code: [0, 61, 63],
};
const daily: WeatherHours = {
  resolution: "daily", timezone: "Europe/Paris", time: [Date.parse("1985-07-14") / 1000], source: ["nasa"],
  temperature: [21], precipitation: [24], snowfall: [0], wind_speed: [9], wind_direction: [270],
  cloud_cover: [70], humidity: [66], weather_code: [61],
};
const sample = (values: Partial<WeatherSample>): WeatherSample => ({
  resolution: "hourly", source: "nasa",
  temperature: 10, precipitation: 0, snowfall: 0, wind_speed: 0, wind_direction: 0, cloud_cover: 0, humidity: 50, weather_code: 0, ...values,
});
afterEach(() => vi.unstubAllGlobals());

it("reads the nearest hour, but rain from the hour that contains the moment", () => {
  const at = weatherAt(hours, (start + 600) * 1000)!;
  expect(at.temperature).toBe(20);
  expect(at.precipitation).toBe(2);
  expect(at.weather_code).toBe(61);
  expect(weatherAt(hours, (start + 3000) * 1000)!.temperature).toBe(21);
  expect(weatherAt(hours, (start + 3600) * 1000)!.cloud_cover).toBeNull();
});

it("matches a dry sky to the cloud cover of the same hour", () => {
  const dry = { ...hours, weather_code: [3, 1, 0], cloud_cover: [95, 20, 0] };
  expect(weatherAt(dry, (start + 600) * 1000)).toMatchObject({ weather_code: 3, cloud_cover: 95 });
  // The rain that ended at the last timestamp is over.
  const over = { ...hours, weather_code: [61, 2, 0] };
  expect(weatherAt(over, (start + 600) * 1000)!.weather_code).toBe(2);
});

it("names the source of the nearest hour, none where nobody has data", () => {
  const sources = [600, 3000, 7200].map(seconds => weatherAt(hours, (start + seconds) * 1000)!.source);
  expect(sources).toEqual(["nasa", null, "met"]);
});

it("gives a daily entry for any moment and draws its totals as an hourly rate", () => {
  const day = weatherAt(daily, Date.parse("1985-07-14T21:00:00Z"))!;
  expect(day).toMatchObject({ resolution: "daily", source: "nasa", temperature: 21, precipitation: 24 });
  expect(weatherEffect(day).rain).toBeCloseTo(weatherEffect(sample({ precipitation: 1 })).rain);
  const snow = weatherEffect(sample({ resolution: "daily", precipitation: 24, snowfall: 16.8 }));
  expect(snow.snow).toBeCloseTo(weatherEffect(sample({ snowfall: 0.7 })).snow);
  expect(snow.rain).toBe(0);
});

it("has no conditions outside the loaded hours", () => {
  expect(weatherAt(hours, start * 1000)?.temperature).toBe(20);
  expect(weatherAt(hours, (start - 1) * 1000)).toBeNull();
  expect(weatherAt(hours, (start + 7201) * 1000)).toBeNull();
});

it("splits rain from snow and turns wind to where it blows", () => {
  expect(weatherEffect(sample({ precipitation: 4 }))).toMatchObject({ snow: 0, rain: expect.closeTo(0.77, 1) });
  const snow = weatherEffect(sample({ precipitation: 1, snowfall: 0.7 }));
  expect(snow.rain).toBe(0);
  expect(snow.snow).toBeGreaterThan(0.3);
  expect(weatherEffect(sample({ wind_direction: 270, wind_speed: 30 }))).toMatchObject({ windToward: 90, windSpeed: 30 });
  expect(weatherEffect(sample({ weather_code: 45 })).mist).toBeGreaterThan(0);
});

it("keeps 0.1 mm faint, grows with the amount and ignores a trace", () => {
  const rain = [0, 0.04, 0.1, 0.5, 2, 8, 40].map(precipitation => weatherEffect(sample({ precipitation })).rain);
  expect(rain.slice(0, 2)).toEqual([0, 0]);
  expect(rain[2]).toBeGreaterThan(0);
  expect(rain[2]).toBeLessThan(0.2);
  for (let i = 3; i < 6; i++) expect(rain[i]).toBeGreaterThan(rain[i - 1] + 0.1);
  expect(rain.slice(5)).toEqual([1, 1]);
});

it("keeps the stacked haze at or under 0.35, thicker toward a tilted horizon, and absent in clear air", () => {
  for (const pitch of [0, 60, 85]) for (const night of [false, true]) {
    const { cloud, top, bottom, puff } = hazeAlpha({ mist: 1, cloud: 1 }, pitch, night);
    for (const veil of [top, bottom]) expect(1 - (1 - cloud) * (1 - veil) * (1 - puff)).toBeLessThanOrEqual(0.35);
  }
  expect(hazeAlpha({ mist: 1, cloud: 1 }, 60, false).top).toBeGreaterThan(hazeAlpha({ mist: 1, cloud: 1 }, 0, false).top);
  expect(hazeAlpha({ mist: 0, cloud: 0 }, 60, true)).toEqual({ cloud: 0, top: 0, bottom: 0, puff: 0 });
});

it("draws nothing for unknown values", () => {
  const unknown = sample({ temperature: null, precipitation: null, snowfall: null, wind_speed: null, wind_direction: null,
    cloud_cover: null, humidity: null, weather_code: null });
  expect(weatherEffect(unknown)).toMatchObject({ rain: 0, snow: 0, mist: 0, cloud: 0, windSpeed: 0 });
});

it("shares one request within a grid cell", () => {
  expect(weatherURL(47.04, 4.84, "2003-08-12")).toBe("/api/weather?lat=47.0&lon=4.8&date=2003-08-12");
  expect(weatherURL(46.96, 4.76, "2003-08-12")).toBe(weatherURL(47.04, 4.84, "2003-08-12"));
  expect(weatherURL(-0.01, -0.01, "2003-08-12")).toContain("lat=0.0&lon=0.0");
});

it("rejects failed and misaligned responses", async () => {
  const signal = new AbortController().signal;
  const reply = (body: unknown, status = 200) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));
  reply(hours);
  await expect(fetchWeather("/x", signal)).resolves.toEqual(hours);
  reply(daily);
  await expect(fetchWeather("/x", signal)).resolves.toEqual(daily);
  reply({ error: "weather_busy" }, 503);
  await expect(fetchWeather("/x", signal)).rejects.toThrow("503");
  for (const body of [{ ...hours, cloud_cover: [1] }, { ...hours, source: "archive" }, { ...hours, resolution: undefined }, { ...hours, resolution: "daily" }]) {
    reply(body);
    await expect(fetchWeather("/x", signal)).rejects.toThrow("body");
  }
});

it("offers European events only where they happened, and the last harvest of the hemisphere", () => {
  const dates = (lat: number, lng: number, today: `${number}-${number}-${number}`) => vintagePresets(lat, lng, today).map(p => p.date);
  expect(dates(47, 4.8, "2026-12-23")).toEqual(["2021-04-08", "2003-08-12", "2026-09-20"]);
  expect(dates(38.5, -122.4, "2026-09-19")).toEqual(["2025-09-20"]);
  expect(dates(-34.5, 139, "2026-03-15")).toEqual(["2026-03-15"]);
});
