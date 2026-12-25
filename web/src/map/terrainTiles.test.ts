import { LngLat, Map as MLMap, type OverscaledTileID } from "maplibre-gl";
import { expect, it, vi } from "vitest";
import { pairOverlappingTerrainTiles } from "./terrainTiles";

/** Only what Map.setTerrain reads, so that MapLibre itself builds the terrain and fires its event. */
function fakeMap() {
  const listeners: (() => void)[] = [];
  return {
    terrain: null,
    painter: { destroyRTTResources() {} },
    _camera: { setTerrain() {} },
    style: {
      _layers: {}, tileManagers: { dem: { _source: { tileSize: 256 }, reload() {} } },
      _checkLoaded() {}, triggerSymbolPlacement() {}, on() {}, off() {},
    },
    on: (_type: string, run: () => void) => { listeners.push(run); },
    fire: () => { for (const run of listeners) run(); },
    setTerrain: MLMap.prototype.setTerrain,
  } as unknown as MLMap;
}

it("pairs the same tiles as MapLibre does, without copying the others", () => {
  const map = fakeMap(), options = { validate: false };
  pairOverlappingTerrainTiles(map);
  map.setTerrain({ source: "dem" }, options);
  map.setTerrain(null, options);
  map.setTerrain({ source: "dem" }, options); // a later terrain has its own tile manager
  const manager = map.terrain.tileManager;
  const original = Object.getPrototypeOf(manager)._getTerrainCoordsForRegularTile as typeof manager._getTerrainCoordsForRegularTile;
  const TileID = map.terrain._getOverscaledTileIDFromLngLatZoom(new LngLat(0, 0), 1).tileID.constructor as typeof OverscaledTileID;
  let seed = 1;
  const random = (n: number) => (seed = seed * 48271 % 2147483647) % n;
  // Around one point, so that equal tiles, parents, children and neighbours on every side all occur.
  const tile = () => {
    const z = random(23), size = 2 ** z;
    const at = (place: number) => Math.min(size - 1, Math.max(0, Math.floor(place * size) + random(3) - 1));
    return new TileID(z + random(3), random(3) - 1, z, at(0.5135), at(0.3581));
  };
  const seen = new Set<string>();
  for (let round = 0; round < 100; round++) {
    const terrain = Array.from({ length: 20 }, tile), keys = [...new Set(terrain.map(t => t.key))];
    manager._tiles = Object.fromEntries(terrain.map(t => [t.key, { tileID: t }])) as unknown as typeof manager._tiles;
    manager._renderableTilesKeys = keys;
    for (const source of Array.from({ length: 20 }, tile)) {
      const expected = original.call(manager, source), clone = vi.spyOn(source, "clone");
      expect(manager._getTerrainCoordsForRegularTile(source)).toStrictEqual(expected);
      expect(clone).toHaveBeenCalledTimes(Object.keys(expected).length);
      expect(manager._renderableTilesKeys).toBe(keys);
      for (const key in expected) {
        const { canonical, wrap } = manager._tiles[key].tileID;
        seen.add(`${Math.sign(canonical.z - source.canonical.z)} ${wrap === source.wrap}`);
      }
    }
  }
  expect(seen.size).toBe(6); // equal, parent and child, each in the same and in another world copy
});
