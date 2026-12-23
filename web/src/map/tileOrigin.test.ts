import { afterEach, describe, expect, it, vi } from "vitest";
import type { StyleSpecification } from "maplibre-gl";
import { REGION_LIST, REGIONS } from "../regions";
import { DEFAULT_LAYERS } from "./extraLayers";
import { compose, EMPTY_FC, EMPTY_PICK, type Overlays } from "./style";
import { applyTilesOriginToStyle, normalizeTilesOrigin, resolveTilesOrigin } from "./tileOrigin";

const CDN = "https://tiles.winegis.com";
const PAGE = "https://winegis.com/ko/regions/etna";

const styleOf = (tiles: string) => ({ version: 8, layers: [], sources: { s: { type: "vector", tiles: [tiles] } } }) as StyleSpecification;
const rewritten = (tiles: string, origin = CDN, page = PAGE) =>
  (applyTilesOriginToStyle(styleOf(tiles), origin, page).sources.s as { tiles: string[] }).tiles[0];
const tilesOf = (style: StyleSpecification) =>
  Object.fromEntries(Object.entries(style.sources).flatMap(([id, s]) => "tiles" in s && s.tiles ? [[id, s.tiles[0]]] : []));

function composed(config = REGIONS.burgundy) {
  const o: Overlays = {
    origin: "https://winegis.com", selected: null, terrain: true, regions: EMPTY_FC, analysis: "none", compare: [], profile: EMPTY_FC,
    pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC, franceAvailable: true, config,
  };
  return compose({ version: 8, sources: {}, layers: [] }, "satellite", o);
}

afterEach(() => vi.unstubAllGlobals());

describe("normalizeTilesOrigin", () => {
  it("accepts a host with an optional /current or data version prefix", () => {
    expect(normalizeTilesOrigin(`${CDN}/current`)).toBe(`${CDN}/current`);
    expect(normalizeTilesOrigin(`${CDN}/current/`)).toBe(`${CDN}/current`);
    expect(normalizeTilesOrigin(" https://Tiles.winegis.com/ ")).toBe(CDN);
    expect(normalizeTilesOrigin("http://127.0.0.1:8787")).toBe("http://127.0.0.1:8787");
    expect(normalizeTilesOrigin(`${CDN}/v/20261222-0900/`)).toBe(`${CDN}/v/20261222-0900`);
  });
  it.each([undefined, null, "", " ", "tiles.winegis.com", "//tiles.winegis.com", "javascript:alert(1)", `${CDN}/tiles`, `${CDN}/v/a/b`, `${CDN}/current/x`, `${CDN}/currently`, `${CDN}/Current`, `${CDN}?x=1`, `${CDN}#x`, "https://u:p@tiles.winegis.com"])(
    "ignores %j", (value) => expect(normalizeTilesOrigin(value)).toBe(""));
});

describe("resolveTilesOrigin", () => {
  const page = (config?: string, meta?: string) => {
    vi.stubGlobal("window", { __WINEMAP_CONFIG__: config === undefined ? undefined : { tilesOrigin: config } });
    vi.stubGlobal("document", { querySelector: (q: string) => q === 'meta[name="winemap-tiles-origin"]' && meta !== undefined ? { content: meta } : null });
  };
  it("is empty by default", () => {
    page();
    expect(resolveTilesOrigin()).toBe("");
  });
  it("is the tile host on winegis.com only, below every setting", () => {
    page();
    vi.stubGlobal("location", { hostname: "127.0.0.1" });
    expect(resolveTilesOrigin("")).toBe("");
    vi.stubGlobal("location", { hostname: "winegis.com" });
    expect(resolveTilesOrigin("")).toBe(`${CDN}/current`);
    page(undefined, "https://winegis.com");
    expect(resolveTilesOrigin("")).toBe("https://winegis.com");
  });
  it("prefers the build setting, then the page config, then the meta tag", () => {
    page("https://config.example", "https://meta.example");
    expect(resolveTilesOrigin("https://build.example")).toBe("https://build.example");
    expect(resolveTilesOrigin("")).toBe("https://config.example");
    page(undefined, "https://meta.example");
    expect(resolveTilesOrigin("")).toBe("https://meta.example");
  });
});

describe("applyTilesOriginToStyle", () => {
  it("returns the same style object without a tile host", () => {
    const style = composed();
    expect(applyTilesOriginToStyle(style, "", PAGE)).toBe(style);
    expect(applyTilesOriginToStyle(style, "not a url", PAGE)).toBe(style);
  });

  it("moves plain, absolute and retrying templates, keeping the retry protocol", () => {
    for (const own of ["", "https://winegis.com", "ignretry://winegis.com"]) {
      expect(rewritten(`${own}/tiles/climats/{z}/{x}/{y}.mvt`)).toBe("ignretry://tiles.winegis.com/tiles/climats/{z}/{x}/{y}.mvt");
    }
    expect(rewritten("/tiles/italy-terrain/{z}/{x}/{y}", `${CDN}/v/7`)).toBe("ignretry://tiles.winegis.com/v/7/tiles/italy-terrain/{z}/{x}/{y}");
    expect(rewritten("/tiles/climats/{z}/{x}/{y}.mvt", `${CDN}/current`)).toBe("ignretry://tiles.winegis.com/current/tiles/climats/{z}/{x}/{y}.mvt");
  });

  it("moves the vineyard tiles", () => {
    expect(rewritten("ignretry://winegis.com/tiles/vineyards/{z}/{x}/{y}.mvt")).toBe("ignretry://tiles.winegis.com/tiles/vineyards/{z}/{x}/{y}.mvt");
  });

  it.each(["slope", "aspect"])("moves the %s tiles only when a host is set", (kind) => {
    const own = `ignretry://winegis.com/tiles/${kind}/{z}/{x}/{y}.png`;
    expect(rewritten(own, `${CDN}/v/7`)).toBe(`ignretry://tiles.winegis.com/v/7/tiles/${kind}/{z}/{x}/{y}.png`);
    expect(rewritten(own, "")).toBe(own);
  });

  it("addresses a host with another scheme directly, because ignretry:// uses the page's", () => {
    expect(rewritten("ignretry://127.0.0.1:8090/tiles/climats/{z}/{x}/{y}.mvt", CDN, "http://127.0.0.1:8090/")).toBe(`${CDN}/tiles/climats/{z}/{x}/{y}.mvt`);
  });

  it.each([
    "ignretry://winegis.com/tiles/not-uploaded/{z}/{x}/{y}.mvt", "ignretry://winegis.com/ign/maps/world/{z}/{x}/{y}",
    "https://example.com/tiles/climats/{z}/{x}/{y}.mvt", "ignretry://winegis.com.example/tiles/climats/{z}/{x}/{y}.mvt",
    "//example.com/tiles/climats/{z}/{x}/{y}.mvt",
  ])("leaves %s alone", (template) => expect(rewritten(template)).toBe(template));

  it("moves every own tile source of the composed style of every region and nothing else", () => {
    for (const config of REGION_LIST) {
      const before = composed(config);
      const after = applyTilesOriginToStyle(before, CDN, PAGE);
      const was = tilesOf(before), now = tilesOf(after);
      for (const [id, template] of Object.entries(was)) {
        const own = template.startsWith("ignretry://winegis.com/tiles/");
        expect(now[id], `${config.id} ${id}`).toBe(own ? template.replace("winegis.com", "tiles.winegis.com") : template);
      }
      for (const id of ["climats", "terrain", "hillshade", "hydro", "france", "bordeaux", "slope", "aspect"]) {
        expect(now[id], `${config.id} ${id}`).toMatch(/^ignretry:\/\/tiles\.winegis\.com\/tiles\//);
      }
      expect(after.layers).toBe(before.layers);
      expect(tilesOf(before)).toEqual(was);
    }
  });
});
