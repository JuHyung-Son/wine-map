import { describe, expect, it } from "vitest";
import facts from "./burgundyGrandCruFacts.json";
import { ALL_GUIDES, GUIDE_LANGUAGES, guidePath } from "./regionGuides";
import { guideCatalogs } from "./RegionGuide";
import { pageHTML } from "../../seo";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';

describe("Burgundy grand cru pages", () => {
  it("publishes one indexable page for each Côte d'Or grand cru and for Chablis Grand Cru", () => {
    expect(facts.appellations).toHaveLength(33);
    expect(facts.appellations.some((row) => row.id === "chablis-grand-cru")).toBe(true);
    expect(facts.licence).toBe("Licence Ouverte");
    const failures: string[] = [];
    for (const row of facts.appellations) {
      const guide = ALL_GUIDES.find((item) => item.item?.kind === "climat" && item.item.id === row.id);
      if (!guide || guide.hold || guide.slug !== row.id) {
        failures.push(`${row.id}: missing guide`);
        continue;
      }
      for (const lang of GUIDE_LANGUAGES) {
        const copy = guideCatalogs[lang].regions[guide.slug];
        const body = [copy.intro, copy.limitations, ...copy.sections.map((section) => section.text)].join(" ");
        if (!copy.limitations.includes("Licence Ouverte")) failures.push(`${lang} ${row.id}: licence`);
        const area = ["fr", "it", "es"].includes(lang) ? String(row.area_ha).replace(".", ",") : String(row.area_ha);
        if (!body.replace(/\s/g, " ").includes(`${area} ha`)) failures.push(`${lang} ${row.id}: area ${row.area_ha}`);
        if (lang !== "ko" && /[가-힣]/.test(body)) failures.push(`${lang} ${row.id}: hangul`);
        const html = pageHTML(shell, guidePath(lang, guide.slug));
        if (!html.includes(`rel="canonical"`)) failures.push(`${lang} ${row.id}: canonical`);
        if (!html.includes('type="application/ld+json"')) failures.push(`${lang} ${row.id}: json-ld`);
        if (!html.includes(`hreflang="${lang}"`)) failures.push(`${lang} ${row.id}: hreflang`);
        if (!html.includes(`kind=climat`) || !html.includes(`id=${row.id}"`)) failures.push(`${lang} ${row.id}: map link`);
      }
      const english = guideCatalogs.en.regions[guide.slug];
      const text = english.sections.map((section) => section.text).join(" ");
      for (const other of row.shared_with) if (!text.includes(other)) failures.push(`${row.id}: shared area ${other}`);
      if (row.id === "charlemagne" && !text.includes("not currently used")) failures.push("charlemagne caveat");
      if (row.id === "chablis-grand-cru") {
        const links = english.sections.flatMap((section) => section.links ?? []);
        for (const child of row.children) {
          if (!links.some((link) => link.kind === "climat" && link.id === child.id)) failures.push(`chablis child ${child.id}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
