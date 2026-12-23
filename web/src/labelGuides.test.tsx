import { afterEach, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LabelGuides } from "./components/LabelGuides";
import { OriginPanel } from "./components/OriginUnitPanel";
import { setLocale } from "./locale";
import { ORIGINS } from "./origins";
import { REGIONS } from "./regions";
import guides from "./data/galiciaLabels.json";

afterEach(() => setLocale("ko"));

it("keeps origin-specific specifications apart from expert notes", () => {
  expect(guides.map(g => g.origin_id)).toEqual(["rias-baixas", "valdeorras", "ribeira-sacra"]);
  for (const { origin_id, source, edition, rules } of guides) {
    const origin = ORIGINS[origin_id];
    expect(origin.region_id).toBe("galicia");
    expect(source).toMatch(/^https:\/\/agacal\.xunta\.gal\/.+\.pdf$/);
    expect(edition).toMatch(/^\d{4}-\d{2}$/);
    for (const locale of ["fr", "it", "es", "en", "ja", "ko"] as const) {
      setLocale(locale);
      const html = renderToStaticMarkup(<OriginPanel origin={origin} wines={null} onPickUnit={()=>{}} collapsed={false} onClose={()=>{}} onToggle={()=>{}}/>);
      expect(html).toContain("https://b2w.wine");
      expect(html.match(/label-guide/g)).toHaveLength(1);
      for (const rule of rules) {
        expect(rule[locale]).toMatch({ko:/[가-힣]/,ja:/[ぁ-ん]/,fr:/[a-z]/,it:/[a-z]/,es:/[a-z]/,en:/[a-z]/}[locale]);
        expect(html).toContain(rule[locale]);
        expect(html).toContain(`${source}#page=${rule.page}`);
      }
    }
  }
});

it("lists every available guide at region level and hides absent ones", () => {
  const info = REGIONS.galicia.originInfo;
  const html = renderToStaticMarkup(<LabelGuides info={info}/>);
  expect(html.match(/label-guide/g)).toHaveLength(3);
  for (const term of ["Salnés · Ribeira do Ulla", "Crianza · Reserva · Gran Reserva", "Súmmum", "Garda"]) expect(html).toContain(term);
  expect(renderToStaticMarkup(<LabelGuides info={info} originId="ribeiro"/>)).toBe("");
  expect(renderToStaticMarkup(<LabelGuides info={REGIONS.rioja.originInfo}/>)).toBe("");
});
