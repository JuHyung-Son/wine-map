import { describe, expect, it } from "vitest";
import { pageHTML } from "./seo";
import { guideCatalogs } from "./src/pages/RegionGuide";
import { GUIDE_LANGUAGES, LISTED_GUIDES, LISTED_REGION_GUIDES, guidePath, type GuideLanguage, type RegionGuide } from "./src/pages/regionGuides";
import { REGIONS, type RegionId } from "./src/regions";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
/** React escapes apostrophes in text nodes. */
const visibleText = (value: string) => escapeHtml(value).replaceAll("'", "&#x27;");
type Node = Record<string, unknown>;

function jsonLd(html: string): { raw: string; graph: Node[] }[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => {
    const raw = match[1];
    const data = JSON.parse(raw) as { "@graph"?: Node[] };
    return { raw, graph: data["@graph"] ?? [data as Node] };
  });
}

/** Search snippets for the region pages, and for Chablis, the one listed sub-region that has its own page. */
const SNIPPETS = [
  {
    path: "/en/regions/bordeaux",
    title: "Bordeaux Wine Map: Appellations & Châteaux in 3D · WineGIS",
    description: "Compare Left Bank and Right Bank appellations on this 3D wine map of Bordeaux. Find 211 producers and 191 classified châteaux by location.",
    h1: "Bordeaux Wine Map: Left Bank and Right Bank Appellations",
    mentions: ["3D wine map", "Left Bank", "Right Bank", "211 producers", "191 classified châteaux"],
  },
  {
    path: "/en/regions/burgundy",
    title: "Burgundy Wine Map: Côte d'Or & Grand Crus in 3D · WineGIS",
    description: "Explore 870 climats on a 3D Burgundy wine map: Chablis, the Côte d'Or and the Mâconnais, with Grand Crus, slopes, soils and INAO boundaries. No login.",
    h1: "Burgundy Wine Map: Regions, Villages & Climats",
    mentions: ["870 climats", "3D Burgundy wine map", "Chablis", "Côte d'Or", "Mâconnais", "Grand Crus", "slopes", "soils", "INAO boundaries", "No login"],
  },
  {
    path: "/en/regions/chablis",
    title: "Chablis Wine Map: 3D Grand Cru & Producers · WineGIS",
    description: "3D Chablis wine map of four appellations across 20 communes, seven Grand Cru climats, Premier Cru sites, producers and the Chablis Grand Cru page.",
    h1: "Map of Chablis: Location, Grand Cru & Premier Cru Climats",
    mentions: ["3D", "four appellations", "20 communes", "Grand Cru", "Premier Cru", "producers", "Chablis Grand Cru page"],
  },
  {
    path: "/en/regions/champagne",
    title: "Champagne Wine Map: 3D Grand & Premier Crus · WineGIS",
    description: "3D Champagne wine map: Montagne de Reims, Vallée de la Marne, Côte des Blancs, Côte des Bar, 17 Grand Cru and 42 Premier Cru villages, and producers.",
    h1: "Champagne Wine Map: Grand Cru and Premier Cru Villages",
    mentions: ["3D", "Montagne de Reims", "Vallée de la Marne", "Côte des Blancs", "Côte des Bar", "17 Grand Cru", "42 Premier Cru", "producers"],
  },
  {
    path: "/en/regions/barolo",
    title: "Barolo Wine Map: 3D Villages, 170 MGAs & Soils · WineGIS",
    description: "Explore Barolo in 3D across 11 communes and 170 vineyard MGAs, from La Morra to Serralunga d'Alba. Compare hillside elevation, marl soils and producers.",
    h1: "Barolo wine map: DOCG Zone, Villages & MGA Areas",
    mentions: ["3D", "11 communes", "170 vineyard MGAs", "La Morra", "Serralunga d'Alba", "marl soils", "producers"],
  },
  {
    path: "/en/regions/rhone",
    title: "Rhône Valley Wine Map: 18 Northern & Southern Crus · WineGIS",
    description: "See all 18 crus on a 3D Rhône Valley wine map, from Côte-Rôtie and Hermitage in the north to Châteauneuf-du-Pape in the south. INAO boundaries, no login.",
    h1: "Rhône Wine Map: All 18 Crus from North to South",
    mentions: ["18 crus", "3D Rhône Valley wine map", "Côte-Rôtie", "Hermitage", "Châteauneuf-du-Pape", "INAO boundaries", "no login"],
  },
  {
    path: "/en/regions/alsace",
    title: "Alsace Wine Map: All 51 Grand Cru Sites in 3D · WineGIS",
    description: "Find all 51 Grand Cru appellations on this Alsace wine map in 3D. See how they relate to Crémant d'Alsace and the 13 communal denominations.",
    h1: "Alsace Wine Map: Grand Cru Vineyards and Appellations",
    mentions: ["Alsace wine map", "3D", "51 Grand Cru", "Crémant d'Alsace", "13 communal denominations"],
  },
] as const;

describe("Bordeaux and Burgundy search snippets", () => {
  for (const snippet of SNIPPETS) it(`${snippet.path} title, description, canonical and Open Graph`, () => {
    const html = pageHTML(shell, snippet.path);
    expect(snippet.title.length, snippet.title).toBeLessThanOrEqual(60);
    expect(snippet.description.length, snippet.description).toBeLessThanOrEqual(155);
    expect(html).toContain(`<title>${escapeHtml(snippet.title)}</title>`);
    expect(html).toContain(`<meta name="description" content="${escapeHtml(snippet.description)}" />`);
    expect(html).toContain(`property="og:title" content="${escapeHtml(snippet.title)}"`);
    expect(html).toContain(`property="og:description" content="${escapeHtml(snippet.description)}"`);
    expect(html).toContain(`property="og:url" content="https://winegis.com${snippet.path}"`);
    expect(html).toContain(`<link rel="canonical" href="https://winegis.com${snippet.path}" />`);
    expect(html).toContain(`<h1>${escapeHtml(snippet.h1)}</h1>`);
    for (const phrase of snippet.mentions) expect(snippet.description, phrase).toContain(phrase);
    const blocks = jsonLd(html);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].raw).not.toContain("<");
  });
});

function placeOf(graph: Node[]): Node | undefined {
  return graph.find((node) => node["@type"] === "Place" || node["@type"] === "TouristDestination");
}

function structuredProblems(lang: GuideLanguage, guide: RegionGuide): string[] {
  const path = guidePath(lang, guide.slug);
  const html = pageHTML(shell, path);
  const problems: string[] = [];
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (blocks.length !== 1) return [`${path}: ${blocks.length} json-ld blocks`];
  const raw = blocks[0][1];
  if (raw.includes("<")) problems.push(`${path}: unescaped <`);
  let data: { "@context"?: string; "@graph"?: Node[] };
  try {
    data = JSON.parse(raw) as { "@context"?: string; "@graph"?: Node[] };
  } catch {
    return [`${path}: json-ld does not parse`];
  }
  if (data["@context"] !== "https://schema.org") problems.push(`${path}: @context`);
  const graph = data["@graph"] ?? [];
  const webpage = graph.find((node) => node["@type"] === "WebPage");
  const crumbs = graph.find((node) => node["@type"] === "BreadcrumbList");
  const place = placeOf(graph);
  const copy = guideCatalogs[lang].regions[guide.slug];
  const url = `https://winegis.com${path}`;
  if (!webpage) problems.push(`${path}: WebPage`);
  if (!crumbs) problems.push(`${path}: BreadcrumbList`);
  if (!place) problems.push(`${path}: Place`);
  if (webpage?.url !== url || webpage?.description !== copy.description || webpage?.inLanguage !== lang) problems.push(`${path}: WebPage fields`);
  if (webpage?.name !== `${copy.title} · WineGIS`) problems.push(`${path}: WebPage name`);
  const webpageAbout = webpage?.about as Node | undefined;
  const webpageCrumb = webpage?.breadcrumb as Node | undefined;
  if (webpageAbout?.["@id"] !== `${url}#place` || webpageCrumb?.["@id"] !== `${url}#breadcrumb`) problems.push(`${path}: WebPage links`);
  if (guide.reviewed && webpage?.dateModified !== guide.reviewed) problems.push(`${path}: dateModified`);
  const items = Array.isArray(crumbs?.itemListElement) ? crumbs.itemListElement as Node[] : [];
  if (items.length < 2 || items.length > 3) problems.push(`${path}: breadcrumb length ${items.length}`);
  items.forEach((item, index) => {
    if (item["@type"] !== "ListItem" || item.position !== index + 1) problems.push(`${path}: breadcrumb ${index}`);
    if (typeof item.name !== "string" || item.name.trim().length === 0) problems.push(`${path}: breadcrumb name ${index}`);
    if (typeof item.item !== "string" || !item.item.startsWith("https://winegis.com")) problems.push(`${path}: breadcrumb url ${index}`);
  });
  if (items[0]?.name !== "WineGIS" || items[0]?.item !== "https://winegis.com/") problems.push(`${path}: home breadcrumb`);
  if (items.at(-1)?.item !== url || items.at(-1)?.name !== (copy.h1 ?? copy.title)) problems.push(`${path}: current breadcrumb`);
  if (place?.url !== url || place?.name !== (copy.h1 ?? copy.title) || place?.description !== copy.description) problems.push(`${path}: place fields`);
  const parent = LISTED_REGION_GUIDES.find((item) => item.region === guide.region);
  if (guide.item) {
    if (place?.["@type"] !== "Place" || "geo" in (place ?? {})) problems.push(`${path}: entity place`);
    const contained = place?.containedInPlace as Node | undefined;
    const parentUrl = parent ? `https://winegis.com${guidePath(lang, parent.slug)}` : "";
    if (!parent || contained?.["@type"] !== "TouristDestination" || contained.url !== parentUrl || contained["@id"] !== `${parentUrl}#place`) problems.push(`${path}: containedInPlace`);
    if (items.length !== 3 || items[1]?.item !== parentUrl) problems.push(`${path}: parent breadcrumb`);
  } else {
    if (place?.["@type"] !== "TouristDestination" || items.length !== 2) problems.push(`${path}: region place`);
    const geo = place?.geo as Node | undefined;
    const box = REGIONS[guide.region as RegionId]?.box;
    const latitude = geo?.latitude;
    const longitude = geo?.longitude;
    if (!box || geo?.["@type"] !== "GeoCoordinates" || typeof latitude !== "number" || typeof longitude !== "number") problems.push(`${path}: geo`);
    else if (longitude < box[0] || latitude < box[1] || longitude > box[2] || latitude > box[3] || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) problems.push(`${path}: geo out of range`);
  }
  if (!html.includes(`rel="canonical" href="${url}"`)) problems.push(`${path}: canonical`);
  if (copy.faq?.length) {
    const faq = graph.find((node) => node["@type"] === "FAQPage");
    const entities = Array.isArray(faq?.mainEntity) ? faq.mainEntity as Node[] : [];
    if (!faq || entities.length !== copy.faq.length) problems.push(`${path}: FAQPage`);
    copy.faq.forEach((item, index) => {
      const question = entities[index];
      const answer = question?.acceptedAnswer as Node | undefined;
      if (question?.["@type"] !== "Question" || question.name !== item.q || answer?.["@type"] !== "Answer" || answer.text !== item.a) problems.push(`${path}: FAQ ${index}`);
      if (!html.includes(`<dt>${visibleText(item.q)}</dt>`) || !html.includes(`<dd>${visibleText(item.a)}</dd>`)) problems.push(`${path}: FAQ visible ${index}`);
    });
  }
  return problems;
}

describe("guide structured data", () => {
  it("is valid BreadcrumbList and Place or TouristDestination on every listed guide", () => {
    const failures = LISTED_GUIDES.flatMap((guide) => GUIDE_LANGUAGES.flatMap((lang) => structuredProblems(lang, guide)));
    expect(failures).toEqual([]);
  }, 60000);

  it("nests Chablis under Burgundy and keeps Bordeaux and Burgundy as destinations", () => {
    const chablis = jsonLd(pageHTML(shell, "/en/regions/chablis"))[0].graph;
    const bordeaux = jsonLd(pageHTML(shell, "/en/regions/bordeaux"))[0].graph;
    const burgundy = jsonLd(pageHTML(shell, "/ko/regions/burgundy"))[0].graph;
    const chablisPlace = placeOf(chablis);
    const contained = chablisPlace?.containedInPlace as Node;
    expect(chablisPlace?.["@type"]).toBe("Place");
    expect(contained.url).toBe("https://winegis.com/en/regions/burgundy");
    expect(placeOf(bordeaux)?.["@type"]).toBe("TouristDestination");
    expect(placeOf(bordeaux)?.geo).toMatchObject({ "@type": "GeoCoordinates", latitude: 44.9, longitude: -0.475 });
    expect(placeOf(burgundy)?.["@type"]).toBe("TouristDestination");
    const korean = burgundy.find((node) => node["@type"] === "WebPage");
    expect(korean?.name).toBe("부르고뉴 와인 지도: 3D 그랑 크뤼와 마을 · WineGIS");
    expect(korean?.inLanguage).toBe("ko");
  });

  it("leaves the homepage WebSite document as it is", () => {
    const html = pageHTML(shell, "/");
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    expect(blocks).toHaveLength(1);
    expect(JSON.parse(blocks[0][1])["@type"]).toBe("WebSite");
    expect(html).not.toContain("BreadcrumbList");
  });
});
