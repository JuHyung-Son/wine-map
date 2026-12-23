import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { setLocale } from "../locale";
import { dismissHomeOverlay, HomeOverlay, showHomeOverlay } from "./HomeOverlay";

const home = { pathname: "/", search: "?lang=en" };

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("ko");
});

it("only introduces the English home, not a target or an incoming scene", () => {
  expect(showHomeOverlay("en", home, false)).toBe(true);
  expect(showHomeOverlay("en", { ...home, search: "?utm_source=instagram" }, false)).toBe(true);
  for (const lang of ["fr", "it", "es", "ja", "ko"] as const) expect(showHomeOverlay(lang, home, false)).toBe(false);
  expect(showHomeOverlay("en", home, true)).toBe(false);
  for (const pathname of ["/en/regions/rhone", "/s/abcdefghijklmnop"]) {
    expect(showHomeOverlay("en", { ...home, pathname }, false)).toBe(false);
  }
  for (const key of ["region", "kind", "id", "climat", "producer", "q", "appellation", "wine", "filming", "focus", "scene", "guide"]) {
    expect(showHomeOverlay("en", { ...home, search: "?lang=en&" + key }, false), key).toBe(false);
  }
});

it("remembers dismissal independently of the region hint", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: store.get.bind(store), setItem: store.set.bind(store) });
  expect(showHomeOverlay("en", home, false)).toBe(true);
  dismissHomeOverlay();
  expect(showHomeOverlay("en", home, false)).toBe(false);
  expect(store.has("winegis.firstVisitHint")).toBe(false);
});

it("offers label search, not another map link or a Reels bar", () => {
  setLocale("en");
  const html = renderToStaticMarkup(<HomeOverlay onDismiss={vi.fn()} onSearch={vi.fn()} />);
  expect(html).toContain("Every wine has a place.");
  expect(html).toContain("A geographic information system for wine");
  expect(html).toContain("Search a wine label");
  expect(html).toContain("5 countries, 79 region guides, official data sources, no login.");
  expect(html).toContain('aria-label="Close"');
  expect(html).not.toMatch(/Open the map|From our latest Reels/);
});
