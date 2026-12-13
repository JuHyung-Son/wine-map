import { track } from "./analytics";
import configured from "./data/reelsShortcuts.json";
import type { Locale } from "./locale";
import { guidePath, LISTED_GUIDES, LISTED_REGION_GUIDES } from "./pages/regionGuides";
import { REGIONS, type RegionId } from "./regions";

/**
 * Home-page links to region pages featured in recent Reels.
 * Add an entry to data/reelsShortcuts.json: `region` is a map region id,
 * `label` is a Korean UI string (English and Japanese live in the locale catalogs),
 * and optional `guide` is a listed guide slug in that same region.
 * Entries whose region or guide is not in the app are skipped.
 */
export interface ReelsShortcutInput {
  region: string;
  label: string;
  guide?: string;
}

export interface ReelsShortcutLink {
  region: RegionId;
  label: string;
  href: string;
}

const isRegion = (id: string): id is RegionId => Object.hasOwn(REGIONS, id);

export function reelsShortcutLinks(lang: Locale, items: readonly ReelsShortcutInput[] = configured): ReelsShortcutLink[] {
  const links: ReelsShortcutLink[] = [];
  for (const item of items) {
    const label = item.label?.trim();
    if (!label || !isRegion(item.region)) continue;
    const guide = item.guide
      ? LISTED_GUIDES.find((entry) => entry.slug === item.guide && entry.region === item.region)
      : LISTED_REGION_GUIDES.find((entry) => entry.region === item.region);
    if (!guide) continue;
    links.push({ region: item.region, label, href: guidePath(lang, guide.slug) });
  }
  return links;
}

/** The shortcut is only for the bare home map. A region page, shared scene, or focus link has already arrived. */
export function showReelsShortcut(opts: {
  pathname: string;
  search: string;
  dismissed: boolean;
  incomingScene?: boolean;
}): boolean {
  if (opts.dismissed || opts.incomingScene) return false;
  const path = opts.pathname.replace(/\/+$/, "") || "/";
  if (path !== "/") return false;
  const query = new URLSearchParams(opts.search);
  if (query.get("region") || query.has("scene") || query.has("focus") || (query.get("kind") && query.get("id"))) return false;
  return true;
}

export const REELS_SHORTCUT_KEY = "winegis.reelsShortcut";

export function reelsShortcutDismissed(): boolean {
  try { return localStorage.getItem(REELS_SHORTCUT_KEY) === "off"; }
  catch { return false; }
}

export function dismissReelsShortcut(): void {
  try { localStorage.setItem(REELS_SHORTCUT_KEY, "off"); }
  catch { /* The bar still closes for this view. */ }
}

/** Region id only. Reel titles, account names and URLs are not parameters. */
export function trackReelsShortcut(region: RegionId): void {
  track("reels_shortcut_click", { region });
}
