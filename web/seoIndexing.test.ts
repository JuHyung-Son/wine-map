import { describe, expect, it } from "vitest";
import { pageHTML, sitemapXML, lastmodOf } from "./seo";
import { LISTED_ENTITY_GUIDES, LISTED_GUIDES, guidePath } from "./src/pages/regionGuides";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';

describe("indexing signals", () => {
  it("links every listed village, climat and producer guide directly from the homepage HTML", () => {
    const home = pageHTML(shell, "/");
    expect(LISTED_ENTITY_GUIDES.length).toBeGreaterThan(10);
    for (const g of LISTED_GUIDES) expect(home, g.slug).toContain(`<a href="${guidePath("en", g.slug)}"`);
    expect(home).toContain('href="/en/regions/chablis"');
    expect(home).toContain('href="/en/producers/louis-jadot"');
  });
  it("keeps the homepage root free of <div> so the #root reset stays correct", () => {
    expect(pageHTML(shell, "/").match(/<div id="root">([\s\S]*?)<\/div>/)![1]).not.toContain("<div");
  });
  it("emits <lastmod> only for guides with a review date, as a plain date", () => {
    expect(lastmodOf("/en/regions/rhone")).toBe("2026-12-08");
    expect(lastmodOf("/ko/regions/rhone")).toBe("2026-12-08");
    expect(lastmodOf("/en/regions/bordeaux")).toBe("2026-12-07");
    expect(lastmodOf("/en/regions/burgundy")).toBe("2026-12-08");
    expect(lastmodOf("/")).toBeUndefined();
    expect(lastmodOf("/guide")).toBeUndefined();
    const xml = sitemapXML();
    expect(xml).toContain("<loc>https://winegis.com/en/regions/rhone</loc><lastmod>2026-12-08</lastmod>");
    for (const m of xml.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)) expect(m[1]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(xml).not.toContain("<loc>https://winegis.com/</loc><lastmod>");
  });
});
