import { describe, expect, it } from "vitest";
import { DEFAULT_LAYERS } from "./map/extraLayers";
import { EMPTY_FC, EMPTY_PICK, overlaySources } from "./map/style";
import { CLIMAT_REGION, REGION_LIST, REGIONS, geographyPick, regionOf } from "./regions";

describe("regions", () => {
  it("only highlights an origin when its boundary carries the origin id", () => {
    expect(geographyPick("origin", "rias-baixas")).toEqual(["rias-baixas"]);
    expect(geographyPick("origin", "etna")).toEqual([]);
    expect(geographyPick("origin-unit", "ribeira-sacra-amandi")).toEqual(["ribeira-sacra-amandi"]);
  });

  it("maps each feature kind to at most one region", () => {
    const kinds = REGION_LIST.flatMap((r) => r.features);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(regionOf("chateau")).toBe("bordeaux");
    expect(regionOf("lieudit")).toBe("burgundy");
  });

  it("keeps config ids in sync with their keys", () => {
    for (const [k, r] of Object.entries(REGIONS)) expect(r.id).toBe(k);
    expect(REGIONS[CLIMAT_REGION].terrain.dem).toBe(true);
  });

  it("only offers terrain analysis where there is an elevation grid", () => {
    for (const r of REGION_LIST) if (r.terrain.analysis || r.terrain.profile) expect(r.terrain.dem).toBe(true);
  });
});

it("keeps Rhône classifications and capabilities separate", () => {
  expect(regionOf("rh")).toBe("rhone");
  expect(REGIONS.rhone.areaLegend.items.map(([,label])=>label)).toContain("지명 빌라주");
  expect(REGIONS.rhone.areaLegend.items.map(([,label])=>label)).not.toContain("1er 크뤼");
  expect(REGIONS.rhone.terrain.dem).toBe(true);
});

it("shares the overview DEM across France without extending terrain analysis", () => {
  const ids = ["burgundy", "bordeaux", "rhone", "champagne", "alsace", "beaujolais", "loire", "jura", "languedoc", "roussillon", "provence", "sud-ouest", "savoie", "corse"] as const;
  const overlays = {
    origin: "", selected: null, terrain: true, regions: EMPTY_FC, analysis: "none" as const,
    compare: [], profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
  };
  const overview = overlaySources(overlays);
  expect(overview.terrain).toMatchObject({
    type: "raster-dem", tiles: ["/tiles/france-terrain-unified/{z}/{x}/{y}.png"],
    bounds: [-2.07, 41.4, 9.6, 49.42], encoding: "terrarium", tileSize: 512, minzoom: 5, maxzoom: 13,
    attribution: expect.stringContaining("RGE ALTI"),
  });
  for (const id of ids) {
    const config = REGIONS[id];
    expect(config.elevation?.tiles, id).toBe("/tiles/france-terrain-unified/{z}/{x}/{y}.png");
    const analysis = id === "burgundy" || id === "rhone";
    expect(config.terrain).toEqual({ view3d: true, dem: true, analysis, profile: analysis });
    const sources = overlaySources({ ...overlays, config });
    expect(sources.terrain, id).toEqual(overview.terrain);
    expect(sources.hillshade, id).toEqual(overview.terrain);
  }

  for (const id of ["barolo", "barbaresco", "chianti-classico", "etna", "ribera", "rioja", "galicia", "priorat"] as const) {
    const config = REGIONS[id];
    const sources = overlaySources({ ...overlays, config });
    expect(sources.terrain, id).toMatchObject({ tiles: [config.elevation!.tiles] });
    expect(sources.terrain, id).not.toEqual(overview.terrain);
  }
});
