import { describe, expect, it } from "vitest";
import { pageHTML } from "./seo";
import { guideCatalogs } from "./src/pages/RegionGuide";
import { GUIDE_LANGUAGES, LISTED_GUIDES, LISTED_REGION_GUIDES, guidePath, type GuideLanguage, type RegionGuide } from "./src/pages/regionGuides";
import { REGIONS, type RegionId } from "./src/regions";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const escapeHtml = (value: string) => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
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
    title: "Bordeaux Wine Map: 3D Left & Right Bank · WineGIS",
    description: "Interactive 3D map of Bordeaux appellation boundaries on the Left and Right Bank: Pauillac, Saint-Émilion, villages and 191 classified châteaux.",
    h1: "Bordeaux Wine Map: Appellations, Left & Right Bank",
    mentions: ["3D", "appellation boundaries", "Left", "Right Bank", "Pauillac", "Saint-Émilion", "villages", "191 classified châteaux"],
  },
  {
    path: "/en/regions/burgundy",
    title: "Burgundy Wine Map: 3D Climats & Villages · WineGIS",
    description: "Interactive 3D Burgundy map: Chablis, Côte de Nuits and Côte de Beaune appellation boundaries, villages, 33 Grand Crus and domaines.",
    h1: "Burgundy Wine Map: Regions, Villages & Climats",
    mentions: ["3D", "Chablis", "Côte de Nuits", "Côte de Beaune", "appellation boundaries", "villages", "33 Grand Crus", "domaines"],
  },
  {
    path: "/en/regions/chablis",
    title: "Chablis Wine Map: 3D Grand Cru Climats · WineGIS",
    description: "Interactive 3D Chablis map: appellation boundaries across 20 communes, seven Grand Cru climats, Premier Cru sites and producers.",
    h1: "Map of Chablis: Location, Grand Cru & Premier Cru Climats",
    mentions: ["3D", "appellation boundaries", "20 communes", "Grand Cru", "Premier Cru", "producers"],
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
    expect(korean?.name).toBe("부르고뉴 와인 지도: 산지, 마을, 클리마 · WineGIS");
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
