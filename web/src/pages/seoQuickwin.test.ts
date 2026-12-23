import { describe, expect, it } from "vitest";
import { pageHTML } from "../../seo";
import { guideCatalogs } from "./RegionGuide";
import type { Locale } from "../locale";

/** Head copy for the Rhône, Barolo, Burgundy, Bordeaux, Chablis, Alsace and Beaujolais guides: the <title> and the <h1> target map searches with distinct wording. */
const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const unescape = (s: string) => s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
const h1 = (path: string) => unescape(pageHTML(shell, path).match(/<h1>(.*?)<\/h1>/)![1]);

describe("guide headings", () => {
  const cases: [string, string][] = [
    ["rhone", "rhône wine map"],
    ["barolo", "barolo wine map"],
    ["burgundy", "burgundy wine map"],
    ["bordeaux", "bordeaux wine map"],
    ["chablis", "map of chablis"],
    ["alsace", "alsace wine map"],
    ["beaujolais", "beaujolais wine map"],
  ];
  for (const [slug, phrase] of cases) it(`${slug}: h1 targets "${phrase}" and differs from the title tag`, () => {
    const copy = guideCatalogs.en.regions[slug];
    const heading = h1(`/en/regions/${slug}`);
    expect(heading.toLowerCase()).toContain(phrase);
    expect(heading).not.toBe(copy.title);
    expect(heading.length).toBeLessThanOrEqual(70);
  });
  it("a guide without an h1 field uses its title", () => {
    expect(h1("/en/regions/sonoma")).toBe(guideCatalogs.en.regions.sonoma.title);
    expect(h1("/ko/regions/rhone")).toBe(guideCatalogs.ko.regions.rhone.title);
  });
  it("links Barbaresco to Barolo, which had no body link pointing at it", () => {
    const ids = guideCatalogs.en.regions.barbaresco.sections.flatMap(s => s.links ?? []).filter(l => l.kind === "guide").map(l => l.id);
    expect(ids).toContain("barolo");
  });
  it("links Rhône and Barolo to the guides they are compared with, in every language", () => {
    const ids = (lang: Locale, slug: string) => guideCatalogs[lang].regions[slug].sections.flatMap(s => s.links ?? []).filter(l => l.kind === "guide").map(l => l.id);
    for (const lang of ["fr", "it", "es", "en", "ja", "ko"] as const) {
      expect(ids(lang, "rhone")).toEqual(expect.arrayContaining(["burgundy", "bordeaux"]));
      expect(ids(lang, "barolo")).toContain("burgundy");
    }
  });
});
