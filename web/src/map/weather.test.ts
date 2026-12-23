import { afterEach, expect, it, vi } from "vitest";
import { fetchWeather, vintagePresets, weatherAt, weatherEffect, weatherURL, type WeatherHours, type WeatherSample } from "./weather";

// Barossa: hours start at half past in UTC.
const start = Date.parse("2003-02-10T13:30:00Z") / 1000;
const series = (first: number) => [first, first + 1, first + 2];
const hours: WeatherHours = {
  source: "archive", timezone: "Australia/Adelaide", time: [start, start + 3600, start + 7200],
  temperature: series(20), precipitation: series(1), snowfall: [0, 0, 0], wind_speed: series(5), wind_direction: series(90),
  cloud_cover: [10, null, 30], humidity: series(50), weather_code: [0, 61, 63],
};
const sample = (values: Partial<WeatherSample>): WeatherSample => ({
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

it("draws nothing for unknown values", () => {
  const unknown = Object.fromEntries(Object.keys(sample({})).map(key => [key, null])) as WeatherSample;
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
  reply({ error: "weather_disabled" }, 503);
  await expect(fetchWeather("/x", signal)).rejects.toThrow("503");
  reply({ ...hours, cloud_cover: [1] });
  await expect(fetchWeather("/x", signal)).rejects.toThrow("body");
});

it("offers European events only where they happened, and the last harvest of the hemisphere", () => {
  const dates = (lat: number, lng: number, today: `${number}-${number}-${number}`) => vintagePresets(lat, lng, today).map(p => p.date);
  expect(dates(47, 4.8, "2026-12-23")).toEqual(["2021-04-08", "2003-08-12", "2026-09-20"]);
  expect(dates(38.5, -122.4, "2026-09-19")).toEqual(["2025-09-20"]);
  expect(dates(-34.5, 139, "2026-03-15")).toEqual(["2026-03-15"]);
});
