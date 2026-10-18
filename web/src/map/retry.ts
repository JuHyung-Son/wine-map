import type * as maplibregl from "maplibre-gl";

/**
 * IGN tiles come through our server's caching relay (/ign/..., see
 * internal/ign), which already retries upstream; this browser-side retry
 * is the fallback for a relay answer that still failed. MapLibre does not
 * retry a failed tile, so it would otherwise stay a hole.
 */
export const RETRY_PROTOCOL = "ignretry";

/** Base URL of the IGN relay on our own server. */
export const IGN_RELAY = `${typeof location === "undefined" ? "http://127.0.0.1:8090" : location.origin}/ign`;

/** Statuses worth another try. */
const TRANSIENT = new Set([400, 404, 408, 429, 500, 502, 503, 504]);

/** Waits before the 2nd, 3rd and 4th attempt (ms); IGN failures come in bursts. */
export const RETRY_DELAYS = [300, 1000, 3000];

/** Rewrites an http(s) URL to go through the retrying protocol. */
export const viaRetry = (url: string) => url.replace(/^https?:\/\//, `${RETRY_PROTOCOL}://`);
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

/** fetch with retries on transient statuses and network errors. */
export async function fetchWithRetry(
  url: string,
  init: RequestInit & { signal: AbortSignal },
  fetchFn: typeof fetch = fetch,
  delays: number[] = RETRY_DELAYS,
): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    if (attempt > 0) await sleep(delays[attempt - 1], init.signal);
    try {
      const res = await fetchFn(url, init);
      if (res.ok) return res;
      last = new HTTPError(res.status, url);
      if (!TRANSIENT.has(res.status)) break;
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
    const res = await fetchWithRetry(url, { signal: abortController.signal, headers: params.headers as HeadersInit | undefined });
    return { data: await res.arrayBuffer(), cacheControl: res.headers.get("Cache-Control"), expires: res.headers.get("Expires") };
  });
}
