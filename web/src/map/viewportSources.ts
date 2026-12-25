import type { GeoJSONSource, LayerSpecification, Map as MLMap, SourceSpecification, VectorSourceSpecification } from "maplibre-gl";
import { GEOLOGY_LAYERS, REGION_LIST } from "../regions";
import type { BBox } from "../tree";
import { geographicalBoundaries, regionBoundaries } from "./regionBoundaryLayers";
import { fetchWithRetry, OUTAGE_DELAYS, RETRY_DELAYS, retrySameOrigin, TRANSIENT } from "./retry";
import { BOUNDARY_TILES, resolveTilesOrigin } from "./tileOrigin";
import { showVectorTiles } from "./vectorSwap";

/** Data extents of the files in public/data. viewportSources.test.ts compares them with the files. */
export const DATA_EXTENTS: Record<string, BBox> = {
  "/data/adelaide-hills-geology.geojson": [138.57, -35.35, 139.09, -34.68],
  "/data/mclaren-vale-geology.geojson": [138.44, -35.35, 138.7, -35.04],
  "/data/adelaide-hills-subregions.geojson": [138.7, -35.02, 138.87, -34.88],
  "/data/adelaide-hills.geojson": [138.57, -35.35, 139.09, -34.68],
  "/data/barbaresco-boundary.geojson": [8.05, 44.65, 8.16, 44.76],
  "/data/barbaresco-municipalities.geojson": [8.05, 44.65, 8.16, 44.76],
  "/data/barolo-boundary.geojson": [7.89, 44.57, 8.02, 44.68],
  "/data/barolo-municipalities.geojson": [7.91, 44.58, 8.02, 44.65],
  "/data/barossa-subregions.geojson": [138.82, -34.78, 139.2, -34.35],
  "/data/barossa.geojson": [138.74, -34.81, 139.27, -34.3],
  "/data/bordeaux-appellations.geojson": [-1.07, 44.38, 0.32, 45.46],
  "/data/champagne-crus.geojson": [3.86, 48.82, 4.29, 49.25],
  "/data/chianti-classico-boundary.geojson": [11.12, 43.33, 11.56, 43.71],
  "/data/etna-doc-reference.geojson": [14.89, 37.58, 15.17, 37.91],
  "/data/galicia-boundary.geojson": [-8.95, 41.8, -6.73, 42.92],
  "/data/galicia-subzones.geojson": [-8.95, 41.86, -7.13, 42.86],
  "/data/great-southern-subregions.geojson": [116.73, -35.14, 118.1, -34.16],
  "/data/great-southern.geojson": [116.57, -35.14, 118.92, -34.13],
  "/data/hunter-subregions.geojson": [150.25, -32.96, 151.47, -31.6],
  "/data/hunter.geojson": [149.67, -33.14, 151.84, -31.6],
  "/data/languedoc-roussillon-basin.geojson": [1.68, 42.33, 4.57, 44.46],
  "/data/margaret-river.geojson": [114.97, -34.38, 115.31, -33.52],
  "/data/mclaren-vale.geojson": [138.44, -35.35, 138.7, -35.04],
  "/data/priorat-boundary.geojson": [0.65, 41.13, 0.93, 41.32],
  "/data/ribera-boundary.geojson": [-4.43, 41.41, -3.09, 41.88],
  "/data/ribera-municipalities.geojson": [-4.43, 41.41, -2.89, 41.88],
  "/data/rioja-boundary.geojson": [-3.14, 41.91, -1.67, 42.75],
  "/data/rioja-municipalities.geojson": [-3.14, 41.91, -1.67, 42.65],
  "/data/tasmania.geojson": [143.81, -43.75, 148.51, -39.19],
  "/data/mosel.geojson": [6.35, 49.54, 7.57, 50.36],
  "/data/pfalz.geojson": [7.94, 49.03, 8.42, 49.68],
  "/data/rheinhessen.geojson": [7.86, 49.58, 8.39, 50.01],
  "/data/nahe.geojson": [7.53, 49.67, 7.96, 49.97],
  "/data/ahr.geojson": [6.98, 50.5, 7.21, 50.56],
  "/data/rheingau.geojson": [7.77, 49.97, 9.54, 51.2],
  "/data/franken.geojson": [9.01, 49.32, 10.96, 50.21],
  "/data/baden.geojson": [7.51, 47.53, 10.17, 49.8],
  "/data/burgenland-rieden.geojson": [16.0, 46.83, 17.12, 48.11],
  "/data/kamptal-rieden.geojson": [15.57, 48.43, 15.79, 48.55],
  "/data/kremstal-rieden.geojson": [15.54, 48.33, 15.72, 48.48],
  "/data/niederoesterreich-rieden.geojson": [15.34, 47.75, 17.05, 48.8],
  "/data/wachau-rieden.geojson": [15.34, 48.28, 15.6, 48.42],
  "/data/wachau.geojson": [15.27, 48.27, 15.61, 48.44],
  "/data/kremstal.geojson": [15.47, 48.32, 15.74, 48.5],
  "/data/kamptal.geojson": [15.54, 48.39, 15.79, 48.59],
  "/data/austria.geojson": [9.53, 46.37, 17.17, 49.03],
  "/data/douro.geojson": [-7.92, 40.92, -6.74, 41.46],
  "/data/douro-subregions.geojson": [-7.92, 40.92, -6.74, 41.46],
  "/data/vinho-verde.geojson": [-8.89, 40.76, -7.7, 42.16],
  "/data/vinho-verde-subregions.geojson": [-8.89, 40.96, -7.7, 42.16],
  "/data/dao.geojson": [-8.38, 40.13, -7.41, 41.03],
  "/data/dao-subregions.geojson": [-8.38, 40.24, -7.45, 41.03],
  "/data/madeira.geojson": [-17.27, 32.63, -16.27, 33.11],
  "/data/portugal.geojson": [-31.27, 36.92, -6.18, 42.0],
  "/data/portugal-subregions.geojson": [-9.52, 37.74, -6.18, 41.88],
  "/data/argentina-wine.geojson": [-71.97, -42.01, -61.77, -21.77],
  "/data/chile-wine-areas.geojson": [-73.08, -38.43, -69.8, -29.35],
  "/data/chile-wine.geojson": [-109.46, -43.69, -68.26, -26.47],
  "/data/colchagua-areas.geojson": [-72.06, -35.01, -70.24, -33.96],
  "/data/colchagua.geojson": [-72.06, -35.01, -70.24, -33.9],
  "/data/maipo-areas.geojson": [-71.72, -34.19, -70.37, -32.92],
  "/data/maipo.geojson": [-71.72, -34.3, -69.76, -32.92],
  "/data/mendoza-departments.geojson": [-70.59, -37.58, -66.47, -31.99],
  "/data/mendoza.geojson": [-70.59, -37.58, -66.47, -31.99],
  "/data/uco-valley-departments.geojson": [-69.98, -34.7, -68.29, -33.0],
  "/data/uco-valley.geojson": [-69.98, -34.7, -68.29, -33.0],
  "/data/montalcino.geojson": [11.34, 42.95, 11.59, 43.12],
  "/data/bolgheri.geojson": [10.54, 43.09, 10.7, 43.25],
  "/data/alto-adige.geojson": [10.74, 46.21, 11.7, 46.8],
  "/data/valpolicella.geojson": [10.8, 45.34, 11.33, 45.69],
  "/data/montepulciano.geojson": [11.73, 43.03, 11.97, 43.18],
  "/data/soave.geojson": [11.05, 45.35, 11.35, 45.57],
  "/data/conegliano-valdobbiadene.geojson": [11.94, 45.8, 12.4, 46.09],
  "/data/franciacorta.geojson": [9.89, 45.48, 10.3, 45.69],
  "/data/alto-adige-uga.geojson": [10.8, 46.22, 11.7, 46.77],
  "/data/alto-adige-vigna.geojson": [10.9, 46.23, 11.67, 46.75],
  "/data/marlborough.geojson": [173.95, -41.52, 173.96, -41.51],
  "/data/central-otago.geojson": [169.15, -45.36, 169.7, -45.08],
  "/data/hawkes-bay.geojson": [176.55, -40, 176.85, -39.63],
  "/data/new-zealand.geojson": [170.47, -44.74, 178.02, -35.61],
  "/data/stellenbosch.geojson": [18.86, -33.94, 18.87, -33.93],
  "/data/stellenbosch-wards.geojson": [18.77, -33.96, 18.95, -33.86],
  "/data/swartland.geojson": [18.81, -33.22, 18.82, -33.21],
  "/data/swartland-wards.geojson": [18.03, -33.61, 18.9, -32.76],
  "/data/walker-bay.geojson": [19.34, -34.55, 19.35, -34.54],
  "/data/walker-bay-wards.geojson": [19.2, -34.45, 19.46, -34.22],
  "/data/south-africa.geojson": [18.34, -34.84, 30.16, -24],
  "/data/south-africa-wards.geojson": [18.22, -34.59, 24.83, -27.74],
  "/data/yarra-valley.geojson": [145.08, -37.98, 146.17, -37.44],
};

export interface ViewportSource {
  id: string; url: string; extent: BBox; minzoom: number; maxzoom: number;
  /** also waits until its layer, which has the same id, is switched on */
  toggled?: boolean;
}

const AVA_ID = "ava";
/** Any US view: the server owns the AVA file, so its exact extent is not known here. */
const AVA_SOURCE: ViewportSource = { id: AVA_ID, url: "/api/avas/geojson", extent: [-161, 18, -66, 50], minzoom: 0, maxzoom: 24 };

/** GeoJSON files that wait until the view comes near them, with the zooms at which a layer draws them. */
export const VIEWPORT_SOURCES: ViewportSource[] = [
  ...[regionBoundaries(REGION_LIST, true), geographicalBoundaries(REGION_LIST, true)]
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
  ...GEOLOGY_LAYERS.map(({ id, url }) => ({ id, url, extent: DATA_EXTENTS[url], minzoom: 10, maxzoom: 24, toggled: true })),
  AVA_SOURCE,
];

/** Files a view needs, including those half a screen or one zoom level away. */
export function sourcesNear([w, s, e, n]: BBox, zoom: number): ViewportSource[] {
  const dx = (e - w) / 2, dy = (n - s) / 2;
  // East of the antimeridian MapLibre may report the view as -181 rather than 179.
  return VIEWPORT_SOURCES.filter(({ extent: b, minzoom, maxzoom }) =>
    zoom >= minzoom - 1 && zoom < maxzoom + 1 && s - dy <= b[3] && n + dy >= b[1] &&
    (w < -180 ? [0, 360] : [0]).some(turn => w + turn - dx <= b[2] && e + turn + dx >= b[0]));
}

/** GeoJSON URL or vector tiles by source id for files already requested. A rebuilt style repeats it, so the diff neither clears nor refetches them. */
export type LoadedSources = Map<string, string | VectorSourceSpecification>;

/** Layers inside the boundary archives (internal/geography/build.go), by the type of the map layer. */
const SOURCE_LAYER: Partial<Record<LayerSpecification["type"], string>> = { fill: "areas", line: "outlines", symbol: "labels" };
const sourceLayer = (layer: LayerSpecification) => SOURCE_LAYER[layer.type]!;

/** Gives requested files their data or tiles, and the others an empty collection. */
export function deferSources<T extends SourceSpecification>(sources: Record<string, T>, loaded: LoadedSources = new Map()): Record<string, T> {
  const deferred = { ...sources };
  for (const { id } of VIEWPORT_SOURCES) {
    const source = deferred[id], data = loaded.get(id);
    if (!source) continue;
    deferred[id] = typeof data === "object" ? { ...data, attribution: (source as { attribution?: string }).attribution } as unknown as T
      : { ...source, data: data ?? { type: "FeatureCollection", features: [] } };
  }
  return deferred;
}

const MAX_ZOOM = 24;

/**
 * Keeps the layers of files that have not been requested out of every zoom. MapLibre goes through
 * every visible layer on each frame and credits its source even when it is empty, and there are about a hundred.
 */
export function deferLayers(layers: LayerSpecification[], loaded: LoadedSources): LayerSpecification[] {
  const lazy = new Set(VIEWPORT_SOURCES.map(s => s.id));
  return layers.map(layer => {
    const source = "source" in layer && layer.source as string;
    if (!source || !lazy.has(source)) return layer;
    const zooms = [layer.minzoom ?? 0, layer.maxzoom ?? MAX_ZOOM], tiles = typeof loaded.get(source) === "object";
    return { ...layer, ...(tiles ? { "source-layer": sourceLayer(layer) } : {}), minzoom: loaded.has(source) ? zooms[0] : MAX_ZOOM, maxzoom: zooms[1], metadata: { zooms } };
  });
}

/** Gives the layers of a requested file their own zooms back. */
export function showDeferredLayers(map: MLMap, source: string) {
  for (const id of map.getLayersOrder()) {
    const layer = map.getLayer(id), zooms = (layer?.metadata as { zooms?: [number, number] } | undefined)?.zooms;
    if (layer?.source === source && zooms) map.setLayerZoomRange(id, ...zooms);
  }
}

/** Vector tiles of a large file, or undefined while the tile host does not have them. */
async function boundaryTiles(name: string): Promise<VectorSourceSpecification | undefined> {
  try {
    const response = await fetch(`${resolveTilesOrigin()}/tiles/${name}/tile.json`);
    if (!response.ok) return undefined;
    const { minzoom, maxzoom, bounds } = await response.json() as VectorSourceSpecification;
    return { type: "vector", tiles: [`/tiles/${name}/{z}/{x}/{y}.mvt`], minzoom, maxzoom, bounds };
  } catch {
    return undefined;
  }
}

/**
 * Loads each file when the camera comes near it. Region buttons do not filter data; only the view does.
 * `loadAVA` owns the AVA request because two sources share it. `onShow` runs once the layers of a file have their own zooms.
 */
export function bindViewportSources(map: MLMap, loaded: LoadedSources, origin: string, loadAVA: () => void, onShow = () => {}) {
  let flying = false;
  const asking = new Set<string>();
  const show = (id: string, url: string, tiles?: VectorSourceSpecification) => {
    const source = map.getSource(id) as GeoJSONSource | undefined;
    if (!source) return; // the map is gone or its style is being replaced; the next camera move asks again
    const data = tiles ?? retrySameOrigin(url, origin);
    loaded.set(id, data);
    if (typeof data === "string") void source.setData(data);
    else showVectorTiles(map, id, data, sourceLayer);
    showDeferredLayers(map, id);
    onShow();
  };
  const load = (view: BBox, zoom: number) => {
    for (const { id, url, toggled } of sourcesNear(view, zoom)) {
      if (!map.getSource(id) || loaded.has(id) || asking.has(id)) continue;
      if (toggled && map.getLayoutProperty(id, "visibility") === "none") continue;
      if (id === AVA_ID) { loadAVA(); continue; }
      const name = url.slice("/data/".length, -".geojson".length);
      if (!BOUNDARY_TILES.includes(name)) { show(id, url); continue; }
      asking.add(id);
      void boundaryTiles(name).then(tiles => { asking.delete(id); show(id, url, tiles); });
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
    if (id && id !== AVA_ID && typeof loaded.get(id) === "string") loaded.delete(id); // MapLibre goes on without a failed tile
  });
  return {
    /** Call after a layer was switched on. */
    update,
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
  const response = await fetchWithRetry(origin + AVA_SOURCE.url, { signal }, fetch, RETRY_DELAYS, TRANSIENT, OUTAGE_DELAYS);
  return URL.createObjectURL(await response.blob());
}
