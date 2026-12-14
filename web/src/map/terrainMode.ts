import type { RegionConfig } from "../regions";

// A pending AVA index isn't evidence that the destination lacks elevation data.
export function regionTerrain(requested: boolean, config: RegionConfig, loadingAVAs: boolean): boolean | undefined {
  if (!requested) return false;
  if (config.appellationKind === "ava" && loadingAVAs) return undefined;
  return config.terrain.view3d;
}

export function shouldEnableTerrain(
  { terrain, terrainAvailable }: { terrain: boolean; terrainAvailable: boolean },
  pitch: number,
  userInput: boolean,
) {
  return userInput && pitch > 0 && terrainAvailable && !terrain;
}
