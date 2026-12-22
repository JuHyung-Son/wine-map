import type { GeoJSONSource, Map as MLMap, SourceSpecification } from "maplibre-gl";
import { REGION_LIST } from "../regions";
import type { BBox } from "../tree";
import { geographicalBoundaries, regionalContext, regionBoundaries } from "./regionBoundaryLayers";
import { fetchWithRetry, OUTAGE_DELAYS, RETRY_DELAYS, retrySameOrigin, TRANSIENT_OWN } from "./retry";

/** Data extents of the files in public/data. viewportSources.test.ts compares them with the files. */
export const DATA_EXTENTS: Record<string, BBox> = {
  "/data/adelaide-hills-subregions.geojson": [138.7, -35.02, 138.87, -34.88],
  "/data/adelaide-hills.geojson": [138.57, -35.35, 139.09, -34.68],
  "/data/barbaresco-boundary.geojson": [8.05, 44.65, 8.16, 44.76],
  "/data/barbaresco-municipalities.geojson": [8.05, 44.65, 8.16, 44.76],
  "/data/barolo-boundary.geojson": [7.89, 44.57, 8.02, 44.68],
  "/data/barolo-municipalities.geojson": [7.91, 44.58, 8.02, 44.65],
  "/data/barossa-subregions.geojson": [138.82, -34.78, 139.2, -34.35],
  "/data/barossa.geojson": [138.74, -34.81, 139.27, -34.3],
  "/data/bordeaux-appellations.geojson": [-1.07, 44.38, 0.31, 45.46],
  "/data/chianti-classico-boundary.geojson": [11.12, 43.33, 11.56, 43.71],
  "/data/etna-doc-reference.geojson": [14.89, 37.58, 15.17, 37.91],
  "/data/galicia-boundary.geojson": [-8.95, 41.8, -6.73, 42.92],
  "/data/galicia-subzones.geojson": [-8.95, 41.86, -7.13, 42.86],
  "/data/great-southern-subregions.geojson": [116.73, -35.14, 118.1, -34.16],
  "/data/great-southern.geojson": [116.57, -35.14, 118.92, -34.13],
  "/data/hunter-subregions.geojson": [150.25, -32.96, 151.47, -31.6],
  "/data/hunter.geojson": [149.67, -33.14, 151.84, -31.6],
  "/data/italy-context.geojson": [6.6, 35.48, 18.52, 47.09],
  "/data/languedoc-roussillon-basin.geojson": [1.68, 42.33, 4.57, 44.46],
  "/data/margaret-river.geojson": [114.97, -34.38, 115.31, -33.52],
  "/data/mclaren-vale.geojson": [138.44, -35.35, 138.7, -35.04],
  "/data/priorat-boundary.geojson": [0.65, 41.13, 0.93, 41.32],
  "/data/ribera-boundary.geojson": [-4.43, 41.41, -3.09, 41.88],
  "/data/ribera-municipalities.geojson": [-4.43, 41.41, -2.89, 41.88],
  "/data/rioja-boundary.geojson": [-3.14, 41.91, -1.67, 42.75],
  "/data/rioja-municipalities.geojson": [-3.14, 41.91, -1.67, 42.65],
  "/data/tasmania.geojson": [143.81, -43.75, 148.51, -39.19],
  "/data/yarra-valley.geojson": [145.08, -37.98, 146.17, -37.44],
};

export interface ViewportSource { id: string; url: string; extent: BBox; minzoom: number; maxzoom: number }

const AVA_ID = "ava";
/** Any US view: the server owns the AVA file, so its exact extent is not known here. */
const AVA_SOURCE: ViewportSource = { id: AVA_ID, url: "/api/avas/geojson", extent: [-161, 18, -66, 50], minzoom: 0, maxzoom: 24 };

/** GeoJSON files that wait until the view comes near them, with the zooms at which a layer draws them. */
export const VIEWPORT_SOURCES: ViewportSource[] = [
  ...[regionBoundaries(REGION_LIST, true), geographicalBoundaries(REGION_LIST, true), regionalContext(REGION_LIST, true)]
    .flatMap(({ sources, layers }) => Object.entries(sources).flatMap(([id, source]) => {
      if (source.type !== "geojson" || typeof source.data !== "string") return [];
      const own = layers.filter(l => "source" in l && l.source === id);
      return [{
        id, url: source.data, extent: DATA_EXTENTS[source.data] ?? [-180, -90, 180, 90],
        minzoom: Math.min(...own.map(l => l.minzoom ?? 0)),
        maxzoom: Math.max(...own.map(l => l.maxzoom ?? 24)),
      }];
    })),
  // The vector district wash covers Bordeaux until these polygons fade in from z7.
  { id: "bordeaux-appellations", url: "/data/bordeaux-appellations.geojson", extent: DATA_EXTENTS["/data/bordeaux-appellations.geojson"], minzoom: 7, maxzoom: 24 },
  AVA_SOURCE,
];

/** Files a view needs, including those half a screen or one zoom level away. */
export function sourcesNear([w, s, e, n]: BBox, zoom: number): ViewportSource[] {
  const dx = (e - w) / 2, dy = (n - s) / 2;
  return VIEWPORT_SOURCES.filter(({ extent: b, minzoom, maxzoom }) =>
    zoom >= minzoom - 1 && zoom < maxzoom + 1 && w - dx <= b[2] && e + dx >= b[0] && s - dy <= b[3] && n + dy >= b[1]);
}

/** Style data by source id for files already requested. A rebuilt style repeats it, so the diff neither clears nor refetches them. */
export type LoadedSources = Map<string, string>;

/** Replaces the data of sources that have not been requested with an empty collection. */
export function deferSources<T extends SourceSpecification>(sources: Record<string, T>, loaded: LoadedSources = new Map()): Record<string, T> {
  const deferred = { ...sources };
  for (const { id } of VIEWPORT_SOURCES) {
    if (deferred[id]) deferred[id] = { ...deferred[id], data: loaded.get(id) ?? { type: "FeatureCollection", features: [] } };
  }
  return deferred;
}

/**
 * Loads each file when the camera comes near it. Region buttons do not filter data; only the view does.
 * `loadAVA` owns the AVA request because two sources share it.
 */
export function bindViewportSources(map: MLMap, loaded: LoadedSources, origin: string, loadAVA: () => void) {
  let flying = false;
  const load = (view: BBox, zoom: number) => {
    for (const { id, url } of sourcesNear(view, zoom)) {
      const source = map.getSource(id) as GeoJSONSource | undefined;
      if (!source || loaded.has(id)) continue;
      if (id === AVA_ID) { loadAVA(); continue; }
      const data = retrySameOrigin(url, origin);
      loaded.set(id, data);
      void source.setData(data);
    }
  };
  const update = () => {
    const b = map.getBounds();
    load([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom());
  };
  map.on("style.load", update);
  map.on("moveend", update);
  map.on("resize", update);
  map.on("move", () => { if (!flying) update(); });
  // A file that failed after all retries is requested again on the next camera move.
  map.on("error", event => {
    const id = (event as { sourceId?: string }).sourceId;
    if (id && id !== AVA_ID) loaded.delete(id);
  });
  return {
    /** Call after flyTo: loads the destination now, and skips regions the arc only passes over. */
    flyingTo(view: BBox, zoom: number) {
      flying = true;
      map.once("moveend", () => { flying = false; });
      load(view, zoom);
    },
  };
}

/** Downloads the AVA polygons once; the returned object URL serves both the map source and the fill worker. */
export async function fetchAVA(origin: string, signal: AbortSignal): Promise<string> {
  const response = await fetchWithRetry(origin + AVA_SOURCE.url, { signal }, fetch, RETRY_DELAYS, TRANSIENT_OWN, OUTAGE_DELAYS);
  return URL.createObjectURL(await response.blob());
}
