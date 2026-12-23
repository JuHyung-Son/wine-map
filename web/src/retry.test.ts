import { describe, expect, it } from "vitest";
import { fetchWithRetry, HTTPError, retrySameOrigin, retrySameOriginSources, viaRetry } from "./map/retry";

const reply = (statuses: (number | "net")[]) => {
  const calls: string[] = [];
  const fn = (async (url: string) => {
    calls.push(url);
    const s = statuses[Math.min(calls.length - 1, statuses.length - 1)];
    if (s === "net") throw new TypeError("network");
    return new Response(s === 200 ? "ok" : "", { status: s });
  }) as unknown as typeof fetch;
  return { fn, calls };
};

const signal = () => new AbortController().signal;

describe("fetchWithRetry", () => {
  it("retries a transient 503 then succeeds", async () => {
    const { fn, calls } = reply([503, 200]);
    const res = await fetchWithRetry("u", { signal: signal() }, fn, [0, 0]);
    expect(await res.text()).toBe("ok");
    expect(calls.length).toBe(2);
  });

  it("retries network errors", async () => {
    const { fn, calls } = reply(["net", "net", 200]);
    await fetchWithRetry("u", { signal: signal() }, fn, [0, 0]);
    expect(calls.length).toBe(3);
  });

  it("gives up after the last delay with the HTTP status", async () => {
    const { fn, calls } = reply([503]);
    await expect(fetchWithRetry("u", { signal: signal() }, fn, [0, 0])).rejects.toMatchObject({ status: 503 });
    expect(calls.length).toBe(3);
  });

  it("does not retry a non-transient status", async () => {
    const { fn, calls } = reply([403, 200]);
    await expect(fetchWithRetry("u", { signal: signal() }, fn, [0, 0])).rejects.toBeInstanceOf(HTTPError);
    expect(calls.length).toBe(1);
  });

  it("stops waiting when aborted", async () => {
    const { fn, calls } = reply([503, 200]);
    const ctl = new AbortController();
    const p = fetchWithRetry("u", { signal: ctl.signal }, fn, [10_000]);
    setTimeout(() => ctl.abort(), 10);
    await expect(p).rejects.toBeDefined();
    expect(calls.length).toBe(1);
  });

  it("rewrites https URLs only", () => {
    expect(viaRetry("https://tiles.winegis.com/current?x=1")).toBe("ignretry://tiles.winegis.com/current?x=1");
    expect(viaRetry("http://127.0.0.1:8090/tiles/hydro/{z}/{x}/{y}.mvt")).toBe("ignretry://127.0.0.1:8090/tiles/hydro/{z}/{x}/{y}.mvt");
    expect(viaRetry("/tiles/climats/1/2/3")).toBe("/tiles/climats/1/2/3");
  });
});

describe("fetchWithRetry while the server is down", () => {
  const own = new Set([408, 429, 500, 502, 503, 504]);

  it("keeps waiting through a 504 outage and loads once the server is back", async () => {
    const { fn, calls } = reply([504, 504, "net", 504, 504, 504, 200]);
    const res = await fetchWithRetry("u", { signal: signal() }, fn, [0, 0], own, [0, 0, 0, 0]);
    expect(res.ok).toBe(true);
    expect(calls.length).toBe(7);
  });

  it("gives up when the outage outlasts every wait", async () => {
    const { fn, calls } = reply([503]);
    await expect(fetchWithRetry("u", { signal: signal() }, fn, [0, 0], own, [0, 0])).rejects.toMatchObject({ status: 503 });
    expect(calls.length).toBe(5);
  });

  it("does not stretch the schedule for a 500 or a 404", async () => {
    const broken = reply([500]);
    await expect(fetchWithRetry("u", { signal: signal() }, broken.fn, [0, 0], own, [0, 0, 0])).rejects.toMatchObject({ status: 500 });
    expect(broken.calls.length).toBe(3);
    const missing = reply([404]);
    await expect(fetchWithRetry("u", { signal: signal() }, missing.fn, [0, 0], own, [0, 0, 0])).rejects.toMatchObject({ status: 404 });
    expect(missing.calls.length).toBe(1);
  });

  it("stops waiting when the tile is no longer needed", async () => {
    const abort = new AbortController();
    const { fn } = reply([504]);
    const pending = fetchWithRetry("u", { signal: abort.signal }, fn, [0], own, [60000]);
    setTimeout(() => abort.abort(new Error("gone")), 5);
    await expect(pending).rejects.toThrow("gone");
  });
});

describe("same-origin tile retry", () => {
  const origin = "https://winegis.com";
  const own = new Set([408, 429, 500, 502, 503, 504]);

  it("sends relative and same-origin templates through the retry protocol", () => {
    expect(retrySameOrigin("/tiles/terrain/{z}/{x}/{y}.png", origin)).toBe("ignretry://winegis.com/tiles/terrain/{z}/{x}/{y}.png");
    expect(retrySameOrigin(`${origin}/tiles/climats/{z}/{x}/{y}.mvt`, origin)).toBe("ignretry://winegis.com/tiles/climats/{z}/{x}/{y}.mvt");
  });

  it("leaves other hosts, protocol-relative URLs and already wrapped URLs alone", () => {
    expect(retrySameOrigin("https://tile.example.org/{z}/{x}/{y}.png", origin)).toBe("https://tile.example.org/{z}/{x}/{y}.png");
    expect(retrySameOrigin("//tile.example.org/{z}/{x}/{y}.png", origin)).toBe("//tile.example.org/{z}/{x}/{y}.png");
    expect(retrySameOrigin("https://winegis.com.evil.test/{z}", origin)).toBe("https://winegis.com.evil.test/{z}");
    expect(retrySameOrigin("ignretry://winegis.com/tiles/hydro/{z}/{x}/{y}.mvt", origin)).toBe("ignretry://winegis.com/tiles/hydro/{z}/{x}/{y}.mvt");
    expect(retrySameOrigin("/tiles/x/{z}/{x}/{y}.mvt", "")).toBe("/tiles/x/{z}/{x}/{y}.mvt");
  });

  it("rewrites every tiles template of a source map and keeps the other fields", () => {
    const out = retrySameOriginSources({
      a: { type: "raster", tiles: ["/tiles/terrain/{z}/{x}/{y}.png"], tileSize: 256 },
      b: { type: "vector", tiles: ["https://tile.example.org/{z}/{x}/{y}.mvt"] },
      c: { type: "geojson", data: "/api/avas/geojson" },
    }, origin);
    expect(out.a).toEqual({ type: "raster", tiles: ["ignretry://winegis.com/tiles/terrain/{z}/{x}/{y}.png"], tileSize: 256 });
    expect(out.b.tiles).toEqual(["https://tile.example.org/{z}/{x}/{y}.mvt"]);
    expect(out.c).toEqual({ type: "geojson", data: "ignretry://winegis.com/api/avas/geojson" });
  });

  it("wraps same-origin GeoJSON file URLs and leaves inline GeoJSON alone", () => {
    const inline = { type: "FeatureCollection", features: [] };
    const out = retrySameOriginSources({
      file: { type: "geojson", data: "/data/champagne-crus.geojson" },
      absolute: { type: "geojson", data: `${origin}/api/avas/geojson` },
      other: { type: "geojson", data: "https://example.org/a.geojson" },
      inline: { type: "geojson", data: inline },
    }, origin);
    expect(out.file.data).toBe("ignretry://winegis.com/data/champagne-crus.geojson");
    expect(out.absolute.data).toBe("ignretry://winegis.com/api/avas/geojson");
    expect(out.other.data).toBe("https://example.org/a.geojson");
    expect(out.inline.data).toBe(inline);
  });

  it("retries a 502 on our own tiles but answers a 404 once", async () => {
    const flaky = reply([502, 200]);
    expect((await fetchWithRetry("u", { signal: signal() }, flaky.fn, [0, 0], own)).ok).toBe(true);
    expect(flaky.calls.length).toBe(2);
    const missing = reply([404, 200]);
    await expect(fetchWithRetry("u", { signal: signal() }, missing.fn, [0, 0], own)).rejects.toMatchObject({ status: 404 });
    expect(missing.calls.length).toBe(1);
    const bad = reply([400, 200]);
    await expect(fetchWithRetry("u", { signal: signal() }, bad.fn, [0, 0], own)).rejects.toMatchObject({ status: 400 });
    expect(bad.calls.length).toBe(1);
  });
});
