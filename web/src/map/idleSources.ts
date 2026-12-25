import { MercatorCoordinate, type CoveringTilesOptions, type GeoJSONSource, type Map as MLMap, type OverscaledTileID } from "maplibre-gl";
import type { BBox } from "../tree";
import { DATA_EXTENTS, VIEWPORT_SOURCES } from "./viewportSources";

type TileManager = MLMap["style"]["tileManagers"][string];

const EXTENTS = new Map(VIEWPORT_SOURCES.map(({ id, extent }) => [id, extent]));
EXTENTS.set("ava-region-fills", EXTENTS.get("ava")!); // made from the same file
EXTENTS.set("cp-crus", DATA_EXTENTS["/data/champagne-crus.geojson"]);

/** MapLibre cuts a GeoJSON tile with 128 of 512 px around it, so a line can reach in from the next tile. */
const BUFFER = 0.25;

/** The test MapLibre applies to vector tiles with `bounds`, for a file with a known extent. */
export function reaches([w, s, e, n]: BBox) {
  const a = MercatorCoordinate.fromLngLat([w, n]), b = MercatorCoordinate.fromLngLat([e, s]);
  return ({ canonical: { x, y, z } }: Pick<OverscaledTileID, "canonical">) => {
    const size = 2 ** -z;
    return (x + 1 + BUFFER) * size >= a.x && (x - BUFFER) * size <= b.x && (y + 1 + BUFFER) * size >= a.y && (y - BUFFER) * size <= b.y;
  };
}

/** Whether a source may have something to draw in the view that `cover` tiles. */
export function canDraw(manager: TileManager, cover: OverscaledTileID[]): boolean {
  const source = manager.getSource();
  if (source.type === "geojson") {
    const extent = EXTENTS.get(source.id);
    if (extent) source.hasTile ??= reaches(extent);
    const { geojson, url } = (source as GeoJSONSource)._data, loaded = source.loaded();
    // New data requests its tiles once the worker has it. Requested before as well, each of them would load twice.
    // A file is different: after a style rebuild it loads again, and the worker still has the old one to draw.
    if (!loaded && !url && !manager.getIds().length) return false;
    // Emptied tiles have to reload first: 3D keeps the ground texture of a source whose tiles were only dropped.
    if (geojson?.type === "FeatureCollection" && !geojson.features.length) return !loaded || !manager.areTilesLoaded();
  }
  return !source.hasTile || cover.some(tile => source.hasTile!(tile.canonical.z > source.maxzoom ? tile.scaledTo(source.maxzoom) : tile));
}

/**
 * MapLibre works out the tiles of every shown source on every frame, also of the many that are empty or lie in
 * another country. These count as unused while the tiles are updated. No layer, filter or zoom changes.
 */
export function skipIdleSources(map: MLMap) {
  map.on("style.load", () => {
    const { style } = map;
    if (Object.hasOwn(style, "_updateSources")) return; // a style diff keeps the instance
    const update = style._updateSources;
    style._updateSources = transform => {
      // The tiles a GeoJSON source would use, with the terrain that decides how far a tilted view reaches.
      const cover = map.coveringTiles({ tileSize: 512, maxzoom: 18, terrain: map.terrain } as CoveringTilesOptions);
      const idle = Object.values(style.tileManagers).filter(manager => manager.used && !canDraw(manager, cover));
      for (const manager of idle) manager.used = false;
      // The credits, the painter and the next style update read `used`.
      try { update.call(style, transform); } finally { for (const manager of idle) manager.used = true; }
    };
  });
}
