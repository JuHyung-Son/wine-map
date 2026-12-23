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
  "/data/bordeaux-appellations.geojson": [-1.07, 44.38, 0.32, 45.46],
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
  "/data/mosel.geojson": [6.35, 49.54, 7.57, 50.36],
  "/data/mosel-einzellagen.geojson": [6.35, 49.54, 7.57, 50.36],
  "/data/pfalz.geojson": [7.94, 49.03, 8.42, 49.68],
  "/data/pfalz-einzellagen.geojson": [7.94, 49.03, 8.42, 49.67],
  "/data/rheinhessen.geojson": [7.86, 49.58, 8.39, 50.01],
  "/data/rheinhessen-einzellagen.geojson": [7.86, 49.58, 8.39, 50.01],
  "/data/nahe.geojson": [7.53, 49.67, 7.96, 49.97],
  "/data/nahe-einzellagen.geojson": [7.53, 49.67, 7.96, 49.97],
  "/data/ahr.geojson": [6.98, 50.5, 7.21, 50.56],
  "/data/ahr-einzellagen.geojson": [6.98, 50.5, 7.21, 50.56],
  "/data/mittelrhein.geojson": [7.22, 49.98, 7.87, 50.61],
  "/data/mittelrhein-einzellagen.geojson": [7.22, 49.98, 7.87, 50.61],
  "/data/germany.geojson": [7.51, 47.53, 14.97, 52.47],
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
  "/data/bolgheri.geojson": [10.33, 42.91, 10.8, 43.64],
  "/data/alto-adige.geojson": [10.38, 46.12, 12.48, 47.1],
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
  // East of the antimeridian MapLibre may report the view as -181 rather than 179.
  return VIEWPORT_SOURCES.filter(({ extent: b, minzoom, maxzoom }) =>
    zoom >= minzoom - 1 && zoom < maxzoom + 1 && s - dy <= b[3] && n + dy >= b[1] &&
    (w < -180 ? [0, 360] : [0]).some(turn => w + turn - dx <= b[2] && e + turn + dx >= b[0]));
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
