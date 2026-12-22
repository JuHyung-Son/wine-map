import { afterEach, beforeEach, expect, it, vi } from "vitest";

let gtag: ReturnType<typeof vi.fn>;
let page: EventTarget & { visibilityState: string };
let now: number;
beforeEach(() => {
  vi.resetModules();
  gtag = vi.fn();
  page = Object.assign(new EventTarget(), { visibilityState: "visible", referrer: "", querySelector: () => ({}), createElement: () => ({ dataset: {} }) });
  vi.stubEnv("DEV", false); vi.stubEnv("VITE_GA_ID", "G-TEST");
  vi.stubGlobal("window", { gtag, dataLayer: [], addEventListener: () => {} });
  vi.stubGlobal("location", { hostname: "winegis.com", href: "https://winegis.com/", search: "" });
  vi.stubGlobal("document", page);
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function fakeMap(layers = ["satellite"]) {
  const target = new EventTarget();
  return {
    layers,
    getLayersOrder() { return this.layers; },
    on: (type: string, listener: () => void) => target.addEventListener(type, listener),
    off: (type: string, listener: () => void) => target.removeEventListener(type, listener),
    fire(type: string, at: number) { now = at; target.dispatchEvent(new Event(type)); },
  };
}
async function start(map: ReturnType<typeof fakeMap>, region = "bordeaux") {
  const { initAnalytics } = await import("../analytics");
  const { trackMapPerf } = await import("./mapPerf");
  initAnalytics();
  trackMapPerf(map as unknown as Parameters<typeof trackMapPerf>[0], region);
}
const sent = () => gtag.mock.calls.filter(c => c[0] === "event").map(c => c.slice(1));

it("sends rounded first load and idle times with the initial region", async () => {
  const map = fakeMap();
  await start(map);
  map.fire("load", 1234.5);
  expect(sent()).toEqual([]);
  map.fire("idle", 2345.4);
  expect(sent()).toEqual([["map_perf", expect.objectContaining({
    send_to: "G-TEST", map_first_load_ms: 1235, map_first_idle_ms: 2345, region_id: "bordeaux", page_lang: "en", non_interaction: true,
  })]]);
});

it("sends one event per page load across later idles and a second map", async () => {
  const map = fakeMap(), second = fakeMap();
  await start(map);
  map.fire("load", 100); map.fire("idle", 200); map.fire("idle", 300);
  await start(second, "barolo");
  second.fire("load", 400); second.fire("idle", 500);
  expect(sent()).toHaveLength(1);
});

it("ignores load and idle of the empty style that precedes the plan basemap", async () => {
  const map = fakeMap([]);
  await start(map);
  map.fire("load", 100); map.fire("idle", 150);
  expect(sent()).toEqual([]);
  map.layers = ["plan"];
  map.fire("idle", 900);
  expect(sent()).toHaveLength(1);
  expect(sent()[0][1]).toMatchObject({ map_first_idle_ms: 900 });
  expect(sent()[0][1]).not.toHaveProperty("map_first_load_ms");
});

it("does not measure a page that is hidden when the map starts", async () => {
  const map = fakeMap();
  page.visibilityState = "hidden";
  await start(map);
  page.visibilityState = "visible";
  map.fire("load", 60_000); map.fire("idle", 61_000);
  expect(sent()).toEqual([]);
});

it("does not measure a page that was hidden before the map started", async () => {
  const map = fakeMap();
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ name: "visible" }, { name: "hidden" }, { name: "visible" }] as never);
  await start(map);
  map.fire("load", 60_000); map.fire("idle", 61_000);
  expect(sent()).toEqual([]);
});

it("does not measure a page hidden before the first idle", async () => {
  const map = fakeMap();
  await start(map);
  page.visibilityState = "hidden"; page.dispatchEvent(new Event("visibilitychange"));
  page.visibilityState = "visible"; page.dispatchEvent(new Event("visibilitychange"));
  map.fire("load", 60_000); map.fire("idle", 61_000);
  expect(sent()).toEqual([]);
});

it("does nothing when window.gtag is missing", async () => {
  const map = fakeMap();
  await start(map);
  delete window.gtag;
  expect(() => { map.fire("load", 100); map.fire("idle", 200); }).not.toThrow();
  expect(sent()).toEqual([]);
});
