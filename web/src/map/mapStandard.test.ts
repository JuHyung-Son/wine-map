import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { REGION_LIST } from "../regions";
import { readScene } from "../scenes";
import { REGION_DETAIL_ZOOM, VINEYARD_ZOOM } from "./cartography";
import { DEFAULT_LAYERS } from "./extraLayers";
import { geographicalBoundaries, regionBoundaries } from "./regionBoundaryLayers";
import { regionTerrain } from "./terrainMode";
import { applyTilesOriginToStyle, PRODUCTION_TILES_ORIGIN } from "./tileOrigin";
import { atlasStyle, compose, EMPTY_FC, EMPTY_PICK, satelliteStyle, type Basemap } from "./style";
import { PARCEL_LAYER_IDS } from "./vineyardParcels";

// The unified map standard of AGENTS.md: every country gets the same two basemaps, static 3D terrain and zoom tiers.
const build = (base: Basemap, config = REGION_LIST[0]) => compose(base === "satellite" ? satelliteStyle() : atlasStyle(), base, {
  config, origin: "https://winegis.com", selected: null, terrain: true, franceAvailable: true, regions: EMPTY_FC, analysis: "none",
  compare: [], profile: EMPTY_FC, pick: EMPTY_PICK, layers: DEFAULT_LAYERS, chateaux: EMPTY_FC, domaines: EMPTY_FC,
});

describe.each(REGION_LIST.map(r => [r.id, r] as const))("%s", (_id, region) => {
  it.each(["satellite", "atlas"] as const)("uses the shared %s basemap and nothing from the server relay", base => {
    const style = build(base, region);
    expect(validateStyleMin(style).map(e => e.message)).toEqual([]);
    expect(JSON.stringify(style)).not.toMatch(/\/ign\/|geopf/);
    const rasters = Object.entries(style.sources).filter(([id, s]) => s.type === "raster" && !["slope", "aspect"].includes(id));
    expect(rasters).toEqual(base === "atlas" ? [] : [["world-imagery", expect.objectContaining({
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], maxzoom: 18, tileSize: 256,
    })]]);
    expect(style.sources["world-imagery"] ?? {}).not.toHaveProperty("bounds");
  });
  it("has 3D from a static archive on the tile host", () => {
    expect(region.terrain).toMatchObject({ view3d: true, dem: true });
    // The seven flagship AVAs get theirs from the AVA index at runtime (App.tsx).
    const own = region.appellationKind === "ava" && !region.catchAll;
    expect(!region.elevation).toBe(own);
    if (own) return;
    const { terrain } = applyTilesOriginToStyle(build("satellite", region), PRODUCTION_TILES_ORIGIN, "https://winegis.com/").sources;
    expect((terrain as { tiles: string[] }).tiles[0]).toMatch(/^ignretry:\/\/tiles\.winegis\.com\/current\/tiles\/[a-z0-9-]+\/\{z\}/);
    expect(regionTerrain(true, region, true)).toBe(true);
  });
});

it("draws whole regions, then sub-regions, then vineyards", () => {
  const layers = build("satellite").layers;
  const from = (id: string) => layers.find(l => l.id === id)?.minzoom;
  for (const l of geographicalBoundaries(REGION_LIST, true).layers) expect(l.minzoom, l.id).toBeGreaterThanOrEqual(REGION_DETAIL_ZOOM);
  for (const l of regionBoundaries(REGION_LIST, true).layers) if (l.id.endsWith("-boundary-fill") && !l.id.includes("municipal")) expect(l.minzoom, l.id).toBeUndefined();
  for (const id of ["france-label", "ava-label", "rh-label", "bx-label", "village-label", "aoc-label", "cp-cru-fill"]) expect(from(id), id).toBe(REGION_DETAIL_ZOOM);
  for (const id of [...PARCEL_LAYER_IDS, "vineyard-fill", "vineyard-line", "vineyard-dot", "vineyard-label", "priorat-classified-fill",
    "mosel-einzellagen-geography-fill", "wachau-rieden-geography-fill", "alto-adige-vigna-geography-fill"]) {
    expect(from(id), id).toBeGreaterThanOrEqual(VINEYARD_ZOOM);
  }
});

it("keeps parcels off until the user turns them on", () => {
  expect(DEFAULT_LAYERS.parcels).toBe(false);
  for (const id of PARCEL_LAYER_IDS) expect(build("atlas").layers.find(l => l.id === id)?.layout?.visibility).toBe("none");
});

it("opens links saved with the former general map on Atlas", () => {
  const scene = { v: 1, region: "burgundy", basemap: "plan", analysis: "none", layers: DEFAULT_LAYERS };
  expect(readScene(`?view=4.9,47.1,12,0,0&lang=ko&scene=${encodeURIComponent(JSON.stringify(scene))}`)?.basemap).toBe("atlas");
});
