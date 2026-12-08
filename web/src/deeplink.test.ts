import { describe, expect, it } from "vitest";
import { BUNDLED_FOCUS_UNITS, deepLinkURL, loadedFocusUnits, placeSlug, readDeepLink, resolveFocus } from "./deeplink";
import { analyticsLocation } from "./analytics";

describe("deep link parsing", () => {
  it("reads the region and language from a region guide path", () => {
    expect(readDeepLink("/en/regions/barolo", "?focus=serralunga-dalba")).toEqual({ lang: "en", region: "barolo", focus: "serralunga-dalba" });
    expect(readDeepLink("/ja/regions/napa-valley", "?focus=stag-s-leap-district")).toMatchObject({ lang: "ja", region: "napa" });
    expect(readDeepLink("/ko/regions/loire-valley", "")).toEqual({ lang: "ko", region: "loire" });
  });
  it("reads ?region= on the map and lets an explicit ?lang= win", () => {
    expect(readDeepLink("/", "?lang=en&region=bordeaux&focus=pauillac")).toEqual({ lang: "en", region: "bordeaux", focus: "pauillac" });
    expect(readDeepLink("/ko/regions/barolo", "?lang=en&focus=brea")).toMatchObject({ lang: "en", region: "barolo" });
  });
  it("keeps the village guide's own place for fallback", () => {
    expect(readDeepLink("/en/regions/chablis", "?focus=nope")).toMatchObject({ region: "burgundy", pageItem: { kind: "climat", id: "chablis" } });
  });
  it("ignores unknown regions and reports an absent focus as undefined", () => {
    expect(readDeepLink("/", "?region=atlantis")).toEqual({});
    expect(readDeepLink("/en/regions/barolo", "?focus=")).toMatchObject({ focus: "" });
  });
});

describe("focus resolution", () => {
  it("slugifies accents and apostrophes", () => {
    expect(placeSlug("Serralunga d’Alba")).toBe("serralunga-dalba");
    expect(placeSlug("Côte-Rôtie")).toBe("cote-rotie");
    expect(placeSlug("Saint-Émilion")).toBe("saint-emilion");
  });
  it("finds Barolo comuni and MGAs by readable slug", () => {
    for (const focus of ["serralunga-dalba", "Serralunga d'Alba", "it-barolo-mga-del-comune-di-serralunga-dalba"]) {
      const r = resolveFocus(focus, "barolo", BUNDLED_FOCUS_UNITS);
      expect(r.status, focus).toBe("found");
      if (r.status === "found") expect(r.unit.id).toBe("it-barolo-mga-del-comune-di-serralunga-dalba");
    }
    const brea = resolveFocus("brea", "barolo", BUNDLED_FOCUS_UNITS);
    expect(brea.status === "found" && brea.unit.id).toBe("it-barolo-mga-brea");
    if (brea.status === "found") expect(brea.unit.bbox).toBeTruthy();
  });
  it("scopes names to the region in the link", () => {
    const units = [
      { kind: "bx" as const, id: "bx-x", region: "bordeaux" as const, name: "Brea", keys: ["brea", "bx-x"] },
      ...BUNDLED_FOCUS_UNITS,
    ];
    expect(resolveFocus("brea", undefined, units).status).toBe("ambiguous");
    const r = resolveFocus("brea", "barolo", units);
    expect(r.status === "found" && r.unit.region).toBe("barolo");
  });
  it("reports unknown names so the caller can fall back to the region", () => {
    expect(resolveFocus("not-a-place", "barolo", BUNDLED_FOCUS_UNITS)).toEqual({ status: "unknown" });
  });
  it("uses exact ids to separate same-named Burgundy climats", () => {
    const units = loadedFocusUnits({ climats: [
      { id: "la-romanee", name: "La Romanée" },
      { id: "gevrey-chambertin-premier-cru-la-romanee", name: "La Romanée" },
    ] });
    const exact = resolveFocus("la-romanee", "burgundy", units);
    expect(exact.status === "found" && exact.unit.id).toBe("la-romanee");
    expect(resolveFocus("La Romanée", "burgundy", units).status).toBe("ambiguous");
  });
  it("treats duplicate records of one château as one place", () => {
    const units = loadedFocusUnits({ bordeaux: { entries: [], chateaux: [
      { id: "ch-chateau-haut-brion", name: "Château Haut-Brion", lonlat: [-0.61, 44.81] },
      { id: "ch-chateau-haut-brion-2", name: "Château Haut-Brion", lonlat: [-0.61, 44.81] },
    ] } });
    expect(resolveFocus("chateau-haut-brion", "bordeaux", units).status).toBe("found");
  });
  it("finds Bordeaux appellations and Champagne crus", () => {
    const bx = loadedFocusUnits({ bordeaux: { entries: [{ id: "bx-pauillac", name: "Pauillac", bbox: [-0.83, 45.16, -0.74, 45.24] }], chateaux: [] } });
    expect(resolveFocus("pauillac", "bordeaux", bx).status === "found" && true).toBe(true);
    const cru = resolveFocus("ambonnay", "champagne", BUNDLED_FOCUS_UNITS);
    expect(cru.status === "found" && cru.unit.kind).toBe("champagne-cru");
  });
});

describe("shareable URLs and GA", () => {
  it("builds guide-path links with focus and UTM", () => {
    expect(deepLinkURL("https://winegis.com", "en", "barolo", "serralunga-dalba", { utm_source: "instagram", utm_medium: "social", utm_campaign: "reel-barolo-serralunga", utm_content: "bio" }))
      .toBe("https://winegis.com/en/regions/barolo?focus=serralunga-dalba&utm_source=instagram&utm_medium=social&utm_campaign=reel-barolo-serralunga&utm_content=bio");
  });
  it("keeps UTM in the GA page location while dropping focus", () => {
    expect(analyticsLocation("https://winegis.com/en/regions/barolo?focus=serralunga-dalba&utm_source=instagram&utm_medium=social&utm_campaign=reel-barolo-serralunga&utm_content=bio"))
      .toBe("https://winegis.com/en/regions/barolo?utm_source=instagram&utm_medium=social&utm_campaign=reel-barolo-serralunga&utm_content=bio");
  });
});
