import type * as maplibregl from "maplibre-gl";

/**
 * MapLibre does not retry a failed tile, so one lost request would stay a hole.
 * Tiles and data files of our own server and tile host go through this protocol.
 */
export const RETRY_PROTOCOL = "ignretry";

/**
 * A 400 or 404 is a real answer (outside coverage, empty tile) and MapLibre already
 * treats a 404 as "no tile", so only server and network failures retry.
 */
export const TRANSIENT = new Set([408, 429, 500, 502, 503, 504]);

/** Waits before the 2nd, 3rd and 4th attempt (ms). */
export const RETRY_DELAYS = [300, 1000, 3000];

/**
 * Further waits (ms) used only while the server is unreachable (network error,
 * 502/503/504). Every deploy restarts the single server and CloudFront answers 504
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

const fromRetry = (url: string) => url.replace(`${RETRY_PROTOCOL}://`, `${typeof location === "undefined" ? "http:" : location.protocol}//`);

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
    const res = await fetchWithRetry(url, { signal: abortController.signal, headers: params.headers as HeadersInit | undefined }, fetch, RETRY_DELAYS, TRANSIENT, OUTAGE_DELAYS);
    const headers = { cacheControl: res.headers.get("Cache-Control"), expires: res.headers.get("Expires") };
    // A GeoJSON source asks for parsed JSON; handing it bytes would leave the source empty without an error.
    if (params.type === "json") return { data: await res.json(), ...headers };
    return { data: await res.arrayBuffer(), ...headers };
  });
}
