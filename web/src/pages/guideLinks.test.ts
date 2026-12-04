import { describe, expect, it } from "vitest";
import producers from "../../../content/producers.json";
import { pageHTML } from "../../seo";
import { guideCatalogs } from "./RegionGuide";
import { GUIDE_LANGUAGES, LISTED_GUIDES } from "./regionGuides";

/** Link lists under the Bordeaux and Burgundy guide sections (SEO: queries are "<region> wine map", appellation and producer names). */
const SLUGS = ["bordeaux", "burgundy"] as const;
const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const keys = (lang: (typeof GUIDE_LANGUAGES)[number], slug: string) =>
  guideCatalogs[lang].regions[slug].sections.map(s => (s.links ?? []).map(l => `${l.kind}:${l.id}`));

describe("guide section links", () => {
  for (const slug of SLUGS) {
    it(`${slug}: every language links the same items in the same sections`, () => {
      expect(keys("ko", slug)).toEqual(keys("en", slug));
      expect(keys("ja", slug)).toEqual(keys("en", slug));
      expect(keys("en", slug).flat().length).toBeGreaterThan(20);
    });
    it(`${slug}: guide links point to listed guides and producer links to known producers`, () => {
      const known = new Set(producers.map(p => p.id));
      for (const section of guideCatalogs.en.regions[slug].sections) for (const link of section.links ?? []) {
        if (link.kind === "guide") expect(LISTED_GUIDES.map(g => g.slug), link.id).toContain(link.id);
        if (link.kind === "producer") expect(known.has(link.id), link.id).toBe(true);
        expect(link.name.length).toBeGreaterThan(0);
      }
    });
    it(`${slug}: title and description fit a search result`, () => {
      const en = guideCatalogs.en.regions[slug];
      expect(`${en.title} · WineGIS`.length).toBeLessThanOrEqual(60);
      expect(en.description.length).toBeLessThanOrEqual(160);
      expect(en.title.toLowerCase()).toContain(`${slug} wine map`);
    });
  }
  it("renders map links, its own entity pages and other region guides", () => {
    const bordeaux = pageHTML(shell, "/en/regions/bordeaux");
    expect(bordeaux).toContain('href="/?lang=en&amp;region=bordeaux&amp;kind=bx&amp;id=bx-pauillac"');
    expect(bordeaux).toContain('href="/?lang=en&amp;region=bordeaux&amp;kind=chateau&amp;id=ch-chateau-margaux"');
    expect(bordeaux).toContain('href="/en/producers/chateau-talbot"');
    expect(bordeaux).toContain('href="/en/regions/burgundy"');
    const burgundy = pageHTML(shell, "/en/regions/burgundy");
    expect(burgundy).toContain('href="/en/regions/meursault"');
    expect(burgundy).toContain('href="/en/regions/chablis"');
    expect(burgundy).toContain('href="/en/producers/louis-jadot"');
    expect(burgundy).toContain('href="/?lang=en&amp;region=burgundy&amp;kind=climat&amp;id=nuits-saint-georges"');
    expect(burgundy).toContain('href="/?lang=en&amp;region=burgundy&amp;kind=producer&amp;id=domaine-de-la-romanee-conti"');
    expect(burgundy).toContain('href="/en/regions/bordeaux"');
  });
});
