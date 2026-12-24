import type * as maplibregl from "maplibre-gl";
import { ESRI_PROTOCOL } from "./imagery";
import { HTTPError } from "./retry";

/** The "Map data not yet available" JPEG that Esri sends with status 200 where it has no imagery. */
const PLACEHOLDER_BYTES = 2521;
const PLACEHOLDER_SHA256 = "9eafd300d61393184a4abc1d458564cfd1cd9b6f9c4e9c74687045c0a0e5b858";
const SIZE = 256;
const MAX_LEVELS_UP = 2;
/** Parent tiles kept as JPEG bytes, about 15 KB each. */
const MAX_PARENTS = 128;

type Tile = { data: ArrayBuffer; cacheControl: string | null; expires: string | null };

/** Hashes only tiles of the placeholder's size. Without crypto.subtle (plain http) a tile is never taken for it. */
async function isPlaceholder(data: ArrayBuffer): Promise<boolean> {
  if (data.byteLength !== PLACEHOLDER_BYTES || !globalThis.crypto?.subtle) return false;
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("") === PLACEHOLDER_SHA256;
}

/** The tile, or null where Esri has no imagery. Rejects when the network or the server fails. */
async function fetchTile(url: string, init: RequestInit = {}): Promise<Tile | null> {
  const res = await fetch(url, init);
  if (res.status === 404) return null;
  if (!res.ok) throw new HTTPError(res.status, url);
  const data = await res.arrayBuffer();
  if (await isPlaceholder(data)) return null;
  return { data, cacheControl: res.headers.get("Cache-Control"), expires: res.headers.get("Expires") };
}

const parents = new Map<string, Promise<Tile | null>>();

/** Shared by up to 16 children, so it is not tied to the abort signal of any of them. */
function fetchParent(url: string): Promise<Tile | null> {
  const tile = parents.get(url) ?? fetchTile(url);
  parents.delete(url); // re-insert as the most recently used
  parents.set(url, tile);
  tile.catch(() => { if (parents.get(url) === tile) parents.delete(url); });
  if (parents.size > MAX_PARENTS) parents.delete(parents.keys().next().value!);
  return tile;
}

/** Cuts the part of a parent tile that covers the child and enlarges it to a full tile. */
async function crop(parent: ArrayBuffer, levelsUp: number, x: number, y: number): Promise<ArrayBuffer> {
  const side = SIZE >> levelsUp, mask = (1 << levelsUp) - 1;
  const image = await createImageBitmap(new Blob([parent]));
  const canvas = new OffscreenCanvas(SIZE, SIZE);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (x & mask) * side, (y & mask) * side, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return (await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 })).arrayBuffer();
}

/** Loads one `esri-imagery://…/tile/{z}/{y}/{x}` tile (Esri puts the row before the column). */
export async function loadEsriTile(params: Pick<maplibregl.RequestParameters, "url" | "headers">, { signal }: AbortController) {
  const url = params.url.replace(`${ESRI_PROTOCOL}://`, "https://");
  const tile = await fetchTile(url, { signal, headers: params.headers });
  if (tile) return tile;
  const path = url.match(/\/(\d+)\/(\d+)\/(\d+)$/);
  if (path && typeof OffscreenCanvas !== "undefined") {
    const [z, y, x] = path.slice(1).map(Number);
    for (let up = 1; up <= Math.min(MAX_LEVELS_UP, z); up++) {
      const parent = await fetchParent(url.replace(path[0], `/${z - up}/${y >> up}/${x >> up}`));
      signal.throwIfAborted();
      if (parent) return { data: await crop(parent.data, up, x, y), cacheControl: parent.cacheControl, expires: parent.expires };
    }
  }
  // MapLibre shows a lower zoom in place of a 404. An empty answer would be drawn as a transparent hole.
  throw new HTTPError(404, url);
}

export function registerEsriProtocol(ml: Pick<typeof maplibregl, "addProtocol">) {
  ml.addProtocol(ESRI_PROTOCOL, loadEsriTile);
}
