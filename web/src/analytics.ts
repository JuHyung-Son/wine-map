import { getLocale } from "./locale";

type Params = Record<string, string | number | boolean | undefined>;
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}
const GA_ID = (import.meta.env.VITE_GA_ID as string | undefined)?.trim();
let on = false;
let selectedRegion: string | undefined;
export function setAnalyticsRegion(region: string) { selectedRegion = region; }

const CATEGORIES: Record<string, readonly string[]> = {
  media_type: ["image", "video"],
  export_method: ["download", "share"],
  action: ["create", "update", "delete", "open", "save", "load", "share", "generate", "export"],
  result: ["start", "generated", "download_requested", "share_resolved", "cancelled", "error", "success", "requested", "completed", "dismissed"],
  interaction_source: ["user", "initial", "shared_link", "saved_scene", "film"],
  pin_count_bucket: ["0", "1", "2-5", "6-20", "21-50"],
  link_format: ["short", "legacy"],
  guide_step: ["welcome", "search", "regions", "details", "layers", "terrain", "image", "scenes", "video", "help"],
};
// Never send free text (search queries, error messages, contact fields) to GA.
const PARAMS = new Set(["climat_id", "feature_kind", "feature_id", "region", "selected_region", "entry_point", "layer", "enabled", "analysis", "story", "label", "step", "steps", "kind", "result_count", "result_position", "search_type", "section", "error_code", "resource_type", ...Object.keys(CATEGORIES)]);
export function analyticsParams(params: Params): Params {
  return Object.fromEntries(Object.entries(params).filter(([k,v]) => PARAMS.has(k) && v !== undefined && (!CATEGORIES[k] || (typeof v === "string" && CATEGORIES[k].includes(v))) && (typeof v !== "number" || Number.isFinite(v))).map(([k,v]) => [k, typeof v === "boolean" ? String(v) : typeof v === "string" ? v.slice(0,100) : v]));
}
export function analyticsLocation(href: string): string {
  const u = new URL(href);
  const query = new URLSearchParams();
  // Campaign labels are controlled by our UTM naming convention; no share camera or arbitrary query values.
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "lang"]) {
    const v = u.searchParams.get(key);
    if (v && /^[a-zA-Z0-9_-]{1,100}$/.test(v)) query.set(key,v);
  }
  return u.origin + (u.pathname.startsWith("/s/") ? "/s/shared" : u.pathname) + (query.size ? `?${query}` : "");
}
export function initAnalytics() {
  if (on || !GA_ID || import.meta.env.DEV || location.hostname !== "winegis.com") return;
  on = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag ??= function gtag() {
    // gtag requires an arguments object, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  if (!document.querySelector("script[data-google-tag]")) window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: analyticsLocation(location.href),
    page_referrer: document.referrer ? new URL(document.referrer).origin : "",
    ui_language: getLocale(),
  });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  if (!document.querySelector("script[data-google-tag]")) {
    s.dataset.googleTag = "";
    document.head.appendChild(s);
  }
  let errors = 0;
  const send = (error_code: string) => {
    if (errors++ < 10) track("exception", { error_code });
  };
  window.addEventListener("error", () => send("uncaught_error"));
  window.addEventListener("unhandledrejection", () => send("unhandled_rejection"));
}
export function track(name: string, params: Params = {}) {
  if (on) window.gtag?.("event", name, { send_to: GA_ID, selected_region: selectedRegion, ui_language: getLocale(), measurement_version: "3", ...analyticsParams(params) });
}

export function pinCountBucket(count: number): string {
  return count <= 0 ? "0" : count === 1 ? "1" : count <= 5 ? "2-5" : count <= 20 ? "6-20" : "21-50";
}
