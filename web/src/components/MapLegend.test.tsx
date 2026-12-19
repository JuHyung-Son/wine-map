import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import type { LegendRow } from "../regions";
import { DEFAULT_LEGEND_FILTERS } from "../map/legendFilters";
import { MapLegend } from "./MapLegend";

afterEach(() => setLocale("ko"));

const props = {
  filters: DEFAULT_LEGEND_FILTERS,
  onFilters: () => {},
  controls: { boundary: false, parents: false },
};

const rows: LegendRow[] = ["Rioja", "Ribera", "Languedoc"].map(name => ({
  name, title: name, items: [["#e8bf69", name]], note: "Guide text",
}));

function render(count: number, narrow = false) {
  return renderToStaticMarkup(<MapLegend {...props} rows={rows.slice(0, count)} narrow={narrow} />);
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
  const html = renderToStaticMarkup(<MapLegend {...props} rows={[{ ...rows[0], overview: true }]} narrow={false} />);
  expect(html).toContain("border:1px solid #e8bf69");
  expect(html).toContain("background:color-mix(in srgb, #e8bf69 20%, transparent)");
  expect(render(1)).toContain("background:#e8bf69");
});

it("keeps hidden classes actionable with hollow swatches and leaves unclassified items plain", () => {
  const row: LegendRow = {
    name: "AOC", title: "AOC", overview: true,
    items: [["#111", "One"], ["#222", "Two"], ["#333", "Other"]],
    toggleKeys: { "#111": "AOC:one", "#222": "AOC:two" },
  };
  const html = renderToStaticMarkup(<MapLegend {...props} rows={[row]} narrow
    filters={{ ...props.filters, hidden: ["AOC:two"] }} />);
  expect(html.match(/<button /g)).toHaveLength(2);
  expect(html).toContain('aria-label="One 표시 전환" aria-pressed="true"');
  expect(html).toContain('class="legend-chip off" aria-label="Two 표시 전환" aria-pressed="false"');
  expect(html).toContain('style="border:1px solid #222"></span>Two</button>');
  expect(html).toContain('Other</li>');
});

it("localizes the boundary controls and reflects outline and hidden parent state", () => {
  for (const [locale, fill, outline, parents, toggle] of [
    ["ko", "채우기", "외곽선", "상위 경계 숨기기", "Rioja 표시 전환"],
    ["en", "Fill", "Outline", "Hide parent boundaries", "Toggle Rioja"],
    ["ja", "塗り", "境界線", "上位の境界を隠す", "Rioja の表示切替"],
  ] as const) {
    setLocale(locale);
    const html = renderToStaticMarkup(<MapLegend {...props} narrow={false}
      rows={[{ ...rows[0], toggleKeys: { "#e8bf69": "Rioja:test" } }]}
      filters={{ hidden: [], boundary: "outline", parents: false }}
      controls={{ boundary: true, parents: true }} />);
    expect(html).toContain(`aria-label="${toggle}"`);
    expect(html).toContain(`aria-pressed="false">${fill}</button>`);
    expect(html).toContain(`aria-pressed="true">${outline}</button>`);
    expect(html).toContain(`type="checkbox" checked=""/>${parents}`);
    expect(render(1)).not.toContain("legend-controls");
  }
});
