import { afterEach, expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { setLocale } from "../locale";
import { FRANCE_CRU_LABEL_ZOOM, FRANCE_OUTLINE_ZOOM, FRANCE_OVERVIEW_END, franceStyle } from "./franceLayers";
import { BEAUJOLAIS_CRUS } from "../regions";
import { emptyIGNTile, expandedIGNBounds } from "./retry";
import { visibleLegendRows } from "./legend";

afterEach(() => setLocale("ko", false));

it("does not mount the vector source or overview anchors without a catalogue", () => {
  expect(franceStyle(false, true, [], "satellite")).toEqual({ layers: [], sources: {} });
});

it("uses one bounds-limited vector source, two label scales and valid MapLibre selection styles", () => {
  for (const base of ["satellite", "plan"] as const) {
    const style = franceStyle(true, true, ["montpeyroux"], base);
    const layer = (id: string) => style.layers.find(l => l.id === id)!;
    expect(Object.values(style.sources).filter(s => s.type === "vector")).toHaveLength(1);
    expect(layer("france-overview-label").minzoom).toBeUndefined();
    expect(layer("france-overview-label").maxzoom).toBe(FRANCE_OVERVIEW_END);
    expect(layer("france-label").minzoom).toBe(FRANCE_OVERVIEW_END);
    expect(layer("france-pick-fill").maxzoom).toBe(FRANCE_OUTLINE_ZOOM);
    expect(layer("france-pick-line").minzoom).toBe(FRANCE_OUTLINE_ZOOM);
    expect(layer("france-pick-fill")).toMatchObject({ filter: ["in", ["get", "id"], ["literal", ["montpeyroux"]]] });
    expect(validateStyleMin({ version: 8, glyphs: "/fonts/{fontstack}/{range}.pbf", ...style })).toEqual([]);
  }
  expect(franceStyle(true, false, [], "plan").layers.every(l => l.layout?.visibility === "none")).toBe(true);
});

it("uses localized region names with one overview anchor per new region", () => {
  for (const [locale, alsace] of [["ko", "알자스"], ["en", "Alsace"], ["ja", "アルザス"]] as const) {
    setLocale(locale, false);
    const source = franceStyle(true, true, [], "satellite").sources["france-overview"];
    expect(source).toMatchObject({ type: "geojson", data: { features: expect.arrayContaining([
      expect.objectContaining({ properties: { region: "alsace", name: alsace } }),
    ]) } });
    if (source.type !== "geojson" || typeof source.data === "string" || source.data?.type !== "FeatureCollection") throw new Error("not an overview");
    expect(source.data.features).toHaveLength(10);
    if (locale === "en") expect(source.data.features.map(f => f.properties?.name)).toContain("Languedoc");
  }
});

it("only lists visible French regions and only names the Grand Cru legend at its detail scale", () => {
  const visible = { layers: ["france-fill"], avaRegions: [], franceRegions: ["alsace"] };
  const overview = visibleLegendRows(visible, "plan", {});
  expect(overview[0].items).toEqual([["#e6b966", "알자스"]]);
  const detail = visibleLegendRows({ ...visible, franceDetail: true, franceGrandCru: true }, "plan", {});
  expect(detail[0].items).toEqual([["#887852", "알자스"], ["#f3cd7a", "그랑 크뤼 AOC"]]);
});

it("colours and names the ten Beaujolais crus from the region view on, and lists them only when visible", () => {
  expect(BEAUJOLAIS_CRUS.items).toHaveLength(10);
  const style = franceStyle(true, true, [], "satellite");
  const fill = style.layers.find(l => l.id === "france-fill")!;
  const overview = JSON.stringify((fill.paint as Record<string, unknown>)["fill-color"]);
  expect(overview).toContain(BEAUJOLAIS_CRUS.color);
  expect(overview.indexOf(BEAUJOLAIS_CRUS.color)).toBeLessThan(overview.indexOf(String(FRANCE_OVERVIEW_END)));
  const label = style.layers.find(l => l.id === "france-cru-overview-label")!;
  expect([label.minzoom, label.maxzoom]).toEqual([FRANCE_CRU_LABEL_ZOOM, FRANCE_OVERVIEW_END]);
  const source = style.sources["france-cru-overview"];
  if (source.type !== "geojson" || typeof source.data === "string" || source.data?.type !== "FeatureCollection") throw new Error("not a cru source");
  expect(source.data.features.map(f => f.properties?.name)).toEqual(BEAUJOLAIS_CRUS.items.map(c => c.name));
  const visible = { layers: ["france-fill"], avaRegions: [], franceRegions: ["beaujolais"] };
  expect(visibleLegendRows(visible, "plan", {})[0].items).toEqual([["#e89589", "보졸레"]]);
  expect(visibleLegendRows({ ...visible, franceCru: true }, "plan", {})[0].items).toEqual([["#e89589", "보졸레"], [BEAUJOLAIS_CRUS.color, "크뤼 AOC"]]);
});

it("does not issue IGN requests from gaps in the expanded style bounds", () => {
  const mk = (route: string, lon: number, lat: number, ext: string) => {
    const n = 1 << 16;
    const x = Math.floor((lon + 180) / 360 * n);
    const y = Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
    return `http://localhost/ign/${route}/16/${x}/${y}.${ext}`;
  };
  expect(expandedIGNBounds).toEqual([-4.5, 41.24, 9.76, 50]);
  expect(emptyIGNTile(mk("tms/PLAN.IGN", 7.47, 48.48, "pbf"))).toBeUndefined();
  expect(emptyIGNTile(mk("wmts/ORTHOIMAGERY.ORTHOPHOTOS", 9.05, 42.15, "jpg"))).toBeUndefined();
  expect(emptyIGNTile(mk("tms/PLAN.IGN", 2.35, 48.85, "pbf"))).toBe("vector");
  expect(emptyIGNTile(mk("wmts/ORTHOIMAGERY.ORTHOPHOTOS", 7.7, 42.4, "jpg"))).toBe("raster");
  expect(emptyIGNTile("http://localhost/ign/styles/PLAN.IGN/standard.json")).toBeUndefined();
});
