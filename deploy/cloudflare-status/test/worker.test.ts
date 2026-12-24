import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REGIONS, TARGETS } from "../src/config";
import worker, { type Env } from "../src/index";
import { renderPage } from "../src/page";
import { advance, STATE_KEY, type State } from "../src/state";
import { LANGS, pickLang, TEXT, type Lang } from "../src/text";
import { FakeKV, MIN5, snapshot, T0 } from "./fixtures";

const HOOK = "https://hooks.example/secret-path";
let kv: FakeKV;
let posts: { text: string; transitions: unknown[] }[];
/** Hosts and paths that answer 500. */
let broken: RegExp | null;

const env = (hook?: string) => ({ STATUS_KV: kv, ...(hook ? { ALERT_WEBHOOK_URL: hook } : {}) }) as unknown as Env;
const cron = (at: number, hook: string | undefined = HOOK) => worker.scheduled!({ scheduledTime: at, cron: "*/5 * * * *", noRetry() {} } as never, env(hook));
const request = (url: string, init: RequestInit = {}) => worker.fetch!(new Request(url, init) as never, env()) as unknown as Promise<Response>;
const get = (path: string, init: RequestInit = {}) => request(`https://status.winegis.com${path}`, init);

beforeEach(() => {
  kv = new FakeKV();
  posts = [];
  broken = null;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url === HOOK) {
      posts.push(JSON.parse(init!.body as string));
      return new Response("ok");
    }
    if (init?.method === "HEAD") return new Response(null); // the warm-up
    if (broken?.test(url)) return new Response("no", { status: 500 });
    const target = TARGETS.find((t) => t.url === url)!;
    const body = target.id === "web-version" ? '{"commit":"8ac90d01bb","data_version":"20261223-nz"}' : "data";
    return new Response(body, { headers: { "Content-Type": target.type, "Cache-Control": "public, max-age=600, s-maxage=604800", "cf-cache-status": "HIT" } });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("cron", () => {
  it("stores each run with one write and sends an alert only when a status changes", async () => {
    await cron(T0);
    broken = /^https:\/\/winegis\.com\/(api|$)/;
    await cron(T0 + MIN5);
    await cron(T0 + 2 * MIN5);
    broken = null;
    await cron(T0 + 3 * MIN5);
    await cron(T0 + 4 * MIN5);
    expect(kv.puts).toBe(5);
    expect(posts.map((p) => p.text)).toEqual([
      "WineGIS Web App & Core API: operational → outage (winegis.com: HTTP 500, /api/version: HTTP 500)",
      "WineGIS Web App & Core API: outage → operational",
    ]);
    expect(posts[0]).toMatchObject({ checked_at: "2026-12-23T03:05:00.000Z", transitions: [{ component: "web", from: "operational", to: "outage" }] });
  });

  it("works without a webhook, and survives one that fails without logging its address", async () => {
    broken = /winegis/;
    await cron(T0, "");
    expect(posts).toEqual([]);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => url === HOOK ? Promise.reject(new TypeError(`cannot reach ${HOOK}`)) : answer(url, init));
    broken = null;
    await cron(T0 + MIN5);
    expect(kv.puts).toBe(2);
    expect(log.mock.calls).toEqual([["alert webhook failed: TypeError"]]);
  });

  it("does not replace a history it cannot read", async () => {
    kv.values.set(STATE_KEY, '{"schema":2}');
    await expect(cron(T0)).rejects.toThrow("unknown state schema");
    expect(kv.puts).toBe(0);
  });
});

describe("HTTP", () => {
  it("serves the state as JSON", async () => {
    expect(await (await get("/api/status.json")).json()).toEqual({ status: "unknown", checked_at: null });
    await cron(T0);
    const res = await get("/api/status.json");
    expect(res.headers.get("Content-Type")).toContain("application/json");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const body = await res.json() as State & { summary: object };
    expect(body).toMatchObject({
      status: "operational", checked_at: "2026-12-23T03:00:00.000Z", version: { commit: "8ac90d01bb", dataVersion: "20261223-nz" },
      summary: { hitRatio: 1, uptime30: 1 }, incidents: [],
    });
    expect(body.latest.results).toHaveLength(TARGETS.length);
  });

  it("serves the page in the reader's language", async () => {
    await cron(T0);
    const res = await get("/", { headers: { "Accept-Language": "ja-JP,ja;q=0.9" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    const html = await res.text();
    expect(html).toContain('<html lang="ja">');
    const policy = res.headers.get("Content-Security-Policy")!;
    expect(policy).toContain("connect-src 'self' https://winegis.com https://tiles.winegis.com https://server.arcgisonline.com;");
    const nonce = policy.match(/script-src 'nonce-([^']+)'/)![1];
    expect(html).toContain(`<script nonce="${nonce}">`);
    expect((await get("/")).headers.get("Content-Security-Policy")).not.toContain(nonce);
    expect(pickLang("ko", "ja")).toBe("ko");
    expect(pickLang("xx", "fr-FR, en;q=0.5")).toBe("fr");
    expect(pickLang(null, "de-DE, en;q=0.5, it-CH;q=0.8")).toBe("it");
    expect(pickLang(null, "es;q=0, de")).toBe("en");
    expect(pickLang("constructor", "toString")).toBe("en");
    expect(pickLang(null, null)).toBe("en");
  });

  it("serves all six languages by ?lang=, listed in the site's order and linked with hreflang", async () => {
    await cron(T0);
    const order = ["fr", "it", "es", "en", "ja", "ko"];
    expect(Object.values(LANGS)).toEqual(["Français", "Italiano", "Español", "English", "日本語", "한국어"]);
    for (const lang of order) {
      const res = await get(`/?lang=${lang}`, { headers: { "Accept-Language": "ko" } });
      expect(res.headers.get("Content-Language")).toBe(lang);
      const html = await res.text();
      expect(html).toContain(`<html lang="${lang}">`);
      expect(html).toContain(`<title>${TEXT[lang as Lang].title}</title>`);
      const nav = html.match(/<nav aria-label="[^"]+">(.*?)<\/nav>/)![1];
      expect([...nav.matchAll(/href="\/\?lang=(\w+)"/g)].map((m) => m[1])).toEqual(order);
      expect(nav.match(/hreflang="(\w+)" aria-current="page"/)![1]).toBe(lang);
      expect([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]])).toEqual([
        ...order.map((code) => [code, `https://status.winegis.com/?lang=${code}`]), ["x-default", "https://status.winegis.com/"],
      ]);
      if (lang !== "ko") expect(html.replaceAll("한국어", "")).not.toMatch(/[가-힣]/);
    }
  });

  it("answers 404, 405 and 503", async () => {
    expect((await get("/admin")).status).toBe(404);
    expect((await get("/", { method: "POST" })).status).toBe(405);
    vi.spyOn(console, "error").mockImplementation(() => {});
    kv.values.set(STATE_KEY, '{"schema":2}');
    expect((await get("/")).status).toBe(503);
  });

  it("redirects HTTP to the same HTTPS path and query", async () => {
    for (const path of ["/", "/api/status.json?a=1&b=%20x", "/admin?lang=ko"]) {
      const res = await request(`http://status.winegis.com${path}`);
      expect(res.status).toBe(301);
      expect(res.headers.get("Location")).toBe(`https://status.winegis.com${path}`);
    }
  });

  it("sends HSTS on every HTTPS response", async () => {
    const hsts = "max-age=31536000; includeSubDomains";
    for (const path of ["/", "/api/status.json", "/admin"]) {
      expect((await get(path)).headers.get("Strict-Transport-Security"), path).toBe(hsts);
    }
    expect((await get("/", { method: "POST" })).headers.get("Strict-Transport-Security")).toBe(hsts);
  });

  it("serves local HTTP without a redirect", async () => {
    for (const host of ["localhost:8788", "127.0.0.1:8788"]) {
      expect((await request(`http://${host}/`)).status, host).toBe(200);
      expect(await (await request(`http://${host}/api/status.json`)).json()).toEqual({ status: "unknown", checked_at: null });
    }
  });
});

describe("page", () => {
  const page = (state: State | null, lang: Lang = "en", now = T0 + 60_000) => renderPage(state, lang, now, "test-nonce");

  it("shows the summary, components, regions, cache badges, lifetimes and incidents", () => {
    const { state } = advance(null, snapshot(T0, { tiles: "degraded" }, {
      "tiles-rioja-terrain": { status: "degraded", ms: 640, reason: "640 ms", cache: "MISS", ttl: 600, ttlWarning: true },
    }));
    const html = page(state);
    for (const part of [
      "Some systems are slow", "2026-12-23 12:00 KST", "2026-12-23 03:00 UTC", "8ac90d0<", "20261223-nz", "Global Tile p95", "Edge Cache Hit Ratio",
      "93.8%", "Imagery p95", "30-Day Uptime", "640 ms", ">MISS<", ">HIT<", ">7d", ">10m", "⚠", "Rioja terrain: 640 ms", "Ongoing",
    ]) expect(html, part).toContain(part);
    expect(html.match(/<rect /g)).toHaveLength(4 * 90);
    expect(html.match(/<path /g)).toHaveLength(4);
    expect(html.match(/<tr><th scope="row">/g)).toHaveLength(REGIONS.length);
    expect(REGIONS).toHaveLength(12);
    expect(html).not.toMatch(/undefined|NaN/);
  });

  it("does not claim a status when checks stopped or never ran", () => {
    const { state } = advance(null, snapshot(T0));
    expect(page(state)).toContain("All systems operational");
    const stale = page(state, "en", T0 + 20 * 60_000);
    expect(stale).toContain("current status is unknown");
    expect(stale).not.toContain("All systems operational");
    expect(page(null)).toContain("No checks recorded yet");
  });

  it("escapes what the probed hosts say", () => {
    const run = snapshot(T0, { web: "outage" }, { "web-home": { status: "outage", reason: "unexpected type <script>" } });
    run.version = { commit: "<b>x", dataVersion: '"><script>' };
    const html = page(advance(null, run).state);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).toContain('<script nonce="test-nonce">');
    expect(html).not.toContain("<b>");
  });

  it("has every text in every language", () => {
    const paths = (o: object, at = ""): string[] => Object.entries(o).flatMap(([k, v]) => typeof v === "object" ? paths(v, `${at}${k}.`) : v ? [at + k] : []);
    for (const lang of Object.keys(LANGS) as Lang[]) expect(paths(TEXT[lang])).toEqual(paths(TEXT.en));
  });
});
