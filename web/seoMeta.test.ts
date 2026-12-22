import { describe, expect, it } from "vitest";
import { pageHTML } from "./seo";
import { guideCatalogs } from "./src/pages/RegionGuide";

/** Search-result copy for the pages with the most Search Console impressions, and the guides written to rank for map queries. */
const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const unescape = (s: string) => s.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
const head = (path: string) => {
  const html = pageHTML(shell, path);
  return { title: unescape(html.match(/<title>(.*?)<\/title>/)![1]), description: unescape(html.match(/<meta name="description" content="(.*?)"/)![1]) };
};
const PAGES = [
  "/",
  "/en/regions/rhone", "/en/regions/barolo", "/en/regions/bordeaux", "/en/regions/burgundy", "/en/regions/champagne", "/en/regions/chablis", "/en/regions/napa-valley", "/en/regions/alsace", "/en/regions/beaujolais",
  "/ko/regions/rhone", "/ko/regions/barolo", "/ko/regions/bordeaux", "/ko/regions/burgundy", "/ko/regions/champagne", "/ko/regions/chablis", "/ko/regions/napa-valley", "/ko/regions/alsace",
  "/ja/regions/rhone", "/ja/regions/barolo", "/ja/regions/bordeaux", "/ja/regions/burgundy", "/ja/regions/champagne", "/ja/regions/chablis", "/ja/regions/napa-valley", "/ja/regions/alsace",
];

describe("search result copy", () => {
  for (const path of PAGES) it(`${path} fits a search result`, () => {
    const { title, description } = head(path);
    expect(title.length, title).toBeLessThanOrEqual(60);
    expect(description.length, description).toBeLessThanOrEqual(155);
    expect(title).toContain("WineGIS");
  });
  it("targets the queries it is meant to rank for", () => {
    expect(head("/en/regions/rhone").title.toLowerCase()).toContain("rhône valley wine map");
    expect(head("/en/regions/rhone").title).toContain("Northern");
    expect(head("/en/regions/barolo").title.toLowerCase()).toContain("barolo wine map");
    for (const slug of ["champagne", "chablis"]) expect(head(`/en/regions/${slug}`).title.toLowerCase()).toContain(`${slug} wine map`);
    expect(head("/en/regions/napa-valley").title.toLowerCase()).toContain("napa valley wine map");
    for (const slug of ["bordeaux", "burgundy", "alsace", "beaujolais"]) expect(head(`/en/regions/${slug}`).title.toLowerCase()).toContain(`${slug} wine map`);
  });
});

describe("long English region guides", () => {
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
  for (const slug of ["rhone", "barolo", "champagne", "chablis", "napa-valley", "bordeaux", "burgundy", "alsace"]) it(`${slug} has at least 1,200 words of guide copy`, () => {
    const copy = guideCatalogs.en.regions[slug];
    const total = [copy.intro, ...copy.sections.flatMap(s => [s.title, s.text]), copy.limitations].reduce((n, t) => n + words(t), 0);
    expect(total).toBeGreaterThanOrEqual(1200);
    expect(new Set(copy.sections.map(s => s.title)).size).toBe(copy.sections.length);
  });
});
