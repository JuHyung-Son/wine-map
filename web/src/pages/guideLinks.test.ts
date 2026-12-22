import { describe, expect, it } from "vitest";
import producers from "../../../content/producers.json";
import { pageHTML } from "../../seo";
import { guideCatalogs } from "./RegionGuide";
import { GUIDE_LANGUAGES, LISTED_GUIDES } from "./regionGuides";

/** Link lists under the Bordeaux and Burgundy guide sections (SEO: queries are "<region> wine map", appellation and producer names). */
const SLUGS = ["bordeaux", "burgundy"] as const;
const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
/** English-only sections added when the Bordeaux and Burgundy guides were expanded for search. Korean and Japanese do not have them yet; remove a title here when its translation lands. */
const ENGLISH_ONLY: Record<string, string[]> = {
  bordeaux: ["Left Bank and Right Bank: let the rivers decide", "Bordeaux in numbers: the Gironde vineyard", "Merlot, Cabernet and the white grapes", "Pauillac, Margaux, Saint-Julien and Saint-Estèphe compared", "Pessac-Léognan and Sauternes: gravel, fog and noble rot", "Pomerol and Saint-Émilion up close", "Bordeaux appellations on the map: 43 names in six areas", "Bordeaux questions answered"],
  burgundy: ["Burgundy at a glance: 230 km, 84 appellations, two main grapes", "Climate and soils: why Burgundy's hillsides matter", "How to read a Burgundy label: village, climat, Grand Cru", "The Hautes-Côtes: the hills behind the Côte d'Or", "From monks and dukes to the UNESCO Climats", "Burgundy appellations on the map: 7 regional and 44 village names", "The 33 Grand Cru appellations on the Burgundy map", "Burgundy questions answered"],
  chablis: ["Petit Chablis vs Chablis: two appellations on the map", "Chablis Grand Cru on the map", "How the map draws Chablis Premier Cru: 10 published, 27 estimated, 3 not shown"],
  champagne: ["The cru designations layer: 17 Grand Cru and 42 Premier Cru villages", "The échelle des crus behind Grand Cru and Premier Cru", "Merged communes: historic village boundaries, not the whole new commune", "District colours and cru colours on the Champagne wine map"],
};
const keys = (lang: (typeof GUIDE_LANGUAGES)[number], slug: string) =>
  guideCatalogs[lang].regions[slug].sections
    .filter(s => lang !== "en" || !(ENGLISH_ONLY[slug] ?? []).includes(s.title))
    .map(s => (s.links ?? []).map(l => `${l.kind}:${l.id}`));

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

/** Guides expanded for search (Chablis, Champagne, Napa Valley, Bordeaux, Burgundy): English links must resolve and every section must read as its own topic. */
describe("expanded English guides", () => {
  const EXPANDED = ["chablis", "champagne", "napa-valley", "bordeaux", "burgundy", "alsace", "beaujolais"] as const;
  const known = new Set(producers.map(p => p.id));
  for (const slug of EXPANDED) {
    it(`${slug}: links point to listed guides and known producers, with no self-link`, () => {
      const own = LISTED_GUIDES.find(g => g.slug === slug)!;
      const links = guideCatalogs.en.regions[slug].sections.flatMap(s => s.links ?? []);
      expect(links.length).toBeGreaterThan(3);
      for (const link of links) {
        expect(link.name.length, link.id).toBeGreaterThan(0);
        if (link.kind === "guide") expect(LISTED_GUIDES.map(g => g.slug), link.id).toContain(link.id);
        if (link.kind === "producer") expect(known.has(link.id), link.id).toBe(true);
        expect(link.kind === own.item?.kind && link.id === own.item?.id, `${link.id} links to its own page`).toBe(false);
      }
      expect(new Set(links.map(l => `${l.kind}:${l.id}`)).size).toBe(links.length);
    });
    it(`${slug}: lists the sources it cites and has a review date`, () => {
      const own = LISTED_GUIDES.find(g => g.slug === slug)!;
      expect(own.sources.length).toBeGreaterThanOrEqual(5);
      expect(own.reviewed).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  }
  it("renders Chablis climats, Champagne producers and Napa AVAs as links", () => {
    expect(pageHTML(shell, "/en/regions/chablis")).toContain('href="/?lang=en&amp;region=burgundy&amp;kind=climat&amp;id=chablis-grand-cru-les-clos"');
    expect(pageHTML(shell, "/en/regions/champagne")).toContain('href="/?lang=en&amp;region=champagne&amp;kind=producer&amp;id=bollinger"');
    expect(pageHTML(shell, "/en/regions/napa-valley")).toContain('href="/?lang=en&amp;region=napa&amp;kind=ava&amp;id=ava-9-134"');
  });
  it("covers Alsace climate, soils and grape varieties in every language", () => {
    const soils = { en: ["granite", "schist", "volcanic", "sandstone", "limestone", "marl"], ko: ["화강암", "편암", "화산암", "사암", "석회암", "이회토"], ja: ["花崗岩", "片岩", "火山岩", "砂岩", "石灰岩", "泥灰土"] };
    for (const lang of ["en", "ko", "ja"] as const) {
      const html = pageHTML(shell, `/${lang}/regions/alsace`);
      for (const text of ["Colmar", "550", ...soils[lang], "Sylvaner", "Pinot Blanc", "Riesling", "Muscat", "Pinot Gris", "Gewurztraminer", "Pinot Noir", "Zotzenberg", "Hengst"]) expect(html, `${lang}: ${text}`).toContain(text);
      expect(html).toContain('href="https://www.vinsalsace.com/fr/terroirs/genie-du-terroir/"');
      expect(html).toContain('href="https://www.vinsalsace.com/fr/terroirs/geologie-remarquable/"');
    }
  });
  it("lists all 51 Alsace Grands Crus and the ten Beaujolais crus as map links in every language", () => {
    for (const lang of ["en", "ko", "ja"] as const) {
      const links = (slug: string) => guideCatalogs[lang].regions[slug].sections.flatMap(s => s.links ?? []).filter(l => l.kind === "fr");
      expect(links("alsace").filter(l => l.id.startsWith("alsace-grand-cru-"))).toHaveLength(51);
      expect(links("beaujolais").map(l => l.name)).toEqual(["Saint-Amour", "Juliénas", "Chénas", "Moulin-à-Vent", "Fleurie", "Chiroubles", "Morgon", "Régnié", "Côte de Brouilly", "Brouilly"]);
    }
    expect(pageHTML(shell, "/en/regions/alsace")).toContain('href="/?lang=en&amp;region=alsace&amp;kind=fr&amp;id=alsace-grand-cru-schlossberg"');
    expect(pageHTML(shell, "/en/regions/beaujolais")).toContain('href="/?lang=en&amp;region=beaujolais&amp;kind=fr&amp;id=beaujolais-moulin-a-vent"');
  });
});

/** Guides expanded in English (Chablis, Champagne, Napa, Rhône, Barolo) must keep the same section structure in Korean and Japanese. */
describe("translated expanded guides", () => {
  const EXPANDED = ["chablis", "champagne", "napa-valley", "rhone", "barolo"] as const;
  for (const slug of EXPANDED) {
    it(`${slug}: every language has the same sections and the same links in the same sections`, () => {
      const englishOnly = new Set(ENGLISH_ONLY[slug] ?? []);
      const enShared = guideCatalogs.en.regions[slug].sections.filter(s => !englishOnly.has(s.title)).length;
      expect(guideCatalogs.ko.regions[slug].sections.length).toBe(enShared);
      expect(guideCatalogs.ja.regions[slug].sections.length).toBe(enShared);
      expect(keys("ko", slug)).toEqual(keys("en", slug));
      expect(keys("ja", slug)).toEqual(keys("en", slug));
    });
    it(`${slug}: ko and ja titles and descriptions fit a search result`, () => {
      for (const lang of ["ko", "ja"] as const) {
        const copy = guideCatalogs[lang].regions[slug];
        expect(`${copy.title} · WineGIS`.length, copy.title).toBeLessThanOrEqual(60);
        expect(copy.description.length, copy.description).toBeLessThanOrEqual(155);
      }
    });
  }
  it("renders Korean and Japanese pages with updated titles and the same map links", () => {
    const chablisKo = pageHTML(shell, "/ko/regions/chablis");
    const chablisJa = pageHTML(shell, "/ja/regions/chablis");
    expect(chablisKo).toContain("샤블리 와인 지도: 3D 그랑 크뤼와 생산자");
    expect(chablisJa).toContain("シャブリ ワイン地図：3Dのグラン・クリュと生産者");
    expect(chablisKo).toContain('href="/ko/regions/chablis-grand-cru"');
    expect(chablisJa).toContain('href="/ja/regions/chablis-grand-cru"');
    expect(pageHTML(shell, "/en/regions/chablis")).toContain('href="/en/regions/chablis-grand-cru"');
    expect(pageHTML(shell, "/en/regions/burgundy")).toContain('href="/en/regions/batard-montrachet"');
    expect(pageHTML(shell, "/ko/regions/burgundy")).toContain('href="/ko/regions/romanee-saint-vivant"');
    expect(pageHTML(shell, "/ja/regions/burgundy")).toContain('href="/ja/regions/clos-de-tart"');
    expect(chablisKo).toContain('href="/?lang=ko&amp;region=burgundy&amp;kind=climat&amp;id=chablis-grand-cru-les-clos"');
    expect(chablisJa).toContain('href="/?lang=ja&amp;region=burgundy&amp;kind=climat&amp;id=chablis-grand-cru-les-clos"');
    expect(pageHTML(shell, "/ko/regions/champagne")).toContain('href="/?lang=ko&amp;region=champagne&amp;kind=producer&amp;id=bollinger"');
    expect(pageHTML(shell, "/ja/regions/napa-valley")).toContain('href="/?lang=ja&amp;region=napa&amp;kind=ava&amp;id=ava-9-134"');
    expect(pageHTML(shell, "/ko/regions/rhone")).toContain("론 와인 지도: 북부·남부 크뤼 18곳의 3D 지도");
    expect(pageHTML(shell, "/ja/regions/barolo")).toContain("バローロ ワイン地図：DOCG区域、村、MGAエリア");
  });
});
