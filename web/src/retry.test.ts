import { describe, expect, it } from "vitest";
import { fetchWithRetry, HTTPError, viaRetry } from "./map/retry";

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
  it("retries a transient 400 then succeeds", async () => {
    const { fn, calls } = reply([400, 200]);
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
    const { fn, calls } = reply([400, 200]);
    const ctl = new AbortController();
    const p = fetchWithRetry("u", { signal: ctl.signal }, fn, [10_000]);
    setTimeout(() => ctl.abort(), 10);
    await expect(p).rejects.toBeDefined();
    expect(calls.length).toBe(1);
  });

  it("rewrites https URLs only", () => {
    expect(viaRetry("https://data.geopf.fr/wmts?x=1")).toBe("ignretry://data.geopf.fr/wmts?x=1");
    expect(viaRetry("http://127.0.0.1:8090/ign/tms/PLAN.IGN/{z}/{x}/{y}.pbf")).toBe("ignretry://127.0.0.1:8090/ign/tms/PLAN.IGN/{z}/{x}/{y}.pbf");
    expect(viaRetry("/tiles/climats/1/2/3")).toBe("/tiles/climats/1/2/3");
  });
});
