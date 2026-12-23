import { afterEach, expect, it } from "vitest";
import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { setLocale } from "../locale";
import { FRANCE_OUTLINE_ZOOM, FRANCE_OVERVIEW_END, franceStyle } from "./franceLayers";
import { BEAUJOLAIS_CRUS } from "../regions";
import { visibleLegendRows } from "./legend";

afterEach(() => setLocale("ko", false));

it("does not mount the vector source or overview anchors without a catalogue", () => {
  expect(franceStyle(false, true, [], "satellite")).toEqual({ layers: [], sources: {} });
});

it("uses one bounds-limited vector source, two label scales and valid MapLibre selection styles", () => {
  for (const base of ["satellite", "atlas"] as const) {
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
  expect(franceStyle(true, false, [], "atlas").layers.every(l => l.layout?.visibility === "none")).toBe(true);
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
  const overview = visibleLegendRows(visible, "atlas", {});
  expect(overview[0].items).toEqual([["#c99850", "알자스"]]);
  const detail = visibleLegendRows({ ...visible, franceDetail: true, franceGrandCru: true }, "atlas", {});
  expect(detail[0].items).toEqual([["#aa7a3c", "알자스"], ["#e8bf69", "그랑 크뤼 AOC"]]);
});

it("colours the ten Beaujolais crus from the sub-region tier on, and lists them only when visible", () => {
  expect(BEAUJOLAIS_CRUS.items).toHaveLength(10);
  const style = franceStyle(true, true, [], "satellite");
  const fill = style.layers.find(l => l.id === "france-fill")!;
  const [step, zoom, overview, end, detail] = (fill.paint as Record<string, unknown[]>)["fill-color"];
  expect([step, zoom, end]).toEqual(["step", ["zoom"], FRANCE_OVERVIEW_END]);
  expect(JSON.stringify(overview)).not.toContain(BEAUJOLAIS_CRUS.items[0].id);
  expect(JSON.stringify(detail)).toContain(BEAUJOLAIS_CRUS.items[0].id);
  const visible = { layers: ["france-fill"], avaRegions: [], franceRegions: ["beaujolais"] };
  expect(visibleLegendRows(visible, "atlas", {})[0].items).toEqual([["#cf907e", "보졸레"]]);
  expect(visibleLegendRows({ ...visible, franceCru: true }, "atlas", {})[0].items).toEqual([["#cf907e", "보졸레"], [BEAUJOLAIS_CRUS.color, "크뤼 AOC"]]);
});
