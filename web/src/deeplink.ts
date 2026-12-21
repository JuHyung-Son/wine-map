import { ORIGIN_CATALOG, ORIGINS } from "./origins";
import { cruVillages } from "./champagneGuide";
import { REGIONS, type RegionId } from "./regions";
import { findGuide } from "./pages/regionGuides";
import { LANGUAGES, type Locale } from "./locale";
import type { BBox } from "./tree";
import type { FeatureKind } from "./map/MapView";

/** A shareable link that opens the map on a region, optionally focused on one named unit (?focus=slug). */
export interface DeepLink {
  /** Language from /{lang}/regions/{slug} or ?lang=. */
  lang?: Locale;
  /** Map region from /{lang}/regions/{slug} or ?region=. */
  region?: RegionId;
  /** Raw ?focus= value; undefined when the parameter is absent. */
  focus?: string;
  focusBox?: BBox;
  atlas?: boolean;
  terrain?: boolean;
  /** The place a village/climat guide page is about (/en/regions/chablis); used when ?focus= is absent or unknown. */
  pageItem?: { kind: string; id: string };
}

const isLocale = (v: string | null | undefined): v is Locale => !!v && Object.hasOwn(LANGUAGES, v);
const isRegion = (v: string | null | undefined): v is RegionId => !!v && Object.hasOwn(REGIONS, v);

export function readDeepLink(pathname: string, search: string): DeepLink {
  const q = new URLSearchParams(search);
  const link: DeepLink = {};
  const guide = findGuide(pathname.replace(/\/+$/, "") || "/");
  if (guide) {
    link.lang = guide.lang;
    if (isRegion(guide.guide.region)) link.region = guide.guide.region;
    if (guide.guide.item) link.pageItem = { kind: guide.guide.item.kind, id: guide.guide.item.id };
  }
  const lang = q.get("lang");
  if (isLocale(lang)) link.lang = lang;
  const region = q.get("region");
  if (isRegion(region)) link.region = region;
  if (q.has("focus")) link.focus = (q.get("focus") ?? "").trim();
  const boxes = link.region && REGIONS[link.region].focusBoxes;
  if (boxes && link.focus && Object.hasOwn(boxes, link.focus)) link.focusBox = boxes[link.focus];
  if (q.get("basemap") === "atlas") link.atlas = true;
  if (q.get("terrain") === "1") link.terrain = true;
  return link;
}

/** Lowercase ASCII slug: accents, apostrophes and punctuation removed ("Serralunga d’Alba" → "serralunga-dalba"). */
export function placeSlug(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae")
    .replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export type FocusKind = Extract<FeatureKind, "origin" | "origin-unit" | "bx" | "chateau" | "rh" | "fr" | "ava" | "champagne-cru"> | "climat";
export interface FocusUnit {
  kind: FocusKind;
  id: string;
  region: RegionId;
  name: string;
  /** Slugs that select this unit. */
  keys: string[];
  bbox?: BBox | null;
  point?: [number, number] | null;
}

const COMUNE_PREFIX = /^del comune di\s+/i;
function keysFor(id: string, names: (string | undefined)[]): string[] {
  const keys = new Set<string>([placeSlug(id)]);
  for (const n of names) {
    if (!n) continue;
    keys.add(placeSlug(n));
    if (COMUNE_PREFIX.test(n)) keys.add(placeSlug(n.replace(COMUNE_PREFIX, "")));
  }
  keys.delete("");
  return [...keys];
}

/** Mapped origins, their geographical units and Champagne crus. */
export const BUNDLED_FOCUS_UNITS: FocusUnit[] = [
  ...ORIGIN_CATALOG.origins.flatMap((o): FocusUnit[] => {
    if (!isRegion(o.region_id) || !o.boundary?.bbox) return [];
    return [{ kind: "origin", id: o.id, region: o.region_id, name: o.name, keys: keysFor(o.id, [o.name]), bbox: o.boundary.bbox }];
  }),
  ...ORIGIN_CATALOG.units.flatMap((u): FocusUnit[] => {
    const region = ORIGINS[u.origin_id]?.region_id;
    if (!isRegion(region)) return [];
    return [{ kind: "origin-unit", id: u.id, region, name: u.name, keys: keysFor(u.id, [u.name, u.municipality]), bbox: u.boundary?.bbox ?? u.context_boundary?.bbox ?? null }];
  }),
  ...cruVillages.map((v): FocusUnit => ({ kind: "champagne-cru", id: v.id, region: "champagne", name: v.cdc_name, keys: keysFor(v.id, [v.cdc_name]), bbox: v.bbox?.length === 4 ? v.bbox as BBox : null })),
];

export interface LoadedCatalogs {
  climats?: { id: string; name: string; official?: string; aliases?: string[]; bbox?: BBox }[];
  bordeaux?: { entries: { id: string; name: string; official?: string; bbox?: BBox }[]; chateaux: { id: string; name: string; lonlat: [number, number] | null }[] };
  rhone?: { id: string; name: string; official?: string; bbox?: BBox }[];
  france?: { id: RegionId; entries: { id: string; name: string; bbox?: BBox }[] }[];
  avas?: { id: string; name: string; region: RegionId; bbox: BBox }[];
}

/** Units from catalogs the app loads after start-up. */
export function loadedFocusUnits(c: LoadedCatalogs): FocusUnit[] {
  return [
    ...(c.climats ?? []).map((e): FocusUnit => ({ kind: "climat", id: e.id, region: "burgundy", name: e.name, keys: keysFor(e.id, [e.name, e.official, ...(e.aliases ?? [])]), bbox: e.bbox ?? null })),
    ...(c.bordeaux?.entries ?? []).map((e): FocusUnit => ({ kind: "bx", id: e.id, region: "bordeaux", name: e.name, keys: keysFor(e.id, [e.name, e.official]), bbox: e.bbox ?? null })),
    ...(c.bordeaux?.chateaux ?? []).map((e): FocusUnit => ({ kind: "chateau", id: e.id, region: "bordeaux", name: e.name, keys: keysFor(e.id, [e.name]), point: e.lonlat })),
    ...(c.rhone ?? []).map((e): FocusUnit => ({ kind: "rh", id: e.id, region: "rhone", name: e.name, keys: keysFor(e.id, [e.name, e.official]), bbox: e.bbox ?? null })),
    ...(c.france ?? []).flatMap((r) => r.entries.map((e): FocusUnit => ({ kind: "fr", id: e.id, region: r.id, name: e.name, keys: keysFor(e.id, [e.name]), bbox: e.bbox ?? null }))),
    ...(c.avas ?? []).map((e): FocusUnit => ({ kind: "ava", id: e.id, region: e.region, name: e.name, keys: keysFor(e.id, [e.name]), bbox: e.bbox })),
  ];
}

export type FocusResolution =
  | { status: "found"; unit: FocusUnit }
  | { status: "ambiguous"; matches: FocusUnit[] }
  | { status: "unknown" };

/** Exact id first, then slug. Several different units with the same slug are ambiguous (the caller falls back to the region). */
export function resolveFocus(focus: string, region: RegionId | undefined, units: FocusUnit[]): FocusResolution {
  const pool = region ? units.filter((u) => u.region === region) : units;
  const distinct = (list: FocusUnit[]) => [...new Map(list.map((u) => [`${u.kind}:${u.id}`, u])).values()];
  const byId = distinct(pool.filter((u) => u.id === focus));
  if (byId.length === 1) return { status: "found", unit: byId[0] };
  const slug = placeSlug(focus);
  if (!slug) return { status: "unknown" };
  const bySlug = distinct(pool.filter((u) => u.keys.includes(slug)));
  if (bySlug.length === 1) return { status: "found", unit: bySlug[0] };
  if (bySlug.length > 1) {
    // Duplicate records of one place (same name and extent) are not ambiguous.
    // Only collapse duplicates when they carry the same known extent; without geometry they may be different places.
    const shapes = new Set(bySlug.map((u) => (u.bbox ?? u.point) ? JSON.stringify([placeSlug(u.name), u.bbox ?? null, u.point ?? null]) : `id:${u.kind}:${u.id}`));
    if (shapes.size === 1) return { status: "found", unit: bySlug[0] };
    return { status: "ambiguous", matches: bySlug };
  }
  return { status: "unknown" };
}

/** Shareable deep link on the region's guide URL, e.g. /en/regions/barolo?focus=serralunga-dalba. */
export function deepLinkURL(origin: string, lang: Locale, guideSlug: string, focus?: string, utm: Partial<Record<"utm_source" | "utm_medium" | "utm_campaign" | "utm_content", string>> = {}) {
  const url = new URL(`/${lang}/regions/${guideSlug}`, origin);
  if (focus) url.searchParams.set("focus", focus);
  for (const [k, v] of Object.entries(utm)) if (v) url.searchParams.set(k, v);
  return url.href;
}
