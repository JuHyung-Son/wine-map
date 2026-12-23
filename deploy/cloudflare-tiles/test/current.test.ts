import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { type Env } from "../src/index";
import { forgetRevisions, parseRevisions } from "../src/revisions";
import { archive, FakeBucket, FakeCache, goldenFiles, gzip } from "./fixtures";

const HOST = "https://tiles.winegis.com";
const STATIC = "public, max-age=600, s-maxage=604800";
const MVT = await gzip("vector tile");
const NEW_MVT = await gzip("the replaced vector tile");
const GEO = await gzip("geography tile");
const SLOPE = "/current/tiles/slope/14/8418/5752.png"; // inside the golden elevation files
const FILES = goldenFiles();

let bucket: FakeBucket;
let cache: FakeCache;
let run = 0;
/** Directories and grid listings stay in module memory, so each test uses its own revisions. */
let rev: (name: string) => string;

async function call(path: string, init: RequestInit = {}) {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} };
  const response = await worker.fetch!(new Request(HOST + path, init) as never, { WINEMAP_TILES: bucket } as unknown as Env, ctx as never);
  await Promise.all(pending);
  return response as unknown as Response;
}
const bytes = async (res: Response) => new Uint8Array(await res.arrayBuffer());
const reads = (key: string) => bucket.getsOf.get(key) ?? 0;
const putRevisions = (files: Record<string, string>, dem?: string) =>
  bucket.put("current/revisions.json", new TextEncoder().encode(JSON.stringify({ schema: 1, files, ...(dem ? { dem } : {}) })));
const vector = (tile: Uint8Array) => archive({ tiles: { "5/16/11": tile }, type: "mvt", minZoom: 5, maxZoom: 14 });
const sleep = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T00:00:00Z"));
  forgetRevisions(); // a new isolate
  bucket = new FakeBucket();
  cache = new FakeCache();
  vi.stubGlobal("caches", { default: cache });
  const n = ++run;
  rev = (name) => `${name}${n}`;
  bucket.put("current/climats.pmtiles", await vector(MVT));
  bucket.put("current/geography/piemonte-mga.pmtiles", await archive({ tiles: { "7/66/44": GEO }, type: "mvt", minZoom: 7, maxZoom: 14 }));
  bucket.put("v/old/climats.pmtiles", await vector(MVT));
  for (const [name, data] of FILES) bucket.put(`current/dem/${name}`, data);
  putRevisions({ "climats.pmtiles": rev("c"), "geography/piemonte-mga.pmtiles": rev("g") }, rev("d"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("/current/", () => {
  it("serves tiles and tile.json from current/ with seven days in shared caches, slope and aspect without", async () => {
    const tile = await call("/current/tiles/climats/5/16/11.mvt");
    expect(tile.status).toBe(200);
    expect(await bytes(tile)).toEqual(MVT);
    expect(tile.headers.get("Content-Encoding")).toBe("gzip");
    const geo = await call("/current/tiles/italy-geography/piemonte-mga/7/66/44.mvt");
    expect(await bytes(geo)).toEqual(GEO);
    const json = await call("/current/tiles/climats/tile.json");
    expect(await json.json()).toMatchObject({ tiles: [`${HOST}/current/tiles/climats/{z}/{x}/{y}.mvt`], attribution: "INAO" });
    for (const kind of ["slope", "aspect"]) {
      const png = await call(`/current/tiles/${kind}/14/8418/5752.png`);
      expect([png.status, png.headers.get("Content-Type")]).toEqual([200, "image/png"]);
      expect([png.headers.get("Cache-Control"), png.headers.get("Cloudflare-CDN-Cache-Control")]).toEqual(["public, max-age=600", "no-store"]);
    }
    for (const res of [tile, geo, json]) {
      expect(res.headers.get("Cache-Control")).toBe(STATIC);
      expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBeNull();
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(res.headers.get("X-Stored-Tile")).toBeNull();
    }
    expect(reads("climats.pmtiles") + reads("v/old/climats.pmtiles")).toBe(0);
    // Edge entries: keyed by revision, stored long, delivered with the browser lifetime.
    expect([...cache.entries.keys()].sort()).toEqual([
      `${HOST}/__worker/current-revisions`,
      `${HOST}/current/tiles/aspect/14/8418/5752?rev=${rev("d")}`,
      `${HOST}/current/tiles/climats/5/16/11?rev=${rev("c")}`,
      `${HOST}/current/tiles/climats/tile.json?rev=${rev("c")}`,
      `${HOST}/current/tiles/italy-geography/piemonte-mga/7/66/44?rev=${rev("g")}`,
      `${HOST}/current/tiles/slope/14/8418/5752?rev=${rev("d")}`,
    ]);
    expect(cache.entries.get(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c")}`)!.headers.get("Cache-Control")).toBe(STATIC);
    expect(cache.entries.get(`${HOST}/current/tiles/slope/14/8418/5752?rev=${rev("d")}`)!.headers.get("Cache-Control")).toBe("public, max-age=31536000");
    const again = await call("/current/tiles/climats/5/16/11.mvt");
    expect([again.headers.get("Cache-Control"), again.headers.get("Cloudflare-CDN-Cache-Control")]).toEqual([STATIC, null]);
  });

  it("does not pass on the edge entry's age, which would use up the browsers' ten minutes", async () => {
    const path = "/current/tiles/climats/5/16/11.mvt";
    await call(path);
    const key = `${HOST}/current/tiles/climats/5/16/11?rev=${rev("c")}`;
    const aged = new Response(cache.entries.get(key)!.body, cache.entries.get(key)!);
    aged.headers.set("Age", "88626");
    cache.entries.set(key, aged);
    const hit = await call(path);
    expect(await bytes(hit)).toEqual(MVT);
    expect(hit.headers.get("Age")).toBeNull();
  });

  it("answers 204 and 404 like the other prefixes, and only the 204 may be cached", async () => {
    const empty = await call("/current/tiles/climats/5/0/0.mvt");
    expect([empty.status, empty.headers.get("Cache-Control"), empty.headers.get("Cloudflare-CDN-Cache-Control")]).toEqual([204, STATIC, null]);
    for (const path of ["/current/tiles/unknown/5/16/11.mvt", "/current/unknown.pmtiles", "/current/", "/current/v/old/climats.pmtiles"]) {
      const res = await call(path);
      expect(res.status, path).toBe(404);
      expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    }
  });

  it("serves byte ranges of current/ archives", async () => {
    const res = await call("/current/climats.pmtiles", { headers: { Range: "bytes=0-6" } });
    expect(res.status).toBe(206);
    expect(new TextDecoder().decode(await bytes(res))).toBe("PMTiles");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=600");
    expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect(res.headers.get("ETag")).toBe(`"${(await bucket.head("current/climats.pmtiles"))!.etag}"`);
  });

  it("serves revisions.json for debugging with a one minute lifetime", async () => {
    const res = await call("/current/revisions.json");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ schema: 1, files: { "climats.pmtiles": rev("c") } });
    expect([res.headers.get("Cache-Control"), res.headers.get("Cloudflare-CDN-Cache-Control")]).toEqual(["public, max-age=60", "no-store"]);
    bucket.delete("current/revisions.json");
    expect((await call("/current/revisions.json")).status).toBe(404);
  });

  it("makes a replaced archive's tiles again once its revision changes, and keeps the others", async () => {
    const climats = "/current/tiles/climats/5/16/11.mvt";
    const geo = "/current/tiles/italy-geography/piemonte-mga/7/66/44.mvt";
    await call(climats);
    await call(geo);
    const geoReads = reads("current/geography/piemonte-mga.pmtiles");

    // The upload script writes the data first, then revisions.json.
    bucket.put("current/climats.pmtiles", await vector(NEW_MVT));
    expect(await bytes(await call(climats))).toEqual(MVT); // still the cached tile of the old revision
    putRevisions({ "climats.pmtiles": rev("c2"), "geography/piemonte-mga.pmtiles": rev("g") }, rev("d"));
    sleep(30_000);
    expect(await bytes(await call(climats))).toEqual(MVT); // revisions are kept for a minute
    sleep(31_000);
    const climatsReads = reads("current/climats.pmtiles");
    expect(await bytes(await call(climats))).toEqual(NEW_MVT);
    expect(reads("current/climats.pmtiles")).toBeGreaterThan(climatsReads);
    expect(cache.entries.has(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c2")}`)).toBe(true);
    // The unchanged archive is still answered from the edge cache, without reading R2.
    expect(await bytes(await call(geo))).toEqual(GEO);
    expect(reads("current/geography/piemonte-mga.pmtiles")).toBe(geoReads);
    // tile.json of the new revision too.
    expect((await call("/current/tiles/climats/tile.json")).status).toBe(200);
    expect(cache.entries.has(`${HOST}/current/tiles/climats/tile.json?rev=${rev("c2")}`)).toBe(true);
  });

  it("reads the new directories after a replacement even when the edge cache was empty", async () => {
    // Fill the directory cache, then lose the edge cache: the next read must not apply old offsets to new bytes.
    await call("/current/tiles/climats/5/16/11.mvt");
    cache.entries.clear();
    forgetRevisions();
    bucket.put("current/climats.pmtiles", await archive({ tiles: { "5/3/3": MVT, "5/16/11": NEW_MVT }, type: "mvt", minZoom: 5, maxZoom: 14 }));
    putRevisions({ "climats.pmtiles": rev("c3") }, rev("d"));
    expect(await bytes(await call("/current/tiles/climats/5/16/11.mvt"))).toEqual(NEW_MVT);
    expect(await bytes(await call("/current/tiles/climats/5/3/3.mvt"))).toEqual(MVT);
  });

  it("renders slope and aspect again, from a new file list, after the dem revision changes", async () => {
    const before = await call(SLOPE);
    expect(before.status).toBe(200);
    const old = await bytes(before);
    const lists = bucket.lists;
    // Flat ground everywhere: a fully transparent slope tile.
    for (const [name] of FILES) bucket.put(`current/dem/${name}`, new Uint8Array(new Int16Array(1000 * 1000).fill(1234).buffer));
    sleep(61_000);
    expect(await bytes(await call(SLOPE))).toEqual(old); // same revision: still the cached tile, nothing listed
    expect(bucket.lists).toBe(lists);
    putRevisions({ "climats.pmtiles": rev("c") }, rev("d2"));
    sleep(61_000);
    const after = await call(SLOPE);
    expect(after.status).toBe(200);
    expect(await bytes(after)).not.toEqual(old);
    expect(bucket.lists).toBeGreaterThan(lists); // the grid was listed again for the new revision
    expect(cache.entries.has(`${HOST}/current/tiles/slope/14/8418/5752?rev=${rev("d2")}`)).toBe(true);
  });

  it("drops removed dem files from the listing when the dem revision changes", async () => {
    expect((await call(SLOPE)).status).toBe(200);
    for (const [name] of FILES) bucket.delete(`current/dem/${name}`);
    putRevisions({}, rev("d3"));
    sleep(61_000);
    expect((await call(SLOPE)).status).toBe(503);
  });
});

describe("revisions.json", () => {
  it("is read from R2 once a minute per isolate, and from the edge cache by other isolates", async () => {
    await call("/current/tiles/climats/5/16/11.mvt");
    await call("/current/tiles/climats/5/0/0.mvt");
    expect(reads("current/revisions.json")).toBe(1);
    sleep(59_000);
    await call("/current/tiles/climats/5/1/1.mvt");
    expect(reads("current/revisions.json")).toBe(1);
    forgetRevisions(); // another isolate in the same data centre
    await call("/current/tiles/climats/5/2/2.mvt");
    expect(reads("current/revisions.json")).toBe(1);
    sleep(2_000); // the cached copy expires with the first read
    await call("/current/tiles/climats/5/3/3.mvt");
    expect(reads("current/revisions.json")).toBe(2);
  });

  it.each([
    ["missing", null],
    ["not JSON", "{"],
    ["another schema", JSON.stringify({ schema: 2, files: {} })],
  ])("still serves tiles when it is %s, with short edge entries", async (_, body) => {
    if (body === null) bucket.delete("current/revisions.json");
    else bucket.put("current/revisions.json", new TextEncoder().encode(body));
    const res = await call("/current/tiles/climats/5/16/11.mvt");
    expect(res.status).toBe(200);
    expect(await bytes(res)).toEqual(MVT);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=600");
    expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBe("no-store");
    expect((await call(SLOPE)).status).toBe(200);
    const entry = cache.entries.get(`${HOST}/current/tiles/climats/5/16/11?rev=unknown`);
    expect(entry?.headers.get("Cache-Control")).toBe("public, max-age=60");
    // Once it appears, the revisions in it are used after a minute.
    putRevisions({ "climats.pmtiles": rev("c") }, rev("d"));
    sleep(61_000);
    await call("/current/tiles/climats/5/16/11.mvt");
    expect(cache.entries.has(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c")}`)).toBe(true);
  });

  it("parses only schema 1 and drops malformed revisions", () => {
    expect(parseRevisions(JSON.stringify({ schema: 1, files: { "a.pmtiles": "abc", "b.pmtiles": 3, "c.pmtiles": "a/b" }, dem: "x y" })))
      .toEqual({ files: { "a.pmtiles": "abc" } });
    expect(parseRevisions(JSON.stringify({ schema: 1, files: [] }))).toBeUndefined();
    expect(parseRevisions("null")).toBeUndefined();
  });
});

describe("other prefixes", () => {
  it("keeps /v/<version>/ immutable without reading revisions.json", async () => {
    for (let i = 0; i < 2; i++) {
      const res = await call("/v/old/tiles/climats/5/16/11.mvt");
      expect(await bytes(res)).toEqual(MVT);
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
      expect(res.headers.get("Cloudflare-CDN-Cache-Control")).toBeNull();
    }
    expect((await call("/v/old/tiles/climats/tile.json")).headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(reads("current/revisions.json")).toBe(0);
    expect([...cache.entries.keys()]).toEqual([`${HOST}/v/old/tiles/climats/5/16/11`, `${HOST}/v/old/tiles/climats/tile.json`]);
  });

  it("does not serve current/ objects at the bucket root", async () => {
    expect((await call("/tiles/climats/5/16/11.mvt")).status).toBe(404);
  });
});

describe("behind CloudFront", () => {
  it("keeps /current/ answers short for CloudFront, with relative tile.json URLs", async () => {
    const init = { headers: { "X-Winemap-Proxied": "1" } };
    for (let i = 0; i < 2; i++) { // the second round comes from the edge cache
      const tile = await call("/current/tiles/climats/5/16/11.mvt", init);
      expect(await bytes(tile)).toEqual(MVT);
      expect(tile.headers.get("Cache-Control")).toBe("public, max-age=600, s-maxage=60");
      const json = await call("/current/tiles/climats/tile.json", init);
      expect(json.headers.get("Cache-Control")).toBe("public, max-age=600, s-maxage=60");
      expect(await json.json()).toMatchObject({ tiles: ["/tiles/climats/{z}/{x}/{y}.mvt"] });
      expect((await call("/current/tiles/slope/14/8418/5752.png", init)).headers.get("Cache-Control")).toBe("public, max-age=600, s-maxage=60");
    }
    expect(cache.entries.has(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c")}&proxied`)).toBe(true);
    // Direct requests keep their own entries and absolute URLs.
    expect(await (await call("/current/tiles/climats/tile.json")).json()).toMatchObject({ tiles: [`${HOST}/current/tiles/climats/{z}/{x}/{y}.mvt`] });
  });

  it("does not wait for another request's read of the revisions", async () => {
    // A cancelled request's promises never settle in workerd, so sharing one would fail every later request.
    const get = bucket.get.bind(bucket);
    let stalled = 0;
    vi.spyOn(bucket, "get").mockImplementation(((key: string, options?: never) =>
      key === "current/revisions.json" && !stalled++ ? new Promise(() => {}) : get(key, options)) as never);
    void call("/current/tiles/climats/5/16/11.mvt");
    await vi.waitFor(() => expect(stalled).toBe(1));
    expect((await call("/current/tiles/climats/5/16/11.mvt")).status).toBe(200);
  });

  it("answers concurrent requests when the revisions expire, with one new read", async () => {
    const burst = () => Promise.all(Array.from({ length: 50 }, () => call("/current/tiles/climats/5/16/11.mvt")));
    expect((await burst()).map((r) => r.status)).toEqual(Array(50).fill(200)); // new isolate: nothing to share yet
    putRevisions({ "climats.pmtiles": rev("c4") }, rev("d"));
    sleep(61_000);
    const before = reads("current/revisions.json");
    expect((await burst()).map((r) => r.status)).toEqual(Array(50).fill(200));
    expect(reads("current/revisions.json") - before).toBe(1);
    // The next request uses the revision that read brought.
    await call("/current/tiles/climats/5/16/11.mvt");
    expect(cache.entries.has(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c4")}`)).toBe(true);
  });

  it("reads again after a few seconds when the refreshing request never finished", async () => {
    await call("/current/tiles/climats/5/16/11.mvt");
    putRevisions({ "climats.pmtiles": rev("c5") }, rev("d"));
    sleep(61_000);
    vi.spyOn(bucket, "get").mockImplementationOnce((() => new Promise(() => {})) as never);
    void call("/current/tiles/climats/5/16/11.mvt"); // cancelled
    expect((await call("/current/tiles/climats/5/16/11.mvt")).status).toBe(200); // old value meanwhile
    sleep(6_000);
    await call("/current/tiles/climats/5/16/11.mvt");
    expect(cache.entries.has(`${HOST}/current/tiles/climats/5/16/11?rev=${rev("c5")}`)).toBe(true);
  });
});
