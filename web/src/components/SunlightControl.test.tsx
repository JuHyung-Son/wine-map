import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { setLocale } from "../locale";
import { defaultSunlight } from "../map/sunlight";
import { SunlightControl } from "./SunlightControl";

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("ko");
});

const NOW = Date.parse("2026-12-23T12:00:00Z");
function render(on: boolean, reduced = false, minutes = 360, bearing = 0, extra: Partial<Parameters<typeof SunlightControl>[0]> = {}) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  const state = { ...defaultSunlight(-34), on, date: "0621", minutes } as const;
  return renderToStaticMarkup(<SunlightControl state={state} view={state} weather={{ status: "none" }} fx="lite" now={NOW} windStatus="far"
    onChange={() => {}} bearing={bearing} lat={-34} lng={139} narrow {...extra} />);
}

it("keeps the date and slider out of the tab order while disabled", () => {
  const html = render(false);
  expect(html).toContain('aria-pressed="false"');
  expect(html).not.toContain("<input");
});

it.each([
  ["ko", "날씨", "태양 위치와 음영", "6월 21일", "현지 태양시", "해가 지평선 아래"],
  ["en", "Weather", "Sun position and shading", "Jun 21", "Local solar time", "Sun below horizon"],
  ["ja", "天気", "太陽の位置と陰影", "6月21日", "現地太陽時", "太陽が地平線の下"],
] as const)("renders solar-time controls and the winter hint in %s", (locale, ...labels) => {
  setLocale(locale);
  const html = render(true);
  for (const label of labels) expect(html).toContain(label);
  expect(html).toContain("sunlight-hint");
  expect(html).not.toContain("rotate(");
  expect(html).toContain('role="radiogroup"');
  expect(html.match(/type="radio"/g)).toHaveLength(4);
  expect(html).toContain('aria-valuetext="06:00"');
  expect(html).toContain('min="0" max="1380" step="10"');
  expect(html).toContain("▶");
  expect(render(true, true)).not.toContain("▶");
});

it.each([["ko", "북"], ["en", "N"], ["ja", "北"]] as const)(
  "keeps the noon label geographic as the map turns in %s", (locale, north) => {
    setLocale(locale);
    const html = render(true, false, 720, 90);
    expect(html).toContain(north + " · 33°");
    expect(html).toContain("rotate(270 24 24)");
    expect(html).not.toContain("sunlight-hint");
  },
);

it.each([
  ["ko", "비", "강수", "바람", "구름양", "날씨 효과", "라이트", "2021 서리", "2003 폭염", "2026 수확기"],
  ["en", "Rain", "Precip.", "Wind", "Cloud", "Weather effects", "Lite", "2021 frost", "2003 heatwave", "2026 harvest"],
  ["ja", "雨", "降水", "風", "雲量", "天気エフェクト", "ライト", "2021 霜害", "2003 猛暑", "2026 収穫期"],
] as const)("shows the weather in the vineyard's civil time in %s", (locale, ...labels) => {
  setLocale(locale);
  const instant = Date.parse("2003-08-12T12:00:00Z");
  const html = render(true, false, 720, 0, { lat: 47, lng: 4.84, weather: {
    status: "ready", instant, source: "archive", timezone: "Europe/Paris",
    sample: { temperature: 31.25, precipitation: 1.2, snowfall: 0, wind_speed: 12, wind_direction: 270, cloud_cover: null, humidity: 40, weather_code: 61 },
  } });
  for (const label of labels) expect(html).toContain(label);
  expect(html).toContain("14:00"); // CEST, not the solar slider's 12:00
  expect(html).toContain("1.2 mm");
  expect(html).toContain("12 km/h");
  expect(html).toContain("<dd>–</dd>"); // unknown cloud is not 0%
  expect(html).toContain("https://open-meteo.com/");
  if (locale !== "ko") expect(html).not.toMatch(/[가-힣]/);
});

it("says so when the weather is unavailable and hides the effect buttons", () => {
  setLocale("en");
  const html = render(true, false, 720, 0, { weather: { status: "error" } });
  expect(html).toContain("Weather is unavailable.");
  expect(html).not.toContain("Weather effects");
});

it("offers wind only for a dated moment, and explains it once on", () => {
  setLocale("en");
  expect(render(true)).not.toContain("Wind flow");
  const dated = { ...defaultSunlight(-34), on: true, date: "2003-08-12", minutes: 720 } as const;
  expect(render(true, false, 720, 0, { state: dated, view: dated })).toContain("Wind flow");
  const windy = { ...dated, wind: true };
  expect(render(true, false, 720, 0, { state: windy, view: windy })).toContain("Zoom in to see the wind.");
});
