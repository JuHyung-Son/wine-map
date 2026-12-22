import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Metric } from "web-vitals";

const callbacks: Record<string, (metric: Metric) => void> = {};
vi.mock("web-vitals", () => Object.fromEntries(
  ["LCP", "TTFB", "INP", "CLS", "FCP"].map(name => [`on${name}`, (callback: (metric: Metric) => void) => { callbacks[name] = callback; }]),
));

let gtag: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetModules();
  gtag = vi.fn();
  vi.stubEnv("DEV", false); vi.stubEnv("VITE_GA_ID", "G-TEST");
  vi.stubGlobal("window", { gtag, dataLayer: [], addEventListener: () => {} });
  vi.stubGlobal("location", { hostname: "winegis.com", href: "https://winegis.com/", search: "" });
  vi.stubGlobal("document", { referrer: "", querySelector: () => ({}), createElement: () => ({ dataset: {} }) });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function start() {
  const { initAnalytics } = await import("./analytics");
  const { trackWebVitals } = await import("./webVitals");
  initAnalytics();
  trackWebVitals("map");
}
const emit = (name: Metric["name"], value: number, rating: Metric["rating"] = "good") => callbacks[name]({ name, value, rating } as Metric);
const sent = () => gtag.mock.calls.filter(c => c[0] === "event");

it("sends rounded milliseconds, and CLS as score × 1000", async () => {
  await start();
  emit("LCP", 2600.6, "needs-improvement");
  emit("TTFB", 120.4);
  emit("INP", 512, "poor");
  emit("CLS", 0.12345, "needs-improvement");
  emit("FCP", 0);
  expect(sent().map(c => [c[1], c[2].metric_name, c[2].metric_value_ms, c[2].metric_rating])).toEqual([
    ["web_vitals", "LCP", 2601, "needs-improvement"],
    ["web_vitals", "TTFB", 120, "good"],
    ["web_vitals", "INP", 512, "poor"],
    ["web_vitals", "CLS", 123, "needs-improvement"],
    ["web_vitals", "FCP", 0, "good"],
  ]);
  expect(sent()[0][2]).toMatchObject({ send_to: "G-TEST", page_type: "map", non_interaction: true });
});

it("sends each metric once when web-vitals reports it again", async () => {
  await start();
  emit("CLS", 0.01);
  emit("INP", 80);
  emit("CLS", 0.3, "poor");
  emit("INP", 700, "poor");
  expect(sent().map(c => [c[2].metric_name, c[2].metric_value_ms])).toEqual([["CLS", 10], ["INP", 80]]);
});

it("ignores metrics of a page restored from the back/forward cache", async () => {
  await start();
  callbacks.LCP({ name: "LCP", value: 40, rating: "good", navigationType: "back-forward-cache" } as Metric);
  expect(sent()).toEqual([]);
  callbacks.LCP({ name: "LCP", value: 900, rating: "good", navigationType: "navigate" } as Metric);
  expect(sent()).toHaveLength(1);
});

it("does nothing when window.gtag is missing", async () => {
  await start();
  delete window.gtag;
  expect(() => emit("LCP", 1000)).not.toThrow();
  expect(sent()).toEqual([]);
});
