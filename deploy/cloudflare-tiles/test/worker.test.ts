import { beforeEach, describe, expect, it, vi } from "vitest";
import worker, { type Env } from "../src/index";
import { decodeTerrarium, encodeTerrarium } from "../src/terrarium";
import { archive, FakeBucket, FakeCache, gzip } from "./fixtures";

const HOST = "https://tiles.winegis.com";
const MVT = await gzip("vector tile");
const SIZE = 8;
/** Elevation 100 m on the west edge rising 10 m per pixel eastwards. */
const slope = Float32Array.from({ length: SIZE * SIZE }, (_, i) => 100 + (i % SIZE) * 10);
const PNG = await encodeTerrarium(slope, SIZE);

let bucket: FakeBucket;
let cache: FakeCache;
let run = 0;
/** The Worker keeps directories per isolate, so each test gets its own version prefix where that matters. */
let version: string;

async function call(path: string, init: RequestInit = {}) {
  const pending: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {}, props: {} };
  const request = new Request(HOST + path, init);
  const response = await worker.fetch!(request as never, { WINEMAP_TILES: bucket } as unknown as Env, ctx as never);
  await Promise.all(pending);
  return response as unknown as Response;
}

beforeEach(async () => {
  bucket = new FakeBucket();
  cache = new FakeCache();
  version = `t${++run}`;
  vi.stubGlobal("caches", { default: cache });
  const vector = await archive({ tiles: { "5/16/11": MVT }, type: "mvt", minZoom: 5, maxZoom: 14, metadata: { attribution: "from metadata" } });
  const terrain = await archive({ tiles: { "5/16/11": PNG }, type: "png", minZoom: 5, maxZoom: 13 });
  const geography = await archive({ tiles: { "7/66/44": MVT }, type: "mvt", minZoom: 7, maxZoom: 14 });
  for (const prefix of ["", `v/${version}/`]) {
    bucket.put(`${prefix}climats.pmtiles`, vector);
    bucket.put(`${prefix}new-layer.pmtiles`, vector);
    for (const name of ["terrain", "italy-terrain", "ribera-terrain", "rioja-terrain", "galicia-terrain", "priorat-terrain", "france-terrain/beaujolais"]) {
      bucket.put(`${prefix}${name}.pmtiles`, terrain);
    }
    bucket.put(`${prefix}geography/piemonte-mga.pmtiles`, geography);
  }
});

describe("tiles", () => {
  it.each([".mvt", ".pbf", ""])("serves a stored vector tile as gzip with extension %j", async (ext) => {
    const res = await call(`/tiles/climats/5/16/11${ext}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/vnd.mapbox-vector-tile");
    expect(res.headers.get("Content-Encoding")).toBe("gzip");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(res.headers.get("ETag")).toMatch(/^"[0-9a-f]{16}"$/);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MVT);
  });

  it.each([
    "/tiles/terrain/5/16/11.png", "/tiles/italy-terrain/5/16/11", "/tiles/ribera-terrain/5/16/11", "/tiles/rioja-terrain/5/16/11",
    "/tiles/galicia-terrain/5/16/11", "/tiles/priorat-terrain/5/16/11", "/tiles/france-terrain/beaujolais/5/16/11.png",
  ])("serves %s as an unencoded PNG", async (path) => {
    const res = await call(path);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Content-Encoding")).toBeNull();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
  });

  it("reads italy-geography from the geography directory and limits it to z7-14", async () => {
    expect((await call("/tiles/italy-geography/piemonte-mga/7/66/44.mvt")).status).toBe(200);
    expect((await call("/tiles/italy-geography/piemonte-mga/6/33/22.mvt")).status).toBe(400);
    expect((await call("/tiles/italy-geography/piemonte-mga/15/0/0.mvt")).status).toBe(400);
    expect((await call("/tiles/italy-geography/unknown/7/66/44.mvt")).status).toBe(404);
  });

  it("answers 204 for a tile the archive does not hold", async () => {
    const res = await call("/tiles/climats/5/0/0.mvt");
    expect(res.status).toBe(204);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
  });

  it.each(["/tiles/climats/5/32/0.mvt", "/tiles/climats/23/0/0.mvt", "/tiles/climats/a/0/0.mvt", "/tiles/climats/5/-1/0.mvt", "/tiles/climats/5/1/x.mvt"])(
    "answers 400 without caching for %s", async (path) => {
      const res = await call(path);
      expect(res.status).toBe(400);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(cache.entries.size).toBe(0);
    });

  it.each(["/", "/tiles/slope/12/0/0.png", "/tiles/aspect/12/0/0.png", "/tiles/unknown/5/32/0.mvt", "/tiles/france-terrain/5/16/11.png", "/api/version", "/v/other/tiles/climats/5/16/11.mvt"])(
    "answers 404 for %s", async (path) => {
      expect((await call(path)).status).toBe(404);
      expect(cache.entries.size).toBe(0);
    });
});

describe("terrain overzoom (Go terrainArchive.tile)", () => {
  it("upsamples the nearest stored ancestor", async () => {
    const res = await call("/tiles/terrain/6/33/22.png"); // east half of 5/16/11
    expect(res.status).toBe(200);
    const { v, size } = await decodeTerrarium(new Uint8Array(await res.arrayBuffer()));
    expect(size).toBe(SIZE);
    // Pixel c of the child lies at parent pixel 4 + (c + 0.5) / 2 - 0.5, clamped to the last one.
    const want = [137.5, 142.5, 147.5, 152.5, 157.5, 162.5, 167.5, 170];
    want.forEach((h, c) => expect(v[c]).toBeCloseTo(h, 1));
  });

  it("stops above z16, outside the archive and for vector archives", async () => {
    expect((await call(`/tiles/terrain/16/${16 * 2048}/${11 * 2048}.png`)).status).toBe(200);
    expect((await call(`/tiles/terrain/17/${16 * 4096}/${11 * 4096}.png`)).status).toBe(204);
    expect((await call("/tiles/terrain/6/0/0.png")).status).toBe(204);
    expect((await call("/tiles/terrain/4/8/5.png")).status).toBe(204);
    expect((await call("/tiles/climats/6/33/22.mvt")).status).toBe(204);
  });
});

describe("caching", () => {
  it("marks only versioned URLs immutable and reads them from their own objects", async () => {
    const res = await call(`/v/${version}/tiles/climats/5/16/11.mvt`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  it("answers from the edge cache, whatever the extension or query", async () => {
    await call("/tiles/climats/5/16/11.mvt");
    const gets = bucket.gets;
    const res = await call("/tiles/climats/5/16/11.pbf?x=1");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MVT);
    expect(res.headers.get("Content-Encoding")).toBe("gzip");
    expect(res.headers.get("X-Stored-Tile")).toBeNull();
    expect(bucket.gets).toBe(gets);
    await call("/tiles/climats/5/0/0.mvt");
    const empty = bucket.gets;
    const cached = await call("/tiles/climats/5/0/0.mvt");
    expect([cached.status, cached.headers.get("Content-Type"), cached.headers.get("X-Stored-Tile")]).toEqual([204, null, null]);
    expect(bucket.gets).toBe(empty);
  });

  it("revalidates with If-None-Match, weak tags included", async () => {
    const etag = (await call("/tiles/climats/5/16/11.mvt")).headers.get("ETag")!;
    for (const tag of [etag, `W/${etag}`, `"other", ${etag}`]) {
      const res = await call("/tiles/climats/5/16/11.mvt", { headers: { "If-None-Match": tag } });
      expect(res.status).toBe(304);
      expect(res.headers.get("ETag")).toBe(etag);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    }
    expect((await call("/tiles/climats/5/16/11.mvt", { headers: { "If-None-Match": '"other"' } })).status).toBe(200);
  });

  it("drops cached directories when an archive is replaced", async () => {
    const path = `/v/${version}/tiles/climats/5/16/11.mvt`;
    await call(path);
    cache.entries.clear();
    const other = await gzip("a longer replacement tile");
    bucket.put(`v/${version}/climats.pmtiles`, await archive({ tiles: { "5/3/3": MVT, "5/16/11": other }, type: "mvt", minZoom: 5, maxZoom: 14 }));
    expect(new Uint8Array(await (await call(path)).arrayBuffer())).toEqual(other);
  });
});

describe("methods", () => {
  it("answers HEAD like GET without a body", async () => {
    const res = await call("/tiles/climats/5/16/11.mvt", { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBeTruthy();
    expect((await res.arrayBuffer()).byteLength).toBe(0);
  });

  it("answers preflights and refuses writes", async () => {
    const res = await call("/climats.pmtiles", { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET, HEAD, OPTIONS");
    expect(res.headers.get("Access-Control-Allow-Headers")).toBe("Range");
    expect(res.headers.get("Access-Control-Expose-Headers")).toBe("Content-Length, Content-Range, ETag");
    expect((await call("/tiles/climats/5/16/11.mvt", { method: "POST" })).status).toBe(405);
  });
});

describe("tile.json", () => {
  it("describes a vector archive with URLs on this host", async () => {
    const res = await call(`/v/${version}/tiles/climats/tile.json`);
    expect(await res.json()).toEqual({
      tilejson: "3.0.0", tiles: [`${HOST}/v/${version}/tiles/climats/{z}/{x}/{y}.mvt`],
      minzoom: 5, maxzoom: 14, bounds: [4.5, 46.5, 5.5, 47.5], attribution: "INAO",
    });
  });

  it("hides its host and version behind CloudFront, apart from direct requests", async () => {
    const init = { headers: { "X-Winemap-Proxied": "1" } };
    const path = `/v/${version}/tiles/climats`;
    for (let i = 0; i < 2; i++) { // the second round comes from the edge cache
      const json = await call(`${path}/tile.json`, init);
      expect(json.headers.get("Cache-Control")).toBe("public, max-age=300");
      expect(await json.json()).toMatchObject({ tiles: ["/tiles/climats/{z}/{x}/{y}.mvt"] });
      const tile = await call(`${path}/5/16/11.mvt`, init);
      expect(tile.headers.get("Cache-Control")).toBe("public, max-age=86400");
      expect(new Uint8Array(await tile.arrayBuffer())).toEqual(MVT);
      expect((await call(`${path}/5/16/11.mvt`)).headers.get("Cache-Control")).toContain("immutable");
      expect(await (await call(`${path}/tile.json`)).json()).toMatchObject({ tiles: [`${HOST}${path}/{z}/{x}/{y}.mvt`] });
    }
  });

  it("adds tile size and encoding for terrain", async () => {
    const res = await call("/tiles/italy-terrain/tile.json");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(await res.json()).toMatchObject({ tiles: [`${HOST}/tiles/italy-terrain/{z}/{x}/{y}.png`], tileSize: 256, encoding: "terrarium" });
    expect(await (await call("/tiles/terrain/tile.json")).json()).toMatchObject({ tileSize: 512 });
  });

  it("takes the attribution of an unlisted archive from its metadata, and 404s an unknown one", async () => {
    expect(await (await call("/tiles/new-layer/tile.json")).json()).toMatchObject({ attribution: "from metadata" });
    expect((await call("/tiles/unknown/tile.json")).status).toBe(404);
  });
});

describe("archive files", () => {
  it("serves byte ranges", async () => {
    const whole = new Uint8Array(await (await call("/climats.pmtiles")).arrayBuffer());
    const size = whole.length;
    for (const [range, from, to] of [["bytes=0-126", 0, 126], [`bytes=${size - 5}-`, size - 5, size - 1], ["bytes=-7", size - 7, size - 1], ["bytes=10-999999", 10, size - 1]] as const) {
      const res = await call("/climats.pmtiles", { headers: { Range: range } });
      expect(res.status, range).toBe(206);
      expect(res.headers.get("Content-Range")).toBe(`bytes ${from}-${to}/${size}`);
      expect(res.headers.get("Content-Length")).toBe(String(to - from + 1));
      expect(new Uint8Array(await res.arrayBuffer())).toEqual(whole.slice(from, to + 1));
    }
    expect(cache.entries.size).toBe(0);
  });

  it("handles unsatisfiable, conditional, HEAD, nested and unknown requests", async () => {
    const res = await call("/climats.pmtiles", { headers: { Range: "bytes=99999-" } });
    expect(res.status).toBe(416);
    expect(res.headers.get("Content-Range")).toMatch(/^bytes \*\/\d+$/);
    const head = await call("/geography/piemonte-mga.pmtiles", { method: "HEAD", headers: { Range: "bytes=0-9" } });
    expect([head.status, head.headers.get("Content-Length")]).toEqual([206, "10"]);
    const etag = head.headers.get("ETag")!;
    expect((await call("/geography/piemonte-mga.pmtiles", { headers: { "If-None-Match": etag } })).status).toBe(304);
    expect((await call("/geography/piemonte-mga.pmtiles", { headers: { Range: "bytes=0-9", "If-Range": '"old"' } })).status).toBe(200);
    expect((await call(`/v/${version}/climats.pmtiles`)).headers.get("Cache-Control")).toContain("immutable");
    expect((await call("/unknown.pmtiles")).status).toBe(404);
  });
});
