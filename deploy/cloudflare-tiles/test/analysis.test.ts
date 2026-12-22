import { beforeEach, describe, expect, it, vi } from "vitest";
import { GridNotFound, openGrid } from "../src/analysis";
import worker, { type Env } from "../src/index";
import golden from "./analysis-golden.json";
import { decodeRGBA, FakeBucket, FakeCache, goldenFiles } from "./fixtures";

/** Answers of the Go server, written by internal/server/analysis_golden_test.go. */
const GOLDEN: { path: string; status: number; cacheControl?: string; contentType?: string; png?: string }[] = golden;
const FILES = goldenFiles();
const TILE = "/tiles/slope/14/8418/5752.png";

let bucket: FakeBucket;
let cache: FakeCache;
/** The Worker keeps the file list per isolate, so each test gets its own version prefix. */
let version = 0;

async function call(path: string, init: RequestInit = {}) {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} };
  const response = await worker.fetch!(new Request(`https://tiles.winegis.com${path}`, init) as never, { WINEMAP_TILES: bucket } as unknown as Env, ctx as never);
  await Promise.all(pending);
  return response as unknown as Response;
}
const pixelsOf = async (res: Response) => decodeRGBA(new Uint8Array(await res.arrayBuffer()));

beforeEach(() => {
  bucket = new FakeBucket();
  cache = new FakeCache();
  version++;
  vi.stubGlobal("caches", { default: cache });
  for (const [name, data] of FILES) {
    bucket.put(`dem/${name}`, data);
    bucket.put(`v/a${version}/dem/${name}`, data);
  }
});

describe("parity with the Go server", () => {
  it.each(GOLDEN)("$status $path", async (want) => {
    const res = await call(want.path);
    expect(res.status).toBe(want.status);
    if (want.status === 400) return; // the Worker's errors carry no-store on every route
    expect(res.headers.get("Cache-Control")).toBe(want.cacheControl);
    expect(res.headers.get("Content-Type")).toBe(want.contentType ?? null);
    if (!want.png) return;
    const got = await pixelsOf(res);
    const go = await decodeRGBA(Uint8Array.from(atob(want.png), (c) => c.charCodeAt(0)));
    expect([got.size, go.size]).toEqual([256, 256]);
    let differing = 0, maxDiff = 0;
    for (let p = 0; p < go.pixels.length; p += 4) {
      const diff = Math.max(...[0, 1, 2, 3].map((c) => Math.abs(go.pixels[p + c] - got.pixels[p + c])));
      if (diff) differing++;
      maxDiff = Math.max(maxDiff, diff);
    }
    expect({ differing, maxDiff }).toEqual({ differing: 0, maxDiff: 0 });
  });

  it("compares every slope class, every aspect sector and empty pixels", async () => {
    const seen = { slope: new Set<string>(), aspect: new Set<string>() };
    for (const { path, png } of GOLDEN) {
      if (!png) continue;
      const { pixels } = await decodeRGBA(Uint8Array.from(atob(png), (c) => c.charCodeAt(0)));
      for (let p = 0; p < pixels.length; p += 4) seen[path.includes("slope") ? "slope" : "aspect"].add(pixels.subarray(p, p + 4).join());
    }
    expect([seen.slope.size, seen.aspect.size]).toEqual([6, 9]);
  });
});

describe("the Worker around it", () => {
  it("answers 503 without an elevation grid, like the Go server, and recovers once it is uploaded", async () => {
    for (const path of [`/v/none${version}${TILE}`, `/v/none${version}/tiles/aspect/9/0/0.png`]) {
      const res = await call(path);
      expect([res.status, res.headers.get("Cache-Control"), await res.text()]).toEqual([503, "no-store", "no elevation data"]);
    }
    expect(cache.entries.size).toBe(0);
    for (const [name, data] of FILES) bucket.put(`v/none${version}/dem/${name}`, data);
    expect((await call(`/v/none${version}${TILE}`)).status).toBe(200);
  });

  it("caches tiles and empty answers, and is immutable only under a version", async () => {
    const path = `/v/a${version}${TILE}`;
    const res = await call(path);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const etag = res.headers.get("ETag")!;
    await call(`/v/a${version}/tiles/slope/14/2621/6333.png`);
    const { gets, lists } = bucket;
    expect((await call(`${path}?x=1`, { headers: { "If-None-Match": etag } })).status).toBe(304);
    expect((await call(`/v/a${version}/tiles/slope/14/2621/6333.png`)).status).toBe(204);
    expect((await (await call(path, { method: "HEAD" })).arrayBuffer()).byteLength).toBe(0);
    expect((await call(path, { headers: { "X-Winemap-Proxied": "1" } })).headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect([bucket.gets - gets, bucket.lists - lists]).toEqual([3, 0]); // only the proxied variant rendered again
  });

  it("reads only the rows a tile needs", async () => {
    await call(`/v/a${version}/tiles/slope/16/33674/23008.png`);
    expect(bucket.largest).toBeLessThan(200_000);
  });

  it("fails without caching when a listed file is gone", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const prefix = `v/a${version}/dem/`;
    await openGrid(bucket as unknown as R2Bucket, prefix);
    bucket.delete(`${prefix}169_1336.bin`);
    expect((await call(`/v/a${version}${TILE}`)).status).toBe(500);
    expect(cache.entries.size).toBe(0);
    log.mockRestore();
  });

  it("ignores files of another size or name", async () => {
    bucket.put("x/dem/169_1336.bin", new Uint8Array(10));
    bucket.put("x/dem/readme.txt", new Uint8Array(10));
    await expect(openGrid(bucket as unknown as R2Bucket, "x/dem/")).rejects.toThrow(GridNotFound);
  });
});
