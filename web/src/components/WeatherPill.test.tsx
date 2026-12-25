import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import type { Weather } from "./useWeather";
import { WeatherPill } from "./WeatherPill";

afterEach(() => { setLocale("ko"); });

const ready = (temperature: number | null, weather_code: number | null = 2): Weather => ({
  status: "ready", instant: 0, timezone: "Europe/Paris",
  sample: { resolution: "hourly", source: "met", temperature, precipitation: 0, snowfall: 0, wind_speed: 5, wind_direction: 90, cloud_cover: 40, humidity: 60, weather_code },
});
const render = (weather: Weather, on = false) => renderToStaticMarkup(<WeatherPill weather={weather} on={on} onToggle={() => {}} />);
const text = (html: string) => html.replace(/<[^>]*>/g, "").trim();

it.each([
  ["fr", "Météo"], ["it", "Meteo"], ["es", "Tiempo"], ["en", "Weather"], ["ja", "天気"], ["ko", "날씨"],
] as const)("shows the temperature and the label in %s", async (locale, label) => {
  await setLocale(locale);
  expect(text(render(ready(9.4)))).toBe(`9°C ${label}`);
  expect(render(ready(9.4))).toContain("weather-pill-live");
});

it.each([
  ["loading", { status: "loading" }], ["error", { status: "error" }], ["none", { status: "none" }],
  ["missing", { status: "missing", instant: 0 }], ["no temperature", ready(null)], ["not a number", ready(NaN)],
  ["undefined", ready(undefined as unknown as null)],
] as [string, Weather][])("keeps only the icon and the label: %s", (_, weather) => {
  const html = render(weather);
  expect(text(html)).toBe("날씨");
  expect(html).toContain("<svg");
  expect(html).not.toMatch(/°C|NaN|undefined|--|weather-pill-live/);
});

it("rounds to whole degrees without a negative zero", () => {
  expect(text(render(ready(-0.3)))).toBe("0°C 날씨");
  expect(text(render(ready(-7.6)))).toBe("-8°C 날씨");
});

it("says whether the panel is open", () => {
  expect(render(ready(9))).toMatch(/aria-pressed="false" aria-expanded="false"/);
  expect(render(ready(9), true)).toMatch(/aria-pressed="true" aria-expanded="true"/);
});

it("draws another icon for each kind of weather", () => {
  const icon = (code: number | null) => render(ready(9, code)).match(/<svg.*<\/svg>/)![0];
  expect(new Set([0, 2, 3, 45, 61, 73, 95].map(icon)).size).toBe(7);
  expect(icon(null)).toBe(icon(2));
});
