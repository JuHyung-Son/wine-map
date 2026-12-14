import { describe, expect, it } from "vitest";
import { REGIONS } from "../regions";
import { regionTerrain, shouldEnableTerrain } from "./terrainMode";

it("keeps the chosen mode when navigating to a supported region or search result", () => {
  for (const on of [true, false]) {
    expect(regionTerrain(on, REGIONS.alsace, false)).toBe(on);
  }
});

it("waits for AVA coverage but clears 3D when the destination has no terrain", () => {
  const unavailable = { ...REGIONS.napa, terrain: { ...REGIONS.napa.terrain, view3d: false } };
  expect(regionTerrain(true, unavailable, true)).toBeUndefined();
  expect(regionTerrain(true, REGIONS.napa, false)).toBe(true);
  expect(regionTerrain(true, unavailable, false)).toBe(false);
  expect(regionTerrain(false, unavailable, true)).toBe(false);
});

describe("pitching the map", () => {
  const flat = { terrain: false, terrainAvailable: true };

  it("enables terrain only for a positive user tilt", () => {
    expect(shouldEnableTerrain(flat, 12, true)).toBe(true);
    expect(shouldEnableTerrain(flat, 0, true)).toBe(false);
    expect(shouldEnableTerrain(flat, 60, false)).toBe(false);
  });

  it("ignores repeated gestures in 3D and regions without terrain", () => {
    expect(shouldEnableTerrain({ ...flat, terrain: true }, 12, true)).toBe(false);
    expect(shouldEnableTerrain({ ...flat, terrainAvailable: false }, 12, true)).toBe(false);
  });
});
