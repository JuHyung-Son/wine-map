import type * as maplibregl from "maplibre-gl";
import { ESRI_PROTOCOL } from "./imagery";
import { HTTPError } from "./retry";

/**
 * The "Map data not yet available" JPEG that Esri sends with status 200 where it has no imagery. `?blankTile=false`
 * asks for a 404 instead, but that answer has no CORS header, so a browser cannot tell it from a lost connection.
 */
const PLACEHOLDER_BYTES = 2521;
const PLACEHOLDER_SHA256 = "9eafd300d61393184a4abc1d458564cfd1cd9b6f9c4e9c74687045c0a0e5b858";

/** Hashes only tiles of the placeholder's size. Without crypto.subtle (plain http) a tile is never taken for it. */
async function isPlaceholder(data: ArrayBuffer): Promise<boolean> {
  if (data.byteLength !== PLACEHOLDER_BYTES || !globalThis.crypto?.subtle) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("") === PLACEHOLDER_SHA256;
}

/**
 * Loads one `esri-imagery://…/tile/{z}/{y}/{x}` tile. Apart from the size check this is what MapLibre does for an
 * https tile: the same fetch, and the browser decodes the JPEG off the main thread.
 */
export async function loadEsriTile(params: Pick<maplibregl.RequestParameters, "url" | "headers">, { signal }: AbortController) {
  const url = params.url.replace(`${ESRI_PROTOCOL}://`, "https://");
  const res = await fetch(url, { signal, headers: params.headers });
  if (!res.ok) throw new HTTPError(res.status, url);
  const data = await res.arrayBuffer();
  // For a 404 MapLibre loads the parent tile and draws it enlarged, in 2D and on terrain, without an error event.
  if (await isPlaceholder(data)) throw new HTTPError(404, url);
  return { data, cacheControl: res.headers.get("Cache-Control"), expires: res.headers.get("Expires") };
}

export function registerEsriProtocol(ml: Pick<typeof maplibregl, "addProtocol">) {
  ml.addProtocol(ESRI_PROTOCOL, loadEsriTile);
}
