import { afterEach, expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { setLocale } from "../locale";
import { FRANCE_OUTLINE_ZOOM, FRANCE_OVERVIEW_END, franceStyle } from "./franceLayers";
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
  }
});

it("only lists visible French regions and only names the Grand Cru legend at its detail scale", () => {
  const visible = { layers: ["france-fill"], avaRegions: [], franceRegions: ["alsace"] };
  const overview = visibleLegendRows(visible, "plan", {});
  expect(overview[0].items).toEqual([["#e6b966", "알자스"]]);
  const detail = visibleLegendRows({ ...visible, franceDetail: true, franceGrandCru: true }, "plan", {});
  expect(detail[0].items).toEqual([["#887852", "알자스"], ["#f3cd7a", "그랑 크뤼 AOC"]]);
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
