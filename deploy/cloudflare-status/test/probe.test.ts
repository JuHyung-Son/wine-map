import { afterEach, describe, expect, it, vi } from "vitest";
import { COMPONENTS, REGIONS, TARGETS, type Target } from "../src/config";
import { cacheState, componentStatus, edgeTTL, judgeLatency, parseVersion, probe, probeAll } from "../src/probe";

const target = (id: string) => TARGETS.find((t) => t.id === id)!;
const TILE = target("tiles-france-terrain-unified");
const LONG = "public, max-age=600, s-maxage=604800";

/** Answers with `response` after `ms` on the probe's clock. */
function answer(response: Response | Error, ms = 100) {
  let clock = 0;
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => {
    clock += ms;
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fetcher);
  return { now: () => clock, fetcher };
}
const png = (headers: Record<string, string> = {}, body = "png", status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "image/png", "Cache-Control": LONG, "cf-cache-status": "HIT", "CF-Ray": "abc-ICN", ...headers } });

afterEach(() => vi.unstubAllGlobals());

describe("targets", () => {
  it("cover every component, and a terrain and a satellite tile of every region, within the free plan's requests", () => {
    expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length);
    for (const c of COMPONENTS) expect(TARGETS.some((t) => t.component === c), c).toBe(true);
    for (const r of REGIONS) for (const role of ["terrain", "imagery"]) {
      expect(TARGETS.filter((t) => t.region === r && t.role === role), `${r} ${role}`).toHaveLength(1);
    }
    expect(TARGETS.length).toBeLessThan(45); // plus KV and the webhook: 50 subrequests
  });

  it("load imagery from Esri's z/y/x tiles, over the place of the region's terrain tile", () => {
    for (const r of REGIONS) {
      const url = (role: Target["role"]) => TARGETS.find((t) => t.region === r && t.role === role)!.url;
      const esri = url("imagery").match(/^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/(\d+)\/(\d+)\/(\d+)$/);
      const [z, y, x] = esri!.slice(1).map(Number);
      const [tz, tx, ty] = url("terrain").match(/\/(\d+)\/(\d+)\/(\d+)(?:\.png)?$/)!.slice(1).map(Number);
      expect([x >> (z - tz), y >> (z - tz)], r).toEqual([tx, ty]);
    }
  });

  it("load the slope and aspect overlays from the static tiles' host, as the map does", () => {
    for (const kind of ["slope", "aspect"]) {
      expect(target(`overlay-${kind}`).url).toBe(`https://tiles.winegis.com/current/tiles/${kind}/14/8413/5760.png`);
    }
  });
});

describe("judging", () => {
  it.each([[0, "operational"], [299, "operational"], [300, "degraded"], [1000, "degraded"], [1001, "outage"]] as const)(
    "a static tile in %d ms is %s", (ms, status) => expect(judgeLatency("tiles", ms)).toBe(status));

  it.each([[0, "operational"], [299, "operational"], [300, "degraded"], [1000, "degraded"], [1001, "outage"]] as const)(
    "a slope or aspect overlay in %d ms is %s", (ms, status) => expect(judgeLatency("overlays", ms)).toBe(status));

  it("reads the cache state of Cloudflare for our hosts, and of CloudFront for imagery", () => {
    const of = (h: Record<string, string>, c: Target["component"] = "imagery") => cacheState(new Headers(h), c);
    for (const own of ["BYPASS", "DYNAMIC"]) {
      expect(of({ "cf-cache-status": own, "x-cache": "Hit from cloudfront" })).toBe("HIT");
      expect(of({ "cf-cache-status": own, "x-cache": "RefreshHit from cloudfront" })).toBe("HIT");
      expect(of({ "cf-cache-status": own })).toBeUndefined();
      expect(of({ "cf-cache-status": own, "x-cache": "Hit from cloudfront" }, "tiles")).toBe("MISS");
    }
    expect(of({ "cf-cache-status": "HIT", "x-cache": "Miss from cloudfront" })).toBe("MISS");
    expect(of({ "cf-cache-status": "HIT", "x-cache": "Miss from cloudfront" }, "tiles")).toBe("HIT");
    expect(of({ "cf-cache-status": "HIT" })).toBe("HIT");
    expect(of({ "x-cache": "Hit from cloudfront" })).toBe("HIT");
    expect(of({ "x-cache": "RefreshHit from cloudfront" })).toBe("HIT");
    expect(of({ "x-cache": "Miss from cloudfront" })).toBe("MISS");
    expect(of({})).toBeUndefined();
    expect(of({}, "tiles")).toBe("MISS");
  });

  it.each([
    [LONG, 604800], ["public, max-age=600", 600], ["public, max-age=600, s-maxage=60", 60], ["no-store", 0],
    ["private, max-age=9000", 0], ["", 0], [null, 0],
  ])("a shared cache keeps %j for %d s", (header, ttl) => expect(edgeTTL(header)).toBe(ttl));

  it("sums up a component: half of the targets out is an outage, less is degraded", () => {
    expect(componentStatus(["operational", "operational"])).toBe("operational");
    expect(componentStatus(["operational", "degraded"])).toBe("degraded");
    expect(componentStatus(["operational", "operational", "outage"])).toBe("degraded");
    expect(componentStatus(["operational", "outage"])).toBe("outage");
  });

  it("needs both the commit and the data version", () => {
    expect(parseVersion('{"commit":"a","data_version":"b"}')).toEqual({ commit: "a", dataVersion: "b" });
    for (const body of ['{"commit":"a"}', "<html>", "null", '{"commit":"","data_version":"b"}']) expect(parseVersion(body)).toBeUndefined();
  });
});

describe("probe", () => {
  it("reports a fast cached tile, asking past Cloudflare's own cache", async () => {
    const { now, fetcher } = answer(png());
    expect(await probe(TILE, now)).toEqual({ colo: "ICN", result: { id: TILE.id, status: "operational", ms: 100, http: 200, bytes: 3, ttl: 604800, cache: "HIT" } });
    expect(fetcher.mock.calls[0][1]).toMatchObject({ cache: "no-store", redirect: "manual" });
  });

  it("warns about a short cache lifetime without changing the status", async () => {
    const { now } = answer(png({ "Cache-Control": "public, max-age=600" }));
    expect((await probe(TILE, now)).result).toMatchObject({ status: "operational", ttl: 600, ttlWarning: true });
    const boundary = answer(png({ "Cache-Control": "public, s-maxage=3600" }));
    expect((await probe(TILE, boundary.now)).result.ttlWarning).toBeUndefined();
    const imagery = answer(new Response("jpeg", { headers: { "Content-Type": "image/jpeg", "Cache-Control": "max-age=60" } }));
    expect((await probe(target("imagery-france"), imagery.now)).result.ttlWarning).toBeUndefined();
  });

  it.each([
    ["a slow tile", png(), 640, "degraded", "640 ms"],
    ["a very slow tile", png(), 1500, "outage", "1500 ms"],
    ["an error", png({}, "x", 404), 50, "outage", "HTTP 404"],
    ["a tile outside the archive", new Response(null, { status: 204 }), 50, "outage", "HTTP 204"],
    ["an empty tile", png({}, ""), 50, "outage", "empty body"],
    ["a fallback page", png({ "Content-Type": "text/html" }), 50, "outage", "unexpected type text/html"],
    ["a refused connection", new TypeError("refused"), 50, "outage", "connection failed"],
    ["a timeout", Object.assign(new Error("t"), { name: "TimeoutError" }), 50, "outage", "no answer in 10 s"],
  ])("judges %s", async (_, response, ms, status, reason) => {
    const { now } = answer(response, ms);
    expect((await probe(TILE, now)).result).toMatchObject({ status, reason });
  });

  it("reads the deployed version, and fails without one", async () => {
    const json = (body: string) => answer(new Response(body, { headers: { "Content-Type": "application/json" } })).now;
    expect((await probe(target("web-version"), json('{"commit":"abc","data_version":"d1"}'))).version).toEqual({ commit: "abc", dataVersion: "d1" });
    expect((await probe(target("web-version"), json("{}"))).result).toMatchObject({ status: "outage", reason: "no commit or data_version" });
  });
});

describe("probeAll", () => {
  it.each([["answers", () => new Response(null, { status: 404 })], ["fails", () => { throw new TypeError("refused"); }]])(
    "warms up the tile host once before any probe, also when that request %s", async (_, warmup) => {
      const calls: string[] = [];
      let warm = false;
      vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? "GET"} ${url}`);
        if (init?.method === "HEAD") {
          await new Promise((r) => setTimeout(r, 1));
          warm = true;
          return warmup();
        }
        if (!warm) throw new Error("probed before the warm-up finished");
        return png({ "Content-Type": TARGETS.find((t) => t.url === url)!.type });
      });
      const snapshot = await probeAll(5);
      expect(calls).toEqual(["HEAD https://tiles.winegis.com/", ...TARGETS.map((t) => `GET ${t.url}`)]);
      expect(snapshot.components.tiles).toBe("operational");
    });

  it("keeps the order and never waits for more than six answers at once", async () => {
    let running = 0, most = 0;
    const snapshot = await probeAll(5, TARGETS, async (t) => {
      most = Math.max(most, ++running);
      await new Promise((r) => setTimeout(r, 1));
      running--;
      return { result: { id: t.id, status: t.component === "web" ? "outage" : "operational" }, ...(t.id === TILE.id ? { colo: "ICN" } : {}) };
    });
    expect(most).toBe(6);
    expect(snapshot.results.map((r) => r.id)).toEqual(TARGETS.map((t) => t.id));
    expect(snapshot).toMatchObject({ at: 5, colo: "ICN", components: { web: "outage", tiles: "operational", imagery: "operational", overlays: "operational" } });
  });
});
