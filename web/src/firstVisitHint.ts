import { track } from "./analytics";
import { readDeepLink } from "./deeplink";
import { REGIONS, type RegionId } from "./regions";

/** This browser has closed the first-screen hint, or storage cannot remember that. */
export const FIRST_VISIT_HINT_KEY = "winegis.firstVisitHint";

/**
 * Chips in display order. A region is offered only when the app has a camera
 * box and real 3D terrain for it, so the hint never names a place we cannot open.
 */
export const QUICK_PICK_PREFERENCE = ["bordeaux", "burgundy", "barolo", "champagne"] as const;

export interface QuickPickRegion {
  id: RegionId;
  name: string;
}

export function quickPickRegions(): QuickPickRegion[] {
  return QUICK_PICK_PREFERENCE.flatMap((id) => {
    const region = REGIONS[id];
    if (!region || region.box.length !== 4 || !region.terrain.view3d || !region.terrain.dem) return [];
    return [{ id, name: region.name }];
  });
}

/** Used by tests to prove a missing or flat region is left out. */
export function quickPicksFrom(
  regions: Partial<Record<string, { name: string; box: readonly number[]; terrain: { view3d: boolean; dem: boolean } }>>,
): { id: string; name: string }[] {
  return QUICK_PICK_PREFERENCE.flatMap((id) => {
    const region = regions[id];
    if (!region || region.box.length !== 4 || !region.terrain.view3d || !region.terrain.dem) return [];
    return [{ id, name: region.name }];
  });
}

export function firstVisitHintDismissed(): boolean {
  try { return localStorage.getItem(FIRST_VISIT_HINT_KEY) === "off"; }
  catch { return true; }
}

export function dismissFirstVisitHint(): void {
  try { localStorage.setItem(FIRST_VISIT_HINT_KEY, "off"); }
  catch { /* The hint still closes for this view. */ }
}

/**
 * The hint is only for a first visit to the bare home map.
 * A region page, shared scene, focus link, or an explicit tour request has already arrived.
 * Someone who already finished the spotlight tour is not shown a second first-run prompt.
 */
export function showFirstVisitHint(opts: {
  pathname: string;
  search: string;
  dismissed: boolean;
  guideSeen: boolean;
  incomingScene?: boolean;
  webglFallback?: boolean;
}): boolean {
  if (opts.dismissed || opts.guideSeen || opts.incomingScene || opts.webglFallback) return false;
  const query = new URLSearchParams(opts.search);
  if (query.has("guide") || query.has("scene") || query.has("focus") || (query.get("kind") && query.get("id"))) return false;
  const link = readDeepLink(opts.pathname, opts.search);
  if (link.region || link.focus !== undefined || link.pageItem) return false;
  const path = opts.pathname.replace(/\/+$/, "") || "/";
  return path === "/";
}

/**
 * The blocking tour stays available from the help menu and ?guide=1.
 * On the bare home the first-screen hint replaces it, including after that hint is dismissed,
 * so a refresh does not trade the hint for the tour.
 */
export function autoStartGuide(opts: {
  pathname: string;
  search: string;
  showHint: boolean;
  hasInitialScene: boolean;
  hasShare: boolean;
  hasFocus: boolean;
  guideSeen: boolean;
}): boolean {
  if (new URLSearchParams(opts.search).has("guide")) return true;
  if (opts.showHint || opts.hasInitialScene || opts.hasShare || opts.hasFocus || opts.guideSeen) return false;
  const path = opts.pathname.replace(/\/+$/, "") || "/";
  return path !== "/";
}

/** Escape closes the hint. It does not steal Escape from a field, the help menu, or a dialog. */
export function hintDismissOnEscape(opts: { key: string; tag: string; helpOpen: boolean; dialogOpen: boolean }): boolean {
  if (opts.key !== "Escape" || opts.helpOpen || opts.dialogOpen) return false;
  return opts.tag !== "INPUT" && opts.tag !== "TEXTAREA" && opts.tag !== "SELECT";
}

/** A map gesture the visitor made. Programmatic flies have no original event. */
export function isUserMapGesture(event: { originalEvent?: Event | null }): boolean {
  return !!event.originalEvent;
}

export function trackHintShown(): void {
  track("hint_shown");
}

export function trackHintDismiss(): void {
  track("hint_dismiss");
}

/** Region id only. Hint copy is not a parameter. */
export function trackQuickPick(region: RegionId): void {
  track("quickpick_click", { region });
}
