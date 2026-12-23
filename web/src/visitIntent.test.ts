import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { analyticsParams } from "./analytics";
import { RegionInfoPanel } from "./components/RegionInfoPanel";
import { setLocale } from "./locale";
import { Contact } from "./pages/Contact";
import { contactPrefill } from "./pages/contactPrefill";
import { REGIONS, REGION_LIST } from "./regions";
import { regionCountry, visitContactHref, visitIntentParams } from "./visitIntent";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
  setLocale("ko");
});

describe("visit intent analytics", () => {
  it("sends the region, English name, country and map page, and drops personal data", () => {
    const countries = new Set<string>();
    for (const region of REGION_LIST) {
      const params = visitIntentParams(region);
      expect(analyticsParams(params), region.id).toEqual(params);
      expect(params.region, region.id).toBe(region.id);
      expect(params.region_name, region.id).toBeTruthy();
      expect(params.region_name, region.id).not.toMatch(/[가-힣@/\\]/);
      expect(params.page).toBe("map");
      expect(regionCountry(region.id)).toBe(params.country);
      countries.add(params.country);
    }
    expect(countries).toEqual(new Set(["france", "italy", "spain", "portugal", "germany", "austria", "united_states", "chile", "argentina", "south_africa", "australia", "new_zealand"]));
    expect(visitIntentParams(REGIONS.rhone).region_name).toBe("Rhône");
    expect(visitIntentParams(REGIONS.willamette).region_name).toBe("Oregon · Willamette Valley");
    expect(analyticsParams({
      ...visitIntentParams(REGIONS.bordeaux),
      region_name: "a@b.com",
      message: "email me at a@b.com",
      reply: "a@b.com",
      country: "https://booking.example",
      page: "/contact?reply=a@b.com",
      url: "https://booking.example/bordeaux",
    })).toEqual({ region: "bordeaux" });
  });

  it("builds a same-origin contact link tagged with the region", () => {
    expect(visitContactHref("en", "barolo")).toBe("/contact?kind=visit&region=barolo");
    expect(visitContactHref("ko", "chianti-classico")).toBe("/ko/contact?kind=visit&region=chianti-classico");
    expect(visitContactHref("ja", "napa")).toBe("/ja/contact?kind=visit&region=napa");
    for (const href of [visitContactHref("en", "bordeaux"), visitContactHref("ja", "rioja")]) {
      expect(href).not.toMatch(/@|mailto:|utm_|booking|affiliate|viator|getyourguide/i);
      expect(href.startsWith("/")).toBe(true);
    }
  });

  it("fires visit_intent_click with language and without contact fields", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_GA_ID", "G-TEST");
    const win = { dataLayer: [] as unknown[], addEventListener: () => {} };
    vi.stubGlobal("window", win);
    vi.stubGlobal("location", { hostname: "winegis.com", href: "https://winegis.com/?lang=en", search: "?lang=en" });
    vi.stubGlobal("navigator", { language: "en" });
    vi.stubGlobal("document", { referrer: "", querySelector: () => null, head: { appendChild: () => {} }, createElement: () => ({ dataset: {} }) });
    const { initAnalytics, track } = await import("./analytics");
    initAnalytics();
    track("visit_intent_click", { ...visitIntentParams(REGIONS.barolo), reply: "a@b.com", message: "private" });
    const events = win.dataLayer.map((x) => Array.from(x as ArrayLike<unknown>)).filter((c) => c[0] === "event");
    expect(events).toHaveLength(1);
    expect(events[0][1]).toBe("visit_intent_click");
    const payload = events[0][2] as Record<string, string>;
    expect(payload).toMatchObject({
      region: "barolo",
      region_name: "Barolo",
      country: "italy",
      page: "map",
      ui_language: "en",
      measurement_version: "3",
    });
    expect(JSON.stringify(payload)).not.toMatch(/@|private|mailto|booking/);
    expect(payload).not.toHaveProperty("reply");
    expect(payload).not.toHaveProperty("message");
  });
});

describe("contact prefill", () => {
  it("accepts a visit tag for a known region and drops anything else", () => {
    expect(contactPrefill("?kind=visit&region=barolo")).toEqual({ kind: "visit", region: "barolo" });
    expect(contactPrefill("kind=visit&region=bordeaux")).toEqual({ kind: "visit", region: "bordeaux" });
    expect(contactPrefill("?kind=visit&region=a@b.com")).toEqual({ kind: "visit", region: "" });
    expect(contactPrefill("?kind=visit&region=not-a-region")).toEqual({ kind: "visit", region: "" });
    expect(contactPrefill("?kind=spam&region=barolo")).toEqual({ kind: "data", region: "barolo" });
    expect(contactPrefill("")).toEqual({ kind: "data", region: "" });
  });
});

const shell = { collapsed: false, onClose: () => {}, onToggle: () => {} };

describe("region panel visit control", () => {
  it("shows a secondary control and no booking link in Korean, English and Japanese", () => {
    for (const [locale, label] of [["ko", "이 산지 방문하기"], ["en", "Visit this region"], ["ja", "この産地を訪ねる"]] as const) {
      setLocale(locale);
      const html = renderToStaticMarkup(createElement(RegionInfoPanel, { config: REGIONS.barolo, ...shell }));
      expect(html, locale).toContain(label);
      expect(html, locale).toContain('data-visit-intent="closed"');
      expect(html, locale).toContain('class="btn"');
      expect(html, locale).not.toContain("btn primary");
      expect(html, locale).not.toMatch(/mailto:|booking\.|affiliate|viator|getyourguide|airbnb/i);
    }
  });

  it("does not offer a region visit from a municipality boundary", () => {
    const html = renderToStaticMarkup(createElement(RegionInfoPanel, { config: REGIONS.barolo, municipality: "Barolo", ...shell }));
    expect(html).not.toContain("이 산지 방문하기");
    expect(html).not.toContain("data-visit-intent");
  });
});

describe("contact form visit tag", () => {
  it("opens the visit kind with the region name and does not address anyone", () => {
    vi.stubGlobal("location", { search: "?kind=visit&region=barolo", href: "http://127.0.0.1/contact?kind=visit&region=barolo" });
    for (const [locale, kind, region, note] of [
      ["ko", "산지 방문 안내", "바롤로", "여행 안내는 아직 없습니다"],
      ["en", "Region visit guide", "Barolo", "Travel guides are not available yet"],
      ["ja", "産地の訪問案内", "Barolo", "旅行ガイドはまだありません"],
    ] as const) {
      setLocale(locale);
      const html = renderToStaticMarkup(createElement(Contact));
      expect(html, locale).toContain(kind);
      const visitInput = html.match(/<input\b[^>]*value="visit"[^>]*>/)?.[0] ?? "";
      expect(visitInput, locale).toContain("checked");
      expect(html, locale).toContain(region);
      expect(html, locale).toContain(note);
      expect(html, locale).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
      expect(html, locale).not.toContain("mailto:");
    }
  });
});
