import { Compression, PMTiles, ResolvedValueCache, TileType } from "pmtiles";
import { GridNotFound, openGrid, renderAnalysis } from "./analysis";
import { ATTRIBUTION, isTerrain, terrainTileSize } from "./archives";
import { ArchiveNotFound, R2Source } from "./r2source";
import { parseRange, parseRoute, parseZXY, type Route } from "./route";
import { decodeTerrarium, encodeTerrarium, upsample } from "./terrarium";

export interface Env {
  WINEMAP_TILES: R2Bucket;
}

const IMMUTABLE = "public, max-age=31536000, immutable";
/** Unversioned URLs keep the Go server's lifetimes: their archives are replaced in place. */
const TILE_TTL = "public, max-age=86400";
const TILEJSON_TTL = "public, max-age=300";
const OVERZOOM_MAX = 16;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, ETag",
};
/**
 * Sent by the CloudFront origin in deploy/terraform/cloudfront.tf. CloudFront adds the /v/<version> prefix
 * itself, so visitors see unversioned URLs on the site's own host: nothing may be immutable for them, and
 * tile.json must not name this host.
 */
const PROXIED = "X-Winemap-Proxied";
const COMMON = { ...CORS, "X-Content-Type-Options": "nosniff" };

/**
 * Internal header of edge cache entries, "gzip" or "empty". The runtime compresses an entry
 * with a real Content-Encoding a second time and may refuse a 204, so tiles are stored as
 * plain 200 bytes and get their encoding and status on delivery.
 */
const STORED = "X-Stored-Tile";

const CONTENT_TYPE: Partial<Record<TileType, string>> = {
  [TileType.Mvt]: "application/vnd.mapbox-vector-tile",
  [TileType.Png]: "image/png",
  [TileType.Jpeg]: "image/jpeg",
  [TileType.Webp]: "image/webp",
  [TileType.Avif]: "image/avif",
};

/** Headers and directories, kept while the isolate lives. */
const directories = new ResolvedValueCache(100);
/** Tiles are passed on in their stored compression. Directories and metadata still need the default decompressor. */
const asStored = async (data: ArrayBuffer) => data;

const failure = (status: number, message: string, headers: HeadersInit = {}) =>
  new Response(message, { status, headers: { ...COMMON, "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", ...headers } });

/** Weak comparison: Cloudflare turns an ETag weak when it recompresses a response. */
function etagMatches(header: string | null, etag: string | null): boolean {
  if (!header || !etag) return false;
  const bare = (tag: string) => tag.trim().replace(/^W\//, "");
  return header.trim() === "*" || header.split(",").some((tag) => bare(tag) === bare(etag));
}

async function contentETag(body: BufferSource): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", body)).subarray(0, 8);
  return `"${Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("")}"`;
}

/** The upsampled nearest stored ancestor, or undefined where the archive has none. */
async function overzoom(archive: PMTiles, minZoom: number, z: number, x: number, y: number): Promise<ArrayBuffer | undefined> {
  if (z > OVERZOOM_MAX) return undefined;
  for (let dz = 1; z - dz >= minZoom; dz++) {
    const parent = await archive.getZxy(z - dz, Math.floor(x / 2 ** dz), Math.floor(y / 2 ** dz));
    if (!parent) continue;
    const { v, size } = await decodeTerrarium(new Uint8Array(parent.data));
    return (await encodeTerrarium(upsample(v, size, dz, x, y), size)).buffer;
  }
  return undefined;
}

async function tile(archive: PMTiles, route: Extract<Route, { kind: "tile" }>): Promise<Response> {
  // Read first: like the Go server, an unknown archive is a 404 even when z/x/y is invalid too.
  const header = await archive.getHeader();
  const zxy = parseZXY(route);
  if (!zxy) return failure(400, "bad tile");
  const stored = await archive.getZxy(...zxy);
  const data = stored?.data ?? (isTerrain(route.archive) ? await overzoom(archive, header.minZoom, ...zxy) : undefined);
  const headers = new Headers({ ...COMMON, "Cache-Control": route.prefix ? IMMUTABLE : TILE_TTL });
  if (!data?.byteLength) {
    headers.set(STORED, "empty");
    return new Response("", { headers });
  }
  headers.set("Content-Type", CONTENT_TYPE[header.tileType] ?? "application/octet-stream");
  headers.set("ETag", await contentETag(data));
  if (header.tileCompression === Compression.Gzip) headers.set(STORED, "gzip");
  return new Response(data, { headers });
}

async function analysis(env: Env, route: Extract<Route, { kind: "analysis" }>): Promise<Response> {
  // Like the Go server, a missing elevation grid is a 503 even when z/x/y is invalid too.
  await openGrid(env.WINEMAP_TILES, route.key);
  const zxy = parseZXY(route);
  if (!zxy) return failure(400, "bad tile");
  const png = await renderAnalysis(env.WINEMAP_TILES, route.key, route.archive, ...zxy);
  const headers = new Headers({ ...COMMON, "Cache-Control": route.prefix ? IMMUTABLE : TILE_TTL });
  if (!png) {
    headers.set(STORED, "empty");
    return new Response("", { headers });
  }
  headers.set("Content-Type", "image/png");
  headers.set("ETag", await contentETag(png));
  return new Response(png, { headers });
}

async function tileJSON(archive: PMTiles, route: Extract<Route, { kind: "tilejson" }>, origin: string): Promise<Response> {
  const h = await archive.getHeader();
  const terrain = isTerrain(route.archive);
  const extension = h.tileType === TileType.Mvt ? "mvt" : (CONTENT_TYPE[h.tileType]?.split("/")[1] ?? "bin");
  const attribution = ATTRIBUTION[route.archive] ?? ((await archive.getMetadata()) as { attribution?: string }).attribution ?? "";
  const body = new TextEncoder().encode(JSON.stringify({
    tilejson: "3.0.0",
    // Absolute (unless PROXIED), unlike the Go server's: a relative URL would resolve against the page, not this host.
    tiles: [`${origin}${route.prefix}/tiles/${route.archive}/{z}/{x}/{y}.${extension}`],
    minzoom: h.minZoom,
    maxzoom: h.maxZoom,
    bounds: [h.minLon, h.minLat, h.maxLon, h.maxLat],
    attribution,
    ...(terrain ? { tileSize: terrainTileSize(route.archive), encoding: "terrarium" } : {}),
  }));
  return new Response(body, {
    headers: {
      ...COMMON,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": route.prefix ? IMMUTABLE : TILEJSON_TTL,
      ETag: await contentETag(body),
    },
  });
}

/** The archive itself, for clients that read PMTiles with range requests. */
async function file(request: Request, env: Env, route: Extract<Route, { kind: "file" }>): Promise<Response> {
  const head = await env.WINEMAP_TILES.head(route.key);
  if (!head) return failure(404, "not found");
  const headers = new Headers({
    ...COMMON,
    "Accept-Ranges": "bytes",
    "Cache-Control": route.prefix ? IMMUTABLE : TILE_TTL,
    "Content-Type": "application/vnd.pmtiles",
    ETag: head.httpEtag,
  });
  if (etagMatches(request.headers.get("If-None-Match"), head.httpEtag)) return new Response(null, { status: 304, headers });
  const ifRange = request.headers.get("If-Range");
  const range = ifRange && ifRange !== head.httpEtag ? undefined : parseRange(request.headers.get("Range"), head.size);
  if (range === null) return failure(416, "range not satisfiable", { "Content-Range": `bytes */${head.size}` });
  headers.set("Content-Length", String(range?.length ?? head.size));
  if (range) headers.set("Content-Range", `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`);
  const status = range ? 206 : 200;
  if (request.method === "HEAD") return new Response(null, { status, headers });
  const object = await env.WINEMAP_TILES.get(route.key, { ...(range ? { range } : {}), onlyIf: { etagMatches: head.etag } });
  // Replaced between head and get: the headers above describe the old object.
  if (!object || !("body" in object)) return failure(503, "archive changed, retry", { "Retry-After": "1" });
  return new Response(object.body, { status, headers });
}

/** Turns a cached or fresh response into the answer to this request. */
function deliver(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  const stored = headers.get(STORED);
  headers.delete(STORED);
  if (stored === "empty") {
    for (const name of ["Content-Length", "Content-Type", "ETag"]) headers.delete(name);
    return new Response(null, { status: 204, headers });
  }
  if (response.ok && etagMatches(request.headers.get("If-None-Match"), headers.get("ETag"))) {
    headers.delete("Content-Length");
    headers.delete("Content-Type");
    return new Response(null, { status: 304, headers });
  }
  if (stored === "gzip") headers.set("Content-Encoding", "gzip");
  const body = request.method === "HEAD" ? null : response.body;
  return new Response(body, { status: response.status, headers, encodeBody: stored === "gzip" ? "manual" : "automatic" });
}

async function respond(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Max-Age": "86400" } });
  if (request.method !== "GET" && request.method !== "HEAD") return failure(405, "method not allowed", { Allow: "GET, HEAD, OPTIONS" });
  const url = new URL(request.url);
  const route = parseRoute(url.pathname);
  if (!route) return failure(404, "not found");
  if (route.kind === "file") return file(request, env, route);

  // Query strings and extensions do not change a tile, so they do not split the edge cache either.
  const path = route.kind !== "tilejson"
    ? `${route.prefix}/tiles/${route.archive}/${route.z}/${route.x}/${route.y.split(".", 1)[0]}`
    : url.pathname;
  const proxied = request.headers.has(PROXIED);
  const cacheKey = new Request(url.origin + path + (proxied ? "?proxied" : ""));
  const cache = caches.default;
  let response = await cache.match(cacheKey);
  if (!response) {
    const prefix = proxied ? "" : route.prefix;
    if (route.kind === "analysis") {
      response = await analysis(env, { ...route, prefix });
    } else {
      const source = new R2Source(env.WINEMAP_TILES, route.key);
      response = route.kind === "tile"
        ? await tile(new PMTiles(source, directories, asStored), { ...route, prefix })
        : await tileJSON(new PMTiles(source, directories), { ...route, prefix }, proxied ? "" : url.origin);
    }
    if (response.ok) ctx.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return deliver(request, response);
}

export default {
  async fetch(request, env, ctx) {
    try {
      return await respond(request, env, ctx);
    } catch (error) {
      if (error instanceof ArchiveNotFound) return failure(404, "not found");
      if (error instanceof GridNotFound) return failure(503, "no elevation data");
      console.error(error);
      return failure(500, "tile read failed");
    }
  },
} satisfies ExportedHandler<Env>;
