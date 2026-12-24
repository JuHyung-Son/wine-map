import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { setLocale } from "../locale";
import { defaultSunlight } from "../map/sunlight";
import { onMapTap, SunlightControl, WeatherSheet, WeatherToggle } from "./SunlightControl";
import type { Weather } from "./useWeather";

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("ko");
});

const NOW = Date.parse("2026-12-23T12:00:00Z");
const ready = (instant: string, sample: Partial<Extract<Weather, { status: "ready" }>["sample"]> = {}): Weather => ({
  status: "ready", instant: Date.parse(instant), timezone: "Europe/Paris",
  sample: { resolution: "hourly", source: "nasa", temperature: 31.25, precipitation: 1.2, snowfall: 0, wind_speed: 12, wind_direction: 270,
    cloud_cover: null, humidity: 40, weather_code: 61, ...sample },
});
function render(on: boolean, reduced = false, minutes = 360, bearing = 0, extra: Partial<Parameters<typeof SunlightControl>[0]> = {}) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  const state = { ...defaultSunlight(-34), on, date: "0621", minutes } as const;
  return renderToStaticMarkup(<SunlightControl map={null} state={state} view={state} weather={{ status: "none" }} now={NOW} windStatus="far"
    onChange={() => {}} bearing={bearing} lat={-34} lng={139} narrow={false} {...extra} />);
}

it("keeps the date and slider out of the tab order while disabled", () => {
  expect(render(false)).not.toContain("<input");
});

it.each([
  ["ko", "날씨"], ["en", "Weather"], ["ja", "天気"], ["fr", "Météo"], ["it", "Meteo"], ["es", "Tiempo"],
] as const)("names the icon-only toolbar button in %s", async (locale, label) => {
  await setLocale(locale);
  const html = renderToStaticMarkup(<WeatherToggle on={false} onToggle={() => {}} />);
  expect(html).toContain(`aria-label="${label}"`);
  expect(html).toContain('aria-pressed="false"');
  expect(html.replace(/<[^>]*>/g, "")).toBe("");
  expect(renderToStaticMarkup(<WeatherToggle on onToggle={() => {}} />)).toContain('aria-pressed="true"');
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
  ["ko", "비", "강수", "바람", "구름양", "2021 서리", "2003 폭염", "2026 수확기"],
  ["en", "Rain", "Precip.", "Wind", "Cloud", "2021 frost", "2003 heatwave", "2026 harvest"],
  ["ja", "雨", "降水", "風", "雲量", "2021 霜害", "2003 猛暑", "2026 収穫期"],
] as const)("shows the weather in the vineyard's civil time in %s", (locale, ...labels) => {
  setLocale(locale);
  const html = render(true, false, 720, 0, { lat: 47, lng: 4.84, weather: ready("2003-08-12T12:00:00Z") });
  for (const label of labels) expect(html).toContain(label);
  expect(html).toContain("14:00"); // CEST, not the solar slider's 12:00
  expect(html).toContain("1.2 mm");
  expect(html).toContain("12 km/h");
  expect(html).toContain("<dd>–</dd>"); // unknown cloud is not 0%
  if (locale !== "ko") expect(html).not.toMatch(/[가-힣]/);
});

it("credits whoever the shown hour came from", () => {
  setLocale("en");
  const credit = (source: "met" | "nasa") => render(true, false, 720, 0, { weather: ready("2026-12-24T12:00:00Z", { source }) })
    .match(/<p class="sunlight-credit">.*?<\/p>/)![0];
  const licence = "https://creativecommons.org/licenses/by/4.0/";
  expect(credit("met")).toContain('href="https://api.met.no/"');
  expect(credit("met")).toContain("Data from MET Norway");
  expect(credit("met")).toContain(licence);
  expect(credit("met")).not.toContain("NASA");
  expect(credit("nasa")).toContain('href="https://power.larc.nasa.gov/"');
  expect(credit("nasa")).toContain(licence);
  expect(credit("nasa")).not.toContain("MET Norway");
});

it.each([
  ["ko", "7월 14일", "2001년 1월 1일까지는 하루 평균과 합계만 있습니다."],
  ["en", "Jul 14", "Only daily averages and totals are available up to January 1, 2001."],
  ["ja", "7月14日", "2001年1月1日までは1日の平均と合計のみです。"],
] as const)("gives a daily value its date but no clock in %s", (locale, date, note) => {
  setLocale(locale);
  const html = render(true, false, 720, 0, { weather: ready("1985-07-14T00:00:00Z", { resolution: "daily", precipitation: 24 }) });
  const summary = html.slice(html.indexOf("sunlight-weather-head"), html.indexOf("sunlight-sun-title"));
  expect(summary).toContain(date);
  expect(summary).toContain(note);
  expect(summary).toContain("24.0 mm");
  expect(summary).not.toMatch(/\d:\d\d/);
});

it.each([
  ["ko", "이 시각의 관측 자료는 아직 없습니다. 보통 2~3일 뒤에 들어옵니다.", "이 시각은 아직 예보되지 않았습니다."],
  ["en", "No observations for this time yet.", "No forecast for this time yet."],
  ["ja", "この時刻の観測データはまだありません。", "この時刻の予報はまだ出ていません。"],
] as const)("tells a moment not observed yet from one not forecast yet in %s", (locale, past, future) => {
  setLocale(locale);
  const at = (instant: number) => render(true, false, 720, 0, { weather: { status: "missing", instant } });
  expect(at(NOW - 86_400_000)).toContain(past);
  expect(at(NOW - 86_400_000)).not.toContain(future);
  expect(at(NOW + 86_400_000)).toContain(future);
});

it("offers dates from 1981 to nine days ahead", () => {
  expect(render(true)).toMatch(/type="date"[^>]*min="1981-01-01" max="2027-01-01"/);
});

it("says so when the weather is unavailable", () => {
  setLocale("en");
  const html = render(true, false, 720, 0, { weather: { status: "error" } });
  expect(html).toContain("Weather is unavailable.");
});

it("has no effect or wind switches, and explains rain and wind for a dated moment only", () => {
  setLocale("en");
  const dated = { ...defaultSunlight(-34), on: true, date: "2003-08-12", minutes: 720 } as const;
  const html = render(true, false, 720, 0, { state: dated, view: dated, weather: ready("2003-08-12T03:00:00Z"), windStatus: "ready" });
  expect(html).toContain("Rain and snow are shown over wine regions only.");
  // Live, the date chips and playback; nothing to switch parts of the weather off.
  expect(html.match(/<button[^>]*>.*?<\/button>/g)!.map(button => button.replace(/<[^>]*>/g, "").trim()))
    .toEqual(["Live", "2026 harvest", "▶ Play"]);
  expect(render(true, false, 720, 0, { state: dated, view: dated })).toContain("Zoom in to see the wind.");
  expect(render(true)).not.toContain("Zoom in to see the wind.");
});

it.each([
  ["ko", "이 시각의 바람 자료는 아직 없습니다."], ["en", "No wind data for this time yet."], ["ja", "この時刻の風のデータはまだありません。"],
] as const)("says when nobody has wind for the moment in %s", (locale, note) => {
  setLocale(locale);
  const state = { ...defaultSunlight(-34), on: true, date: "2021-04-08", minutes: 720 } as const;
  expect(render(true, false, 720, 0, { state, view: state, windStatus: "missing" })).toContain(note);
});

const SHEET = [
  ["fr", "Météo", "Soleil", "Fermer"], ["it", "Meteo", "Sole", "Chiudi"], ["es", "Tiempo", "Sol", "Cerrar"],
  ["en", "Weather", "Sunlight", "Close"], ["ja", "天気", "日照", "閉じる"], ["ko", "날씨", "태양광", "닫기"],
] as const;

/** Every button in the sheet's own markup, in order. */
function buttons(node: ReactNode): ReactElement<{ onClick: () => void; "aria-selected"?: boolean }>[] {
  return Children.toArray(node).flatMap(child => !isValidElement<{ children?: ReactNode }>(child) ? []
    : [...(child.type === "button" ? [child as never] : []), ...buttons(child.props.children)]);
}
const sheet = (tab: "weather" | "sun", onTab = vi.fn(), onClose = vi.fn()) =>
  ({ onTab, onClose, node: WeatherSheet({ tab, onTab, onClose, readout: "W · 47°", children: null }) });

it.each(SHEET)("labels the phone sheet's tabs and close button in %s", async (locale, weather, sun, close) => {
  await setLocale(locale);
  const html = render(true, false, 720, 0, { narrow: true });
  expect([...html.matchAll(/role="tab"[^>]*aria-selected="(\w+)"[^>]*>([^<]*)</g)].map(m => [m[1], m[2]]))
    .toEqual([["true", weather], ["false", sun]]);
  expect(html).toContain(`class="sunlight-close" aria-label="${close}"`);
});

it("switches the phone sheet between its tabs and closes it with ×", () => {
  const { node, onTab, onClose } = sheet("weather");
  const [weather, sun, close] = buttons(node);
  expect([weather.props["aria-selected"], sun.props["aria-selected"]]).toEqual([true, false]);
  sun.props.onClick();
  expect(onTab).toHaveBeenLastCalledWith("sun");
  weather.props.onClick();
  expect(onTab).toHaveBeenLastCalledWith("weather");
  expect(onClose).not.toHaveBeenCalled();
  close.props.onClick();
  expect(onClose).toHaveBeenCalledOnce();
});

it("shows the sun's position only on the sunlight tab", () => {
  expect(renderToStaticMarkup(sheet("weather").node)).not.toContain("W · 47°");
  expect(renderToStaticMarkup(sheet("sun").node)).toContain("W · 47°");
});

it("closes on a map tap until released, but not while a pin is being placed", () => {
  const listeners = new Set<() => void>();
  const map = {
    on: (type: string, run: () => void) => { expect(type).toBe("click"); listeners.add(run); },
    off: (_: string, run: () => void) => { listeners.delete(run); },
  } as unknown as Parameters<typeof onMapTap>[0];
  const close = vi.fn();
  let editor: object | null = null;
  vi.stubGlobal("document", { querySelector: () => editor });
  const release = onMapTap(map, close);
  editor = {};
  listeners.forEach(run => run());
  expect(close).not.toHaveBeenCalled();
  editor = null;
  listeners.forEach(run => run());
  expect(close).toHaveBeenCalledOnce();
  release();
  expect(listeners.size).toBe(0);
});

it("always shows a date or a prompt in the phone sheet's date field", () => {
  setLocale("en");
  const field = (html: string) => html.match(/class="sunlight-date".*?<span aria-hidden="true">([^<]*)</)![1];
  expect(field(render(true, false, 720, 0, { narrow: true }))).toBe("Pick a date");
  const view = { ...defaultSunlight(47), on: true, date: "2026-12-24", minutes: 720 } as const;
  expect(field(render(true, false, 720, 0, { narrow: true, state: { ...view, date: "live" }, view }))).toBe("2026-12-24");
});

it("sums the weather up on one line in the phone sheet, still crediting the source", () => {
  setLocale("en");
  const html = render(true, false, 720, 0, { narrow: true, weather: ready("2003-08-12T12:00:00Z") });
  const line = html.match(/<p class="sunlight-line">(.*?)<\/p>/)![1].replace(/<[^>]*>/g, "|");
  for (const part of ["31.3°C", "Rain", "1.2 mm", "W 12 km/h"]) expect(line).toContain(part);
  expect(html).toContain("NASA POWER");
  expect(html).toContain("14:00");
  expect(html).not.toContain("Weather effects");
  expect(html).not.toContain("Wind flow");
});
