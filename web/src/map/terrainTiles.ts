import type { Map as MLMap, OverscaledTileID } from "maplibre-gl";

type Tile = OverscaledTileID["canonical"];

/** Whether the tiles are the same or one contains the other. World copies count as one tile, as in MapLibre's own test. */
function overlap(a: Tile, b: Tile): boolean {
  const dz = a.z - b.z;
  return dz >= 0 ? a.x >> dz === b.x && a.y >> dz === b.y : b.x >> -dz === a.x && b.y >> -dz === a.y;
}

/**
 * On every 3D frame MapLibre 6.14 pairs each source tile with each terrain tile, and copies the tile id and allocates
 * a matrix before it checks that the two overlap. This passes it only the terrain tiles that do.
 */
export function pairOverlappingTerrainTiles(map: MLMap) {
  map.on("terrain", () => {
    const manager = map.terrain?.tileManager; // a new one each time terrain is set
    if (!manager) return;
    const pair = manager._getTerrainCoordsForRegularTile;
    manager._getTerrainCoordsForRegularTile = tileID => {
      const all = manager._renderableTilesKeys;
      manager._renderableTilesKeys = all.filter(key => overlap(manager._tiles[key].tileID.canonical, tileID.canonical));
      try { return pair.call(manager, tileID); } finally { manager._renderableTilesKeys = all; }
    };
  });
}
