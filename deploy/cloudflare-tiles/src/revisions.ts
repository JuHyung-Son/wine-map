/**
 * Revisions of the objects under current/ (deploy/r2_current.py writes current/revisions.json):
 *
 *   {"schema": 1, "files": {"climats.pmtiles": "<rev>", "france-terrain/beaujolais.pmtiles": "<rev>"}, "dem": "<rev>"}
 *
 * Keys are object keys below current/; every dem/*.bin shares `dem`. A revision goes into the edge cache key of the
 * tiles made from that object, so replacing one archive and then revisions.json retires only that archive's tiles.
 * The file is read at most once a minute per isolate and data centre; a missing or invalid one serves every object
 * under UNKNOWN, with a short edge lifetime (index.ts).
 */
export interface Revisions {
  files: Record<string, string>;
  dem?: string;
}

export const REVISIONS_KEY = "current/revisions.json";
export const REVISIONS_TTL_MS = 60_000;
/** Revision of an object revisions.json does not list. */
export const UNKNOWN = "unknown";
const RETRY_MS = 5_000;

const REVISION = /^[A-Za-z0-9._-]{1,64}$/;
/** caches.default entry of the parsed file: a path no route answers, so a visitor cannot fill or read it. */
const CACHE_PATH = "/__worker/current-revisions";
/** When the entry was read from R2, so that the cache copy expires with the first isolate's. */
const LOADED_AT = "X-Loaded-At";

let memory: { value: Revisions; expires: number } | undefined;

export function parseRevisions(text: string): Revisions | undefined {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!json || typeof json !== "object") return undefined;
  const { schema, files, dem } = json as { schema?: unknown; files?: unknown; dem?: unknown };
  if (schema !== 1 || !files || typeof files !== "object" || Array.isArray(files)) return undefined;
  const out: Revisions = { files: {} };
  for (const [key, rev] of Object.entries(files)) {
    if (typeof rev === "string" && REVISION.test(rev)) out.files[key] = rev;
  }
  if (typeof dem === "string" && REVISION.test(dem)) out.dem = dem;
  return out;
}

/** Revision of `key` (an R2 key below current/) or of the elevation grid. */
export function revisionOf(revisions: Revisions, key: string): string {
  const object = key.replace(/^current\//, "");
  return (object === "dem/" ? revisions.dem : revisions.files[object]) ?? UNKNOWN;
}

async function read(bucket: R2Bucket, origin: string): Promise<Revisions> {
  const cacheKey = new Request(origin + CACHE_PATH);
  const cached = await caches.default.match(cacheKey);
  const loadedAt = Number(cached?.headers.get(LOADED_AT));
  if (cached && loadedAt + REVISIONS_TTL_MS > Date.now() && loadedAt <= Date.now()) {
    const value = parseRevisions(await cached.text()) ?? { files: {} };
    memory = { value, expires: loadedAt + REVISIONS_TTL_MS };
    return value;
  }
  let object: R2ObjectBody | R2Object | null;
  try {
    object = await bucket.get(REVISIONS_KEY);
  } catch (error) {
    // R2 hiccup: keep the last revisions (or none) for a few seconds rather than fail every tile.
    console.error(error);
    const value = memory?.value ?? { files: {} };
    memory = { value, expires: Date.now() + RETRY_MS };
    return value;
  }
  const text = object && "body" in object ? new TextDecoder().decode(await object.arrayBuffer()) : "";
  const parsed = text ? parseRevisions(text) : undefined;
  if (text && !parsed) console.error(`${REVISIONS_KEY} is invalid; serving current/ without revisions`);
  const value = parsed ?? { files: {} };
  const now = Date.now();
  memory = { value, expires: now + REVISIONS_TTL_MS };
  // A failed put only costs other isolates one R2 read.
  await caches.default.put(cacheKey, new Response(JSON.stringify({ schema: 1, ...value }), {
    headers: { "Cache-Control": `max-age=${REVISIONS_TTL_MS / 1000}`, "Content-Type": "application/json", [LOADED_AT]: String(now) },
  })).catch(() => {});
  return value;
}

/**
 * The revisions, at most REVISIONS_TTL_MS + RETRY_MS old. Requests share only the parsed value, never a promise:
 * a promise cannot settle once the request that created it has ended (a cancelled tile is enough), and every later
 * request of the isolate that awaits it then answers 500.
 * The request that finds the value expired reads it again; the others keep the old value for up to RETRY_MS meanwhile.
 */
export async function loadRevisions(bucket: R2Bucket, origin: string): Promise<Revisions> {
  const now = Date.now();
  if (memory && memory.expires > now) return memory.value;
  if (memory) memory = { value: memory.value, expires: now + RETRY_MS };
  return read(bucket, origin);
}

/** For tests: isolates start empty. */
export function forgetRevisions() {
  memory = undefined;
}
