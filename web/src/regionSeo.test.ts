import { BUSINESS_PAGES } from "./brand";
import { describe, expect, it } from "vitest";
import { pageHTML, sitemapXML, SITEMAP_PATHS } from "../seo";
import { guideCatalogs } from "./pages/RegionGuide";
import {
  ALL_GUIDES,
  GUIDE_LANGUAGES,
  INFO_PATHS,
  guidePath,
} from "./pages/regionGuides";
import { REGION_LIST, REGIONS } from "./regions";

const shell = '<html lang="en"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';

function expectLonLat(pair: readonly number[], label: string) {
  expect(pair, label).toHaveLength(2);
  const [lon, lat] = pair;
  expect(Number.isFinite(lon), label).toBe(true);
  expect(Number.isFinite(lat), label).toBe(true);
  expect(lon, label).toBeGreaterThanOrEqual(-180);
  expect(lon, label).toBeLessThanOrEqual(180);
  expect(lat, label).toBeGreaterThanOrEqual(-90);
  expect(lat, label).toBeLessThanOrEqual(90);
}

function expectBox(box: readonly number[], label: string) {
  expect(box, label).toHaveLength(4);
  const [west, south, east, north] = box;
  for (const value of box) expect(Number.isFinite(value), label).toBe(true);
  expect(west, label).toBeLessThan(east);
  expect(south, label).toBeLessThan(north);
  expectLonLat([west, south], label);
  expectLonLat([east, north], label);
}

function tags(html: string, path: string): string[] {
  const problems: string[] = [];
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  if (title.trim().length < 5) problems.push("title");
  if (description.trim().length < 10) problems.push("meta description");
  const url = `https://winegis.com${path}`;
  if (!html.includes(`rel="canonical" href="${url}"`)) problems.push("canonical");
  if (!html.includes('property="og:title" content="') || !html.includes('property="og:description" content="')) problems.push("og tags");
  if (!html.includes(`property="og:url" content="${url}"`)) problems.push("og:url");
  return problems;
}

describe("region config", () => {
  it("gives every region the fields and coordinates the map needs", () => {
    expect(REGION_LIST.map((region) => region.id).sort()).toEqual(Object.keys(REGIONS).sort());
    const ids = REGION_LIST.map((region) => region.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const region of REGION_LIST) {
      expect(region.id).toBe(REGIONS[region.id].id);
      expect(region.name.trim().length, region.id).toBeGreaterThan(0);
      expect(region.areaLabel.trim().length, region.id).toBeGreaterThan(0);
      expect(region.areaLegend.name.trim().length, region.id).toBeGreaterThan(0);
      expect(region.areaLegend.title.trim().length, region.id).toBeGreaterThan(0);
      expect(Array.isArray(region.areaLegend.items), region.id).toBe(true);
      expect(Array.isArray(region.legendLayers), region.id).toBe(true);
      expect(Array.isArray(region.overlays), region.id).toBe(true);
      expect(Array.isArray(region.chips), region.id).toBe(true);
      expect(Array.isArray(region.features), region.id).toBe(true);
      expect(region.appellationKind.trim().length, region.id).toBeGreaterThan(0);
      for (const flag of ["view3d", "dem", "analysis", "profile"] as const) {
        expect(typeof region.terrain[flag], `${region.id} terrain.${flag}`).toBe("boolean");
      }
      expectBox(region.box, region.id);
      for (const label of region.overviewLabels ?? []) expectLonLat(label.center, `${region.id} ${label.id}`);
      if (region.elevation) expectBox(region.elevation.bounds, `${region.id} elevation`);
      const geography = region.geographicalBoundaries?.bounds;
      if (geography) expectBox(geography, `${region.id} geography`);
      for (const cru of region.france?.crus?.items ?? []) expectLonLat(cru.center, `${region.id} ${cru.id}`);
    }
  });

  it("keeps guide slugs unique and pointed at a real region", () => {
    const slugs = ALL_GUIDES.map((guide) => guide.slug);
    expect(new Set(slugs).size, "duplicate guide slug").toBe(slugs.length);
    expect(new Set(slugs.map((slug) => slug.toLowerCase())).size).toBe(slugs.length);
    for (const guide of ALL_GUIDES) expect(guide.region in REGIONS, guide.slug).toBe(true);
  });
});

describe("page SEO", () => {
  it("has title, description, canonical and Open Graph tags, and lists indexable pages in the sitemap", () => {
    const xml = sitemapXML();
    const failures: string[] = [];
    const check = (path: string, hold: boolean) => {
      const html = pageHTML(shell, path);
      const missing = tags(html, path);
      if (missing.length) failures.push(`${path}: ${missing.join(", ")}`);
      const loc = `<loc>https://winegis.com${path}</loc>`;
      if (hold) {
        if (!html.includes("noindex")) failures.push(`${path}: hold page is indexable`);
        if (xml.includes(loc)) failures.push(`${path}: hold page is in the sitemap`);
      } else if (!xml.includes(loc)) {
        failures.push(`${path}: missing from sitemap`);
      }
    };
    check("/", false);
    for (const { path } of BUSINESS_PAGES) check(path, false);
    for (const path of INFO_PATHS) check(path, false);
    for (const guide of ALL_GUIDES) {
      for (const lang of GUIDE_LANGUAGES) check(guidePath(lang, guide.slug), Boolean(guide.hold));
    }
    const listed = new Set(["/", ...BUSINESS_PAGES.map(({ path }) => path), ...INFO_PATHS, ...ALL_GUIDES.filter((guide) => !guide.hold).flatMap((guide) => GUIDE_LANGUAGES.map((lang) => guidePath(lang, guide.slug)))]);
    const sitemapOnly = SITEMAP_PATHS.filter((path) => !listed.has(path));
    if (sitemapOnly.length) failures.push(`sitemap has paths the check did not visit: ${sitemapOnly.join(", ")}`);
    expect(failures).toEqual([]);
  }, 60000);

  it("has a title and description for every guide in every language", () => {
    for (const lang of GUIDE_LANGUAGES) {
      for (const guide of ALL_GUIDES) {
        const copy = guideCatalogs[lang].regions[guide.slug];
        expect(copy?.title?.trim().length, `${lang} ${guide.slug} title`).toBeGreaterThan(0);
        expect(copy?.description?.trim().length, `${lang} ${guide.slug} description`).toBeGreaterThan(0);
      }
    }
  });
});
