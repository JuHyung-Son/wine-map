import { getLocale, LANGUAGES } from "./locale";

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

export const EXCEPTION_CODES = [
  "webgl2_unavailable",
  "extension",
  "script_error",
  "chunk_load",
  "resize_observer",
  "maplibre_uncaught",
  "uncaught_error",
  "unhandled_rejection",
] as const;
export type ExceptionCode = (typeof EXCEPTION_CODES)[number];

/** Built-in error constructors we may report by name. Anything else is "other"; no custom text is sent. */
export const ERROR_NAMES = ["TypeError", "ReferenceError", "RangeError", "SyntaxError", "EvalError", "URIError", "DOMException", "AggregateError", "Error"] as const;
/** Where the failing script came from: our same-origin code, MapLibre, another origin, or nothing the browser told us. */
export const SCRIPT_GROUPS = ["app_bundle", "maplibre", "unknown", "empty"] as const;
export type ErrorName = (typeof ERROR_NAMES)[number] | "other" | "none";
export type ScriptGroup = (typeof SCRIPT_GROUPS)[number];

/** Which kind of page a Web Vitals report belongs to. */
export const PAGE_TYPES = ["map", "shared_map", "embed", "info"] as const;
export type PageType = (typeof PAGE_TYPES)[number];

const CATEGORIES: Record<string, readonly string[]> = {
  media_type: ["image", "video"],
  export_method: ["download", "share", "quick"],
  action: ["create", "update", "delete", "open", "save", "load", "share", "generate", "export", "copy"],
  error_name: [...ERROR_NAMES, "other", "none"],
  script_group: SCRIPT_GROUPS,
  result: ["start", "generated", "download_requested", "share_resolved", "cancelled", "error", "success", "requested", "completed", "dismissed"],
  interaction_source: ["user", "initial", "shared_link", "saved_scene", "film"],
  pin_count_bucket: ["0", "1", "2-5", "6-20", "21-50"],
  link_format: ["short", "legacy"],
  guide_step: ["welcome", "search", "regions", "details", "layers", "terrain", "image", "scenes", "video", "help"],
  country: ["france", "italy", "spain", "portugal", "germany", "austria", "united_states", "chile", "argentina", "south_africa", "australia", "new_zealand"],
  page: ["map"],
  page_type: PAGE_TYPES,
  page_lang: Object.keys(LANGUAGES),
  metric_name: ["LCP", "TTFB", "INP", "CLS", "FCP"],
  metric_rating: ["good", "needs-improvement", "poor"],
};
// Never send free text (search queries, error messages, contact fields) to GA.
// region_name is a catalog label. Addresses, URLs and other free text are dropped.
const REGION_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .·'’-]{0,79}$/u;
const regionNameOk = (v: unknown) => typeof v === "string" && REGION_NAME.test(v) && !/[@/\\?&=%]/.test(v);
const PARAMS = new Set(["climat_id", "feature_kind", "feature_id", "region", "region_name", "selected_region", "entry_point", "layer", "enabled", "analysis", "story", "label", "step", "steps", "kind", "result_count", "result_position", "search_type", "section", "error_code", "resource_type", "region_id", "metric_value_ms", "map_first_load_ms", "map_first_idle_ms", "non_interaction", ...Object.keys(CATEGORIES)]);
export function analyticsParams(params: Params): Params {
  return Object.fromEntries(Object.entries(params).filter(([k,v]) => PARAMS.has(k) && v !== undefined && (!CATEGORIES[k] || (typeof v === "string" && CATEGORIES[k].includes(v))) && (typeof v !== "number" || Number.isFinite(v)) && (k !== "region_name" || regionNameOk(v))).map(([k,v]) => [k, typeof v === "boolean" && k !== "non_interaction" ? String(v) : typeof v === "string" ? v.slice(0,100) : v]));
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

export type ExceptionInput = {
  message?: string;
  filename?: string;
  error?: unknown;
  reason?: unknown;
};

function fieldText(value: unknown): string {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const err = value as { name?: unknown; message?: unknown; stack?: unknown; filename?: unknown; fileName?: unknown; sourceURL?: unknown };
  return [err.name, err.message, err.filename, err.fileName, err.sourceURL, err.stack].filter((part): part is string => typeof part === "string").join("\n");
}

/** Classify a window error or unhandled rejection. Inspects the event locally; never returns raw messages. */
export function classifyException(event: ExceptionInput | undefined, kind: "error" | "rejection"): ExceptionCode {
  const text = [event?.message, event?.filename, fieldText(event?.error), fieldText(event?.reason)].join("\n");
  if (/(?:chrome|moz|safari-web|safari|ms-browser)-extension:\/\/|webkit-masked-url:\/\//i.test(text)) return "extension";
  const message = typeof event?.message === "string" ? event.message : "";
  if (kind === "error" && /^Script error\.?$/.test(message) && event?.error == null) return "script_error";
  if (/resizeobserver loop/i.test(text)) return "resize_observer";
  if (/loading chunk [\w./-]+ failed|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|chunkloaderror/i.test(text)) return "chunk_load";
  if (/gpuinitializationerror|webgl2 is required|failed to initialize webgl|does not support webgl2/i.test(text)) return "webgl2_unavailable";
  if (/maplibre-gl|\/assets\/maplibre/i.test(text)) return "maplibre_uncaught";
  return kind === "rejection" ? "unhandled_rejection" : "uncaught_error";
}

const NAME_IN_MESSAGE = new RegExp(`^(?:Uncaught )?(${ERROR_NAMES.join("|")})\\b`);

/** The error's constructor name, only when it is a built-in one. Never the message. */
export function classifyErrorName(event: ExceptionInput | undefined, kind: "error" | "rejection"): ErrorName {
  const thrown = kind === "rejection" ? event?.reason : event?.error;
  if (thrown && typeof thrown === "object") {
    if (typeof DOMException !== "undefined" && thrown instanceof DOMException) return "DOMException";
    const name = (thrown as { name?: unknown }).name;
    if (typeof name !== "string") return "none";
    return (ERROR_NAMES as readonly string[]).includes(name) ? (name as ErrorName) : "other";
  }
  const named = typeof event?.message === "string" ? NAME_IN_MESSAGE.exec(event.message)?.[1] : undefined;
  return (named as ErrorName | undefined) ?? "none";
}

function pageOrigin(): string {
  try { return new URL(location.href).origin; } catch { return ""; }
}

/** Which script failed, from the event's filename or the top of its stack. Only the group is returned, never the URL. */
export function classifyScriptGroup(event: ExceptionInput | undefined, kind: "error" | "rejection", origin = pageOrigin()): ScriptGroup {
  const thrown = kind === "rejection" ? event?.reason : event?.error;
  const stack = thrown && typeof thrown === "object" && typeof (thrown as { stack?: unknown }).stack === "string" ? (thrown as { stack: string }).stack : "";
  const source = (typeof event?.filename === "string" && event.filename) || /https?:\/\/[^\s)]+/.exec(stack)?.[0] || "";
  if (!source) return "empty";
  let url: URL;
  try { url = new URL(source); } catch { return "unknown"; }
  if (/^\/assets\/maplibre/.test(url.pathname)) return "maplibre";
  return origin && url.origin === origin ? "app_bundle" : "unknown";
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
  const send = (event: ExceptionInput, kind: "error" | "rejection") => {
    const code = classifyException(event, kind);
    // Browsers fire this when a ResizeObserver callback needs another frame; nothing is broken and it must not use up the page's 10 reports.
    if (code === "resize_observer") return;
    if (errors++ >= 10) return;
    track("exception", {
      error_code: code,
      error_name: classifyErrorName(event, kind),
      script_group: classifyScriptGroup(event, kind),
    });
  };
  window.addEventListener("error", event => send(event, "error"));
  window.addEventListener("unhandledrejection", event => send(event, "rejection"));
}
export function track(name: string, params: Params = {}) {
  if (on) window.gtag?.("event", name, { send_to: GA_ID, selected_region: selectedRegion, ui_language: getLocale(), measurement_version: "3", ...analyticsParams(params) });
}

export function pinCountBucket(count: number): string {
  return count <= 0 ? "0" : count === 1 ? "1" : count <= 5 ? "2-5" : count <= 20 ? "6-20" : "21-50";
}
