import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { setLocale } from "../locale";
import { defaultSunlight } from "../map/sunlight";
import { SunlightControl } from "./SunlightControl";

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("ko");
});

function render(on: boolean, reduced = false) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  return renderToStaticMarkup(<SunlightControl
    state={{ ...defaultSunlight(-34), on, date: "0621", minutes: 360 }}
    onChange={() => {}} lat={-34} lng={139} narrow />);
}

it("keeps the date and slider out of the tab order while disabled", () => {
  const html = render(false);
  expect(html).toContain('aria-pressed="false"');
  expect(html).not.toContain("<input");
});

it.each([
  ["ko", "일조", "6월 21일", "현지 태양시", "해가 지평선 아래"],
  ["en", "Sunlight", "Jun 21", "Local solar time", "Sun below horizon"],
  ["ja", "日照", "6月21日", "現地太陽時", "太陽が地平線の下"],
] as const)("renders solar-time controls and the winter hint in %s", (locale, ...labels) => {
  setLocale(locale);
  const html = render(true);
  for (const label of labels) expect(html).toContain(label);
  expect(html).toContain('role="radiogroup"');
  expect(html.match(/type="radio"/g)).toHaveLength(4);
  expect(html).toContain('aria-valuetext="06:00"');
  expect(html).toContain('min="360" max="1200" step="10"');
  expect(html).toContain("▶");
  expect(render(true, true)).not.toContain("▶");
});
