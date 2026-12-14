import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import type { LegendRow } from "../regions";
import { MapLegend } from "./MapLegend";

afterEach(() => setLocale("ko"));

const rows: LegendRow[] = ["Rioja", "Ribera", "Languedoc"].map(name => ({
  name, title: name, items: [["#e8bf69", name]], note: "Guide text",
}));

function render(count: number, narrow = false) {
  return renderToStaticMarkup(<MapLegend rows={rows.slice(0, count)} narrow={narrow} />);
}

it("omits empty legends and keeps one or two desktop groups inline", () => {
  expect(render(0)).toBe("");
  expect(render(0, true)).toBe("");
  for (const count of [1, 2]) {
    const html = render(count);
    expect(html).not.toContain("compact-legend");
    expect(html.match(/<ul /g)).toHaveLength(count);
  }
});

it("starts folded above two groups and on mobile, retaining each guide and list label", () => {
  for (const [locale, legend, guide] of [
    ["ko", "범례", "지도 안내"], ["en", "Legend", "Map guide"], ["ja", "凡例", "地図ガイド"],
  ] as const) {
    setLocale(locale);
    for (const [count, narrow] of [[3, false], [1, true], [2, true], [3, true]] as const) {
      const html = render(count, narrow);
      expect(html).toMatch(/^<details class="compact-legend/);
      expect(html).not.toContain(" open");
      expect(html).toContain(`<summary>${legend} (${count})</summary>`);
      expect(html).toContain(`aria-label="Rioja ${legend.toLowerCase()}"`);
      expect(html.split(`<summary aria-label="${guide}">${guide}</summary>`)).toHaveLength(count + 1);
    }
  }
});

it("pairs a light overview swatch with a thin outline of the same colour", () => {
  const html = renderToStaticMarkup(<MapLegend rows={[{ ...rows[0], overview: true }]} narrow={false} />);
  expect(html).toContain("border:1px solid #e8bf69");
  expect(html).toContain("background:color-mix(in srgb, #e8bf69 20%, transparent)");
  expect(render(1)).toContain("background:#e8bf69");
});
