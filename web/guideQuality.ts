import { readFileSync } from "node:fs";
import north from "../internal/aoc/france_catalog_north.json";
import south from "../internal/aoc/france_catalog_south.json";
import { ORIGIN_CATALOG as origins } from "./src/origins";
import { PRIORAT_VILLAGES } from "./src/priorat";
import { guideCatalogs } from "./src/pages/RegionGuide";
import { GUIDE_LANGUAGES, type RegionGuide } from "./src/pages/regionGuides";

/**
 * Minimum quality for a generated region guide (#12). A guide that misses any line is still generated, so the URL
 * works, but it is noindex and left out of the sitemap, hreflang and internal link lists (`hold` in regionGuides.ts).
 * web/seo.test.ts checks that every guide's `hold` matches what this file computes.
 */
export const QUALITY = {
  /** body sections besides intro and limitations */
  minSections: 3,
  /** characters of intro + sections + limitations, per language (Korean and Japanese are denser) */
  minBodyChars: { fr: 800, it: 800, es: 800, en: 800, ja: 350, ko: 350 },
  /** distinct source links */
  minSources: 2,
  /** named areas (appellations, geographical units, village zones, municipal references) with a shape on the map */
  minMappedAreas: 4,
};

/**
 * Major regions the owner approved for indexing below `minMappedAreas`: the eight curated German regions (2026-12-23) and
 * six curated Italian ones (2026-12-24). They draw one outline each, Bolgheri and Montalcino two. Add a region only with
 * the same approval; a short map alone does not qualify.
 */
const SINGLE_OUTLINE_REGIONS = new Set(["mosel", "pfalz", "rheinhessen", "nahe", "ahr", "rheingau", "baden", "franken",
  "bolgheri", "montalcino", "conegliano-valdobbiadene", "franciacorta", "soave", "montepulciano"]);

const frenchRegions = [...north, ...south] as { id: string; entries: { inao_ids: string[] }[] }[];
const mappedOrigin = (id: string) => origins.units.filter(u => u.origin_id === id && u.boundary).length;

/**
 * Named areas that have geometry on the map, counted from data in this repository, or null when the region's
 * boundaries are built outside it (.data/build) and cannot be counted here.
 */
export function mappedAreas(region: string): number | null {
  const french = frenchRegions.find(r => r.id === region);
  if (french) return french.entries.filter(e => e.inao_ids.length > 0).length;
  const gi = origins.origins.find(o => o.id === region && o.designation === "GI");
  if (gi?.units_status === "none_registered" && gi.boundary) return 1;
  if (gi ||
      ["barolo", "barbaresco", "chianti-classico", "etna"].includes(region)) return mappedOrigin(region);
  if (region === "priorat") return PRIORAT_VILLAGES.length;
  if (region === "mendoza" || region === "uco-valley") {
    const file = readFileSync(new URL(`./public/data/${region}-departments.geojson`, import.meta.url), "utf8");
    return 1 + new Set((JSON.parse(file) as { features: { properties: { name: string } }[] }).features.map(f => f.properties.name)).size;
  }
  if (origins.origins.some(o => o.region_id === region && o.names_only)) return 0;
  const appellations = origins.origins.filter(o => o.region_id === region && o.boundary);
  if (appellations.length) return appellations.reduce((total, o) => total + 1 + mappedOrigin(o.id), 0);
  if (region === "ribera" || region === "rioja") {
    const file = readFileSync(new URL(`./public/data/${region}-municipalities.geojson`, import.meta.url), "utf8");
    return new Set((JSON.parse(file) as { features: { properties: { name: string } }[] }).features.map(f => f.properties.name)).size;
  }
  return null;
}

/** Reasons a region guide falls short; empty when it meets the bar. */
export function shortfalls(guide: RegionGuide): string[] {
  const reasons: string[] = [];
  for (const lang of GUIDE_LANGUAGES) {
    const copy = guideCatalogs[lang].regions[guide.slug];
    if (!copy) { reasons.push(`copy-${lang}`); continue; }
    if (copy.sections.length < QUALITY.minSections) reasons.push(`sections-${lang}`);
    const body = [copy.intro, ...copy.sections.map(s => s.text), copy.limitations].join("").length;
    if (body < QUALITY.minBodyChars[lang]) reasons.push(`body-${lang}`);
  }
  if (new Set(guide.sources.map(s => s.url)).size < QUALITY.minSources) reasons.push("sources");
  const areas = mappedAreas(guide.region);
  // A complete GI can have fewer than four officially registered subdivisions.
  const completeGI = origins.origins.some(o => o.id === guide.region && o.designation === "GI" &&
    o.boundary && (o.units_status === "none_registered" ? !origins.units.some(u => u.origin_id === o.id) :
      o.units_status === "complete" && areas !== null && areas > 0 && areas === origins.units.filter(u => u.origin_id === o.id).length));
  const minAreas = SINGLE_OUTLINE_REGIONS.has(guide.region) ? 1 : QUALITY.minMappedAreas;
  if (!completeGI && areas !== null && areas < minAreas) reasons.push("mapped-areas");
  return reasons;
}
