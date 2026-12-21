import type * as maplibregl from "maplibre-gl";
import coverage from "../../../internal/ign/france_bounds.json";

/**
 * IGN tiles come through our server's caching relay (/ign/..., see
 * internal/ign), which already retries upstream; this browser-side retry
 * is the fallback for a relay answer that still failed. MapLibre does not
 * retry a failed tile, so it would otherwise stay a hole.
 */
export const RETRY_PROTOCOL = "ignretry";

/** Base URL of the IGN relay on our own server. */
export const IGN_RELAY = `${typeof location === "undefined" ? "http://127.0.0.1:8090" : location.origin}/ign`;

/** Statuses worth another try for the upstream IGN tiles behind the relay. */
const TRANSIENT = new Set([400, 404, 408, 429, 500, 502, 503, 504]);

/**
 * Our own tile endpoints (`/tiles/*`, other `/ign/maps/*` providers): a 400 or
 * 404 is a real answer there (outside coverage, empty tile) and MapLibre
 * already treats a 404 as "no tile", so only server and network failures retry.
 */
export const TRANSIENT_OWN = new Set([408, 429, 500, 502, 503, 504]);

/** Waits before the 2nd, 3rd and 4th attempt (ms); IGN failures come in bursts. */
export const RETRY_DELAYS = [300, 1000, 3000];

/**
 * Further waits (ms) used only while the server is unreachable (network error,
 * 502/503/504; the IGN relay lives on the same server). Every deploy restarts the single server and CloudFront answers 504
 * for one to two minutes; a tile that keeps waiting loads by itself afterwards, while a
 * tile that gave up stays a hole until the page is reloaded.
 */
export const OUTAGE_DELAYS = [5000, 8000, 10000, 15000, 15000, 15000, 15000];
const OUTAGE_STATUSES = new Set([502, 503, 504]);
const isOutage = (e: unknown) => e instanceof HTTPError ? OUTAGE_STATUSES.has(e.status) : true;

/** Rewrites an http(s) URL to go through the retrying protocol. */
export const viaRetry = (url: string) => url.replace(/^https?:\/\//, `${RETRY_PROTOCOL}://`);

/**
 * Sends a same-origin tile template through the retrying protocol. Other
 * hosts and templates that already retry are returned unchanged.
 */
export function retrySameOrigin(template: string, origin = typeof location === "undefined" ? "" : location.origin): string {
  if (template.startsWith(`${RETRY_PROTOCOL}://`)) return template;
  if (origin && template.startsWith("/") && !template.startsWith("//")) return viaRetry(origin + template);
  return origin && template.startsWith(`${origin}/`) ? viaRetry(template) : template;
}

/** Same as retrySameOrigin for every `tiles` template and GeoJSON file URL (`data`) of the given sources. */
export function retrySameOriginSources<T extends { tiles?: string[]; data?: unknown }>(sources: Record<string, T>, origin?: string): Record<string, T> {
  return Object.fromEntries(Object.entries(sources).map(([id, s]) => [id, {
    ...s,
    ...(s.tiles?.length ? { tiles: s.tiles.map(t => retrySameOrigin(t, origin)) } : {}),
    // GeoJSON sources load `data` when it is a URL; inline objects and arrays are left alone.
    ...(typeof s.data === "string" ? { data: retrySameOrigin(s.data, origin) } : {}),
  }]));
}

/** IGN upstream tiles keep the wide status set; everything else uses the narrow one. */
const isRelayedIGN = (url: string) => /\/ign\/(?:tms|wmts)\//.test(url);
const fromRetry = (url: string) => url.replace(`${RETRY_PROTOCOL}://`, `${typeof location === "undefined" ? "http:" : location.protocol}//`);

const newBoxes = Object.values(coverage.newRegions);
export const ignDetailBoxes = [coverage.detail, coverage.champagne, ...newBoxes];
/** A style source accepts one bbox; the relay and protocol keep its gaps inert. */
export const expandedIGNBounds = newBoxes.reduce<[number, number, number, number]>(
  (b, n) => [Math.min(b[0], n[0]), Math.min(b[1], n[1]), Math.max(b[2], n[2]), Math.max(b[3], n[3])],
  [-4.5, 42.3, 6.3, 50],
);

/** Unchanged non-tile resources flow through; a disallowed tile is rendered empty. */
export function emptyIGNTile(url: string): "vector" | "raster" | undefined {
  const path = new URL(url).pathname;
  const match = path.match(/^\/ign\/(tms\/PLAN\.IGN|wmts\/(?:ORTHOIMAGERY\.ORTHOPHOTOS|GEOGRAPHICALGRIDSYSTEMS\.PLANIGNV2))\/(\d+)\/(\d+)\/(\d+)\.(?:pbf|png|jpg)$/);
  if (!match) return undefined;
  const [, route, tz, tx, ty] = match;
  const [z, x, y] = [Number(tz), Number(tx), Number(ty)];
  const n = 2 ** z;
  const lon = (col: number) => col / n * 360 - 180;
  const lat = (row: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * row / n))) * 180 / Math.PI;
  const [w, s, e, t] = [lon(x), lat(y + 1), lon(x + 1), lat(y)];
  const covers = z <= coverage.horizonMaxZoom ? [coverage.horizon, ...newBoxes] : ignDetailBoxes;
  if (covers.some(b => e >= b[0] && w <= b[2] && t >= b[1] && s <= b[3])) return undefined;
  return route.startsWith("tms") ? "vector" : "raster";
}

const transparentPNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=";

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(signal.reason);
      },
      { once: true },
    );
  });

export class HTTPError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`${status} ${url}`);
  }
}

/**
 * fetch with retries on transient statuses and network errors. `outageDelays`
 * extend the schedule, but only while the last failure says the server is down.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit & { signal: AbortSignal },
  fetchFn: typeof fetch = fetch,
  delays: number[] = RETRY_DELAYS,
  transient: ReadonlySet<number> = TRANSIENT,
  outageDelays: number[] = [],
): Promise<Response> {
  const waits = [...delays, ...outageDelays];
  let last: unknown;
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    if (attempt > 0) {
      if (attempt > delays.length && !isOutage(last)) break;
      await sleep(waits[attempt - 1], init.signal);
    }
    try {
      const res = await fetchFn(url, init);
      if (res.ok) return res;
      last = new HTTPError(res.status, url);
      if (!transient.has(res.status)) break;
    } catch (e) {
      if (init.signal.aborted) throw e;
      last = e; // network error: retry
    }
  }
  throw last;
}

let registered = false;

/**
 * Registers the protocol once; tiles are returned as raw bytes. Takes the
 * maplibre module from the caller so this file stays out of the initial
 * bundle (maplibre is loaded lazily with MapView).
 */
export function registerRetryProtocol(ml: Pick<typeof maplibregl, "addProtocol">) {
  if (registered) return;
  registered = true;
  ml.addProtocol(RETRY_PROTOCOL, async (params, abortController) => {
    const url = fromRetry(params.url);
    const empty = emptyIGNTile(url);
    if (empty === "vector") return { data: new ArrayBuffer(0) };
    if (empty === "raster") return { data: Uint8Array.from(atob(transparentPNG), c => c.charCodeAt(0)).buffer };
    const res = await fetchWithRetry(url, { signal: abortController.signal, headers: params.headers as HeadersInit | undefined }, fetch, RETRY_DELAYS, isRelayedIGN(url) ? TRANSIENT : TRANSIENT_OWN, OUTAGE_DELAYS);
    const headers = { cacheControl: res.headers.get("Cache-Control"), expires: res.headers.get("Expires") };
    // A GeoJSON source asks for parsed JSON; handing it bytes would leave the source empty without an error.
    if (params.type === "json") return { data: await res.json(), ...headers };
    return { data: await res.arrayBuffer(), ...headers };
  });
}
