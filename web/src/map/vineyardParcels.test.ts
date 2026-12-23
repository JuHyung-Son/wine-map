import { expect, it, vi } from "vitest";
import type { Map as MLMap } from "maplibre-gl";
import { DEFAULT_LAYERS, applyToggles } from "./extraLayers";
import { readVisibleLegend, visibleLegendRows } from "./legend";
import { compose, EMPTY_FC, EMPTY_PICK } from "./style";
import { applyTilesOriginToStyle } from "./tileOrigin";
import { parcelColor } from "./vineyardParcels";
import { PALETTE } from "./cartography";
import { REGIONS } from "../regions";
import en from "../locales/en.json";
import ja from "../locales/ja.json";
import ko from "../locales/ko.json";

const composed = (parcels = true, config = REGIONS.douro) => compose({ version: 8, sources: {}, layers: [] }, "satellite", {
  origin: "https://winegis.com", selected: null, terrain: false, regions: EMPTY_FC, analysis: "none", compare: [], profile: EMPTY_FC,
  pick: EMPTY_PICK, layers: { ...DEFAULT_LAYERS, parcels }, chateaux: EMPTY_FC, domaines: EMPTY_FC, config,
});
const parcelLayers = (style = composed()) => style.layers.filter(l => l.id.includes("-vineyard-parcels-"));

it("draws the three parcel sets from zoom 12, whatever region is selected, and credits each source", () => {
  for (const config of [REGIONS.douro, REGIONS.napa, REGIONS.burgundy]) {
    const style = composed(true, config);
    expect(parcelLayers(style)).toHaveLength(6);
    expect(parcelLayers(style).every(l => l.minzoom === 12 && l.layout?.visibility === "visible")).toBe(true);
    const credits = Object.entries(style.sources).filter(([id]) => id.endsWith("-vineyard-parcels")).map(([, s]) => (s as { attribution?: string }).attribution);
    expect(credits).toEqual([expect.stringContaining("ARTEA"), expect.stringContaining("IFAP"), expect.stringContaining("DWR")]);
  }
  expect(parcelLayers(composed(false)).every(l => l.layout?.visibility === "none")).toBe(true);
});

it("follows the layer card on a live map without touching the catalogued vineyards", () => {
  const visibility: Record<string, string> = Object.fromEntries(composed().layers.map(l => [l.id, "visible"]));
  const map = {
    getLayer: (id: string) => id in visibility ? {} : undefined, getStyle: () => ({ layers: Object.keys(visibility).map(id => ({ id })) }),
    getLayoutProperty: (id: string) => visibility[id], setLayoutProperty: (id: string, _: string, value: string) => { visibility[id] = value; },
    setPaintProperty: vi.fn(), getPitch: () => 0, getZoom: () => 13, getCenter: () => ({ lng: -7.5, lat: 41.2 }),
  } as unknown as MLMap;
  applyToggles(map, { ...DEFAULT_LAYERS, parcels: false });
  expect(parcelLayers().map(l => visibility[l.id])).toEqual(Array(6).fill("none"));
  expect(visibility["vineyard-line"]).toBe("visible");
});

it("explains drawn parcels in the legend as parcels, not appellations", () => {
  const map = {
    getZoom: () => 13, getLayer: () => ({ isHidden: () => false }), getStyle: () => ({ sources: {} }), getLayoutProperty: () => "none",
    queryRenderedFeatures: () => [{ layer: { id: "portugal-vineyard-parcels-fill" }, properties: {} }],
  } as unknown as MLMap;
  const rows = visibleLegendRows(readVisibleLegend(map), "satellite", {});
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ title: "포도밭 필지", note: expect.stringContaining("소유 경계가 아니며") });
  for (const texts of [ko, en, ja] as Record<string, string>[]) {
    for (const key of [rows[0].title, rows[0].note!, rows[0].items[0][1], `${rows[0].name} 범례`]) expect(texts[key], key).toBeTruthy();
  }
});

it("reads parcel tiles from the tile host when one is configured", () => {
  const style = applyTilesOriginToStyle(composed(), "https://tiles.winegis.com/current", "https://winegis.com/");
  for (const name of ["tuscany", "portugal", "california"]) {
    expect((style.sources[`${name}-vineyard-parcels`] as { tiles: string[] }).tiles[0]).toMatch(new RegExp(`//tiles\\.winegis\\.com/current/tiles/${name}-vineyard-parcels/`));
  }
});

it("uses colours that no appellation or soil has", () => {
  const taken = [...Object.values(PALETTE), JSON.stringify(REGIONS)].join(" ");
  for (const base of ["satellite", "atlas", "plan"] as const) expect(taken).not.toContain(parcelColor(base));
});
