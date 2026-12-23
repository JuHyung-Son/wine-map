import type { RegionConfig } from "../regions";

// The AVA index names the regions with their own USGS archive. While it loads, a region without a
// configured elevation is undecided, not flat.
export function regionTerrain(requested: boolean, config: RegionConfig, loadingAVAs: boolean): boolean | undefined {
  if (!requested) return false;
  if (config.appellationKind === "ava" && !config.elevation && loadingAVAs) return undefined;
  return config.terrain.view3d;
}

export function shouldEnableTerrain(
  { terrain, terrainAvailable }: { terrain: boolean; terrainAvailable: boolean },
  pitch: number,
  userInput: boolean,
) {
  return userInput && pitch > 0 && terrainAvailable && !terrain;
}
