import { overviewOpacity, REGION_NAMES_END, OUTLINE_ZOOM, PALETTE as P, TYPE, withCasing, labelStyle, mapStops, CARTOGRAPHY as C } from "./cartography";
import { classificationFills } from "./legendFilters";
import type {SelectionGeometry} from "./selection";
import {regionBoundaries,geographicalBoundaries,spainBasemap,overviewSatellite,regionalBackgrounds,regionalContext,DETAIL_OPACITY,WORLD_BACKGROUNDS} from "./regionBoundaryLayers";
import {prioratSources,prioratLayers,prioratBasemap} from "./prioratLayers";
import { champagneSources, champagneLayers, type ChampagneMapData } from "./champagneLayers";
import { terroirLayers } from "./terroirLayers";
import { GEOLOGY_LAYERS, FRANCE_ELEVATION, REGION_LIST, AVA_REGIONS, type RegionConfig } from "../regions";
import type { FeatureCollection } from "geojson";
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  SkySpecification,
  SourceSpecification,
  StyleSpecification,
} from "maplibre-gl";
import type { FeatureCollection as FC } from "geojson";
import { gradeColor } from "../grades";
import { OPENFREEMAP, areaLayers, buildingLayers, extraLabelLayers, extraSources, groundLayers, type LayerToggles } from "./extraLayers";
import { expandedIGNBounds, IGN_RELAY, retrySameOriginSources, viaRetry } from "./retry";
import { franceStyle } from "./franceLayers";
import { deferSources, type LoadedSources } from "./viewportSources";
import { PARCEL_SOURCE_IDS, parcelLayers, parcelSources } from "./vineyardParcels";
import { vineyardSourceLayer, vineyardTileSource } from "./vineyardViewport";

export type Basemap = "satellite" | "atlas" | "plan";

// Keep draped layers contiguous: each label interruption allocates another terrain texture per tile.
const DRAPED_LAYER_TYPES = new Set(["background", "fill", "line", "raster", "hillshade", "color-relief"]);

const IGN = "https://data.geopf.fr";
export const GLYPHS = `${IGN}/annexes/ressources/vectorTiles/fonts/{fontstack}/{range}.pbf`;
/** Plan IGN style, through our caching relay (internal/ign). */
export const PLAN_STYLE_URL = `${IGN_RELAY}/styles/PLAN.IGN/standard.json`;

/** Upstream IGN URLs in the Plan IGN style, mapped onto the relay. */
const PLAN_REWRITES: [string, string][] = [
  [`${IGN}/tms/1.0.0/PLAN.IGN/`, `${IGN_RELAY}/tms/PLAN.IGN/`],
  [`${IGN}/annexes/ressources/vectorTiles/styles/PLAN.IGN/`, `${IGN_RELAY}/styles/PLAN.IGN/`],
];
const toRelay = (url: string) => {
  for (const [from, to] of PLAN_REWRITES) if (url.startsWith(from)) return to + url.slice(from.length);
  return url;
};

/** Hangul is drawn in the browser from these local fonts (no glyph download). */
export const HANGUL_FONTS = "'Apple SD Gothic Neo', 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif";

const IGN_ATTRIBUTION =
  '<a href="https://www.ign.fr/" target="_blank" rel="noopener noreferrer">IGN</a> · Géoplateforme';

/** Camera limits (lon/lat), with room to look around. */
// Hawaii has an AVA, so the Pacific side reaches it; that also keeps the desktop rail off coastal AVAs.
// The east passes the antimeridian so that New Zealand, up to 178.7°E, can sit in the middle of the view.
export const MAX_BOUNDS: [number, number, number, number] = [-162, -49, 190, 53];
/** Extent of our own tiles; requests outside are skipped. */
const ANALYSIS_BOUNDS: [number, number, number, number] = [3.25, 43.3, 6.1, 48.04];
export const DATA_BOUNDS: [number, number, number, number] = [3.25, 46.19, 5.09, 48.04];
export const BORDEAUX_BOUNDS: [number, number, number, number] = [-1.27, 44.19, 0.32, 45.58];

export const TERRAIN_EXAGGERATION = 1.6;

export function atlasStyle(): StyleSpecification {
  return {version: 8, sky: sky("atlas"), sources: {
    openfreemap: {...OPENFREEMAP},
    "atlas-dem": {
      type: "raster-dem", encoding: "terrarium", tileSize: 256, minzoom: 0, maxzoom: 12,
      tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
      attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles / AWS Open Data</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain sources</a>',
    },
  }, layers: [
    {id: "background", type: "background", paint: {"background-color": P.ivory}},
    {id: "atlas-elevation", type: "color-relief", source: "atlas-dem", paint: {
      "color-relief-opacity": 0.19,
      "color-relief-color": ["interpolate", ["linear"], ["elevation"],
        0, P.sage, 250, P.straw, 750, P.ochre, 1600, P.clay, 3000, P.ivory],
    }},
    {id: "hillshade", type: "hillshade", source: "atlas-dem", paint: {
      "hillshade-method": "multidirectional", "hillshade-exaggeration": 0.48,
      "hillshade-shadow-color": P.umber, "hillshade-highlight-color": P.cream,
      "hillshade-accent-color": P.bronze,
    }},
    // Mask shared ocean polygon edges with opaque water; only the landward half of the stroke remains.
    {id: "atlas-coastline", type: "line", source: "openfreemap", "source-layer": "water",
      paint: {"line-color": "#829fa7", "line-width": 2}},
    {id: "atlas-water", type: "fill", source: "openfreemap", "source-layer": "water",
      paint: {"fill-color": "#bfd3d8", "fill-opacity": 1}},
    {id: "atlas-rivers", type: "line", source: "openfreemap", "source-layer": "waterway",
      filter: ["==", "class", "river"],
      paint: {"line-color": "#98b5be", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.5, 12, 1.5]}},
    {id: "atlas-borders", type: "line", source: "openfreemap", "source-layer": "boundary",
      filter: ["all", ["==", "admin_level", 2], ["!=", "maritime", 1]],
      paint: {"line-color": P.umber, "line-opacity": 0.42, "line-width": 1, "line-dasharray": [4, 2]}},
  ]};
}

export function satelliteStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {
      ortho: {
        type: "raster",
        tiles: [
          viaRetry(`${IGN_RELAY}/wmts/ORTHOIMAGERY.ORTHOPHOTOS/{z}/{x}/{y}.jpg`),
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: `${IGN_ATTRIBUTION} (BD ORTHO®)`,
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": "#1d1f1a" } },
      {
        id: "ortho",
        type: "raster",
        source: "ortho",
        paint: {
          "raster-fade-duration": 250,
          // a touch more contrast; saturation untouched because parts of the
          // IGN mosaic are leaf-off imagery that is already grey
          "raster-contrast": 0.05,
          "raster-brightness-min": 0.03,
        },
      },
    ],
  };
}

const byGrade = (v: [number, number, number, number]): ExpressionSpecification => [
  "match",
  ["get", "g"],
  3,
  v[3],
  2,
  v[2],
  1,
  v[1],
  v[0],
];

const colorExpr = (c: { regional: string; village: string; premier: string; grand: string }): ExpressionSpecification => [
  "match",
  ["get", "g"],
  3,
  c.grand,
  2,
  c.premier,
  1,
  c.village,
  c.regional,
];

type Stops = [number, [number, number, number, number]][];

const zoomed = (stops: Stops): ExpressionSpecification =>
  ["interpolate", ["linear"], ["zoom"], ...stops.flatMap(([z, v]) => [z, byGrade(v)])] as unknown as ExpressionSpecification;

/**
 * Fill opacity by zoom and grade (regional, village, premier, grand).
 * Far out the villages read as a soft wash; premiers and grands fade in
 * around z10; close in the colour steps back so the vines show through.
 */
const FILL: Record<"satellite" | "plan", Stops> = {
  satellite: [
    [8, [0.32, 0.5, 0, 0]],
    [10.5, [0.22, 0.36, 0.48, 0.6]],
    // nested areas stack (village under premier under grand), so close in
    // each layer stays faint and the outlines carry the grade
    [13, [0.14, 0.22, 0.30, 0.38]],
    [15, [0.06, 0.08, 0.12, 0.16]],
    [17, [0.04, 0.05, 0.07, 0.09]],
  ],
  plan: [
    [8, [0.45, 0.68, 0, 0]],
    [10.5, [0.36, 0.55, 0.66, 0.78]],
    [14, [0.3, 0.45, 0.56, 0.68]],
    [17, [0.18, 0.3, 0.4, 0.5]],
  ],
};

export const NO_SELECTION = "__none__";

export type Analysis = "none" | "slope" | "aspect";

export interface Overlays {
  koreanLabels?: boolean;
  franceAvailable?: boolean;
  rhoneOutlines?: FeatureCollection;
  selectionGeometry?: SelectionGeometry;
  /** region and AVA files requested so far; the others stay empty */
  loadedSources?: LoadedSources;
  champagne?: ChampagneMapData;
  config?: RegionConfig;
  origin: string;
  selected: string | null;
  terrain: boolean;
  regions: FeatureCollection;
  analysis: Analysis;
  compare: string[];
  profile: FeatureCollection;
  pick: Pick;
  layers: LayerToggles;
  chateaux: FC;
  domaines: FC;
}

/** Highlight of a searched lieu-dit, Bordeaux appellation or château. */
export interface Pick {
  communes?: string[];
  geography?: string[];
  france?: string[];
  priorat?: string[];
  vineyard?: string[];
  champagne?: string[];
  crus?: string[];
  lieuxdits: string[];
  bordeaux: string[];
  rhone: string[];
  ava: string[];
  /** climats highlighted together (a domaine's vineyards, a history event) */
  climats: string[];
  point: FeatureCollection;
}

export const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
// Selection and hover overlays retain their full strength above the context wash.
export function fillScale(layers: LayerToggles, selected: string | null, pick: Pick) {
  const focused = selected || Object.values(pick).some(ids => Array.isArray(ids) && ids.length > 0);
  return layers.fillOpacity * (focused ? 0.52 : 1);
}

function scaleFill(layer: LayerSpecification): LayerSpecification {
  if (layer.type !== "fill" || layer.paint?.["fill-opacity"] === 0 || !classificationFills.has(layer.id)) return layer;
  return {...layer, paint: {...layer.paint,
    "fill-opacity": mapStops(layer.paint?.["fill-opacity"] ?? 1,
      value => ["*", value as number, ["number", ["global-state", "fillScale"]]]),
    "fill-opacity-transition": {duration: 160},
  }};
}

export const EMPTY_PICK: Pick = { lieuxdits: [], bordeaux: [], rhone: [], ava: [], climats: [], point: EMPTY_FC };

/** Filter matching any of the given climat ids. */
export const idsFilter = (ids: string[]): ExpressionSpecification => ["in", ["get", "id"], ["literal", ids.length ? ids : [NO_SELECTION]]];

export function climatSources(origin: string, elevation = FRANCE_ELEVATION) {
  const dem = (): SourceSpecification => ({
    type: "raster-dem",
    tiles: [elevation.tiles.startsWith("/") ? origin + elevation.tiles : elevation.tiles],
    tileSize: elevation.tileSize ?? 512,
    minzoom: 5,
    maxzoom: elevation.maxzoom ?? 13,
    encoding: elevation.encoding ?? "terrarium",
    bounds: elevation.bounds,
    attribution: elevation.attribution,
  });
  return {
    climats: {
      type: "vector",
      tiles: [`${origin}/tiles/climats/{z}/{x}/{y}.mvt`],
      // feature-state key for hover fills (see MapView setFillState)
      promoteId: "id",
      minzoom: 5,
      maxzoom: 14,
      bounds: DATA_BOUNDS,
      attribution:
        '<a href="https://www.inao.gouv.fr/" target="_blank" rel="noopener noreferrer">INAO</a> délimitation parcellaire (reference only)',
    },
    // Keep separate DEM sources for terrain and hillshade. MapLibre 6.14 loads a terrain source one zoom
    // lower (deltaZoom), so sharing it would coarsen the hillshade. The two request different tiles until
    // the source's maxzoom; past it the same URLs repeat and the browser cache answers (max-age=86400).
    terrain: dem(),
    hillshade: dem(),
  } satisfies Record<string, SourceSpecification>;
}

const VINEYARD_ATTRIBUTION = '<a href="https://www.agenziaentrate.gov.it/portale/download-massivo-cartografia-catastale">© Agenzia delle Entrate</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · <a href="https://ftp.itacyl.es/cartografia/05_SIGPAC/">ITACyL · SIGPAC 2025</a> · <a href="https://gis2.moval.es/doqpriorat/visor/">DOQ Priorat GIS · Moval</a> · <a href="https://gis.napacounty.gov/">Napa County · registered agricultural fields</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · <a href="https://maps.bcellars.com/">B Cellars vineyard map</a> · <a href="https://twomey.com/vineyards/">Twomey vineyard locations</a> · <a href="https://cristomvineyards.com/vineyards/">Cristom</a> · <a href="https://eolaamityhills.com/">Eola-Amity Hills</a> · <a href="https://ribbonridgeava.org/">Ribbon Ridge</a> · <a href="https://imagery.oregonexplorer.info/">Oregon OSIP</a> · <a href="https://www.istine.it/">Istine vineyard map</a> · <a href="https://castellodiama.com/en/our-vineyards">Castello di Ama vineyard map</a> · <a href="https://felsinawines.com/materia-prima/">Fèlsina vineyard map</a> · <a href="https://www.ricasoli.com/">Ricasoli vineyard markers</a> · <a href="https://www.regione.toscana.it/">Regione Toscana geographic references</a>';

export function overlaySources(o: Overlays): Record<string, SourceSpecification> {
  return {
    ...prioratSources(o.config?.priorat),
    // One anchor per AVA: polygon symbols repeat across clipped tiles in 2D and 3D.
    "ava-region-label": { type: "geojson", data: {
      type: "FeatureCollection", features: (o.config?.avaLabels ?? []).map(label => ({
        type: "Feature", properties: {id:label.id, region:o.config!.id, name:label.name, broad:label.broad},
        geometry: {type: "Point", coordinates:label.center},
      })),
    } },
    "us-vineyards": vineyardTileSource(VINEYARD_ATTRIBUTION, o.origin) ?? {type:"geojson", data:EMPTY_FC, attribution:VINEYARD_ATTRIBUTION},
    ...parcelSources(o.origin),
    "ava-region-fills": {type:"geojson",data:EMPTY_FC},
    // Filled with ava-region-fills from one download (see MapView).
    ava: { type:"geojson", data: EMPTY_FC, attribution: '<a href="https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer">TTB AVA Map Explorer</a> · <a href="https://github.com/UCDavisLibrary/ava">UC Davis AVA Project</a> · CC0 · reference boundaries' },
    ...climatSources(o.origin, o.config?.elevation),
    regions: { type: "geojson", data: o.regions },
    profile: { type: "geojson", data: o.profile },
    lieuxdits: {
      type: "vector",
      tiles: [`${o.origin}/tiles/lieuxdits/{z}/{x}/{y}.mvt`],
      minzoom: 11,
      maxzoom: 14,
      bounds: DATA_BOUNDS,
      attribution: "cadastre Etalab (lieux-dits)",
    },
    "rhone-lieuxdits": { type: "vector", tiles: [`${o.origin}/tiles/rhone-lieuxdits/{z}/{x}/{y}.mvt`], minzoom: 12, maxzoom: 14, bounds: [3.8,43.3,6.1,45.7], attribution: "cadastre Etalab (Licence Ouverte)" },
    rhone: {
      type: "vector", tiles: [`${o.origin}/tiles/rhone/{z}/{x}/{y}.mvt`],
      minzoom: 5, maxzoom: 14, bounds: [3.8,43.3,6.1,45.7],
      attribution: 'INAO · Inter Rhône (참고용)',
    },
    bordeaux: {
      type: "vector",
      tiles: [`${o.origin}/tiles/bordeaux/{z}/{x}/{y}.mvt`],
      minzoom: 5,
      maxzoom: 14,
      bounds: BORDEAUX_BOUNDS,
      attribution: '<a href="https://www.inao.gouv.fr/" target="_blank" rel="noopener noreferrer">INAO</a> (Gironde)',
    },
    // Filled in once the view reaches Bordeaux (see viewportSources).
    "bordeaux-appellations": {
      type: "geojson",
      data: EMPTY_FC,
      attribution: '<a href="https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao">INAO</a> · Licence Ouverte · simplified display polygons',
    },
    pick: { type: "geojson", data: o.pick.point },
    "rhone-outlines": {type:"geojson",data:o.rhoneOutlines??EMPTY_FC,attribution:"INAO · Licence Ouverte · exterior display lines"},
    "selection-area": {type:"geojson",data:o.selectionGeometry?.area??EMPTY_FC,tolerance:0},
    "selection-line": {type:"geojson",data:o.selectionGeometry?.line??EMPTY_FC,tolerance:0},
    ...extraSources(o.origin, o.chateaux, o.domaines),
    ...champagneSources(o.champagne),
    // slope.pmtiles / aspect.pmtiles, baked from the 5 m grid by `pipeline analysis` (same zooms and bounds there)
    ...Object.fromEntries(
      (["slope", "aspect"] as const).map((k) => [
        k,
        {
          type: "raster",
          tiles: [`${o.origin}/tiles/${k}/{z}/{x}/{y}.png`],
          tileSize: 256,
          minzoom: 10,
          maxzoom: 16,
          bounds: ANALYSIS_BOUNDS,
          attribution: `${IGN_ATTRIBUTION} (RGE ALTI®)`,
        } satisfies SourceSpecification,
      ]),
    ),
    wash: {
      type: "geojson",
      data: {
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]] },
      },
    },
  };
}

/** Layers drawn under the basemap's labels. */
function underLayers(base: Basemap, sel: string, o: Overlays): LayerSpecification[] {
  const sat = base === "satellite";
  const layers: LayerSpecification[] = [];
  if (base === "plan") {
    // mute the busy topographic base into a paper tone, then add relief
    // (imagery already carries its own shading)
    layers.push(
      { id: "paper-wash", type: "fill", source: "wash", paint: { "fill-color": P.ivory, "fill-opacity": 0.42 } },
      {
        id: "hillshade",
        type: "hillshade",
        source: "hillshade",
        paint: {
          "hillshade-method": "multidirectional",
          "hillshade-exaggeration": 0.45,
          "hillshade-shadow-color": P.umber,
          "hillshade-highlight-color": "#fffdf7",
          "hillshade-accent-color": P.umber,
        },
      },
    );
  }
  const gradesVis = o.layers.grades ? "visible" : "none";
  layers.push(...groundLayers(sat, o.layers));
  layers.push(
    {
      id: "aoc-fill",
      type: "fill",
      source: "climats",
      "source-layer": "aoc",
      layout: { "fill-sort-key": ["get", "s"], visibility: gradesVis },
      paint: {
        "fill-color": colorExpr(gradeColor),
        "fill-opacity": zoomed(FILL[sat ? "satellite" : "plan"]),
        "fill-opacity-transition": { duration: 300 },
        "fill-antialias": false,
      },
    },
    ...(["slope", "aspect"] as const).map(
      (k): LayerSpecification => ({
        id: `analysis-${k}`,
        type: "raster",
        source: k,
        minzoom: 10,
        layout: { visibility: o.analysis === k ? "visible" : "none" },
        paint: { "raster-opacity": 0.78, "raster-fade-duration": 200, "raster-resampling": "nearest" },
      }),
    ),
    // Hover fills keep a fixed filter and switch on through
    // feature-state: changing a fill layer's filter with 3D terrain on left
    // stale triangles of other polygons in the draped texture.
    {
      id: "aoc-hover-fill",
      type: "fill",
      source: "climats",
      "source-layer": "aoc",
      filter: [">=", ["get", "g"], 2], // 1er and grand cru: see MapView setHover
      paint: { "fill-color": sat ? P.cream : P.wine, "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], sat ? 0.22 : 0.14, 0] },
    },
    {
      id: "aoc-outline",
      type: "line",
      minzoom: OUTLINE_ZOOM,
      source: "climats",
      "source-layer": "outline",
      layout: { "line-join": "round", "line-cap": "round", "line-sort-key": ["get", "s"], visibility: gradesVis },
      paint: {
        "line-color": sat ? C.parcel : C.ink,
        "line-opacity": 0.85,
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.45, 16, 1.1],
      },
    },
    {
      id: "aoc-hover",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], NO_SELECTION],
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? C.hover : C.ink, "line-width": ["interpolate", ["linear"], ["get", "g"], 0, 0.8, 1, 1.1, 2, 1.6], "line-opacity": ["interpolate", ["linear"], ["get", "g"], 0, 0.5, 2, 0.85] },
    },
    {
      // climats picked for comparison: dashed white/ink ring
      id: "aoc-compare",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: idsFilter(o.compare),
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? "#ffffff" : "#1d3557", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.6, 16, 3], "line-dasharray": [2, 1.4] },
    },
    {
      id: "aoc-selected-glow",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], sel],
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": 4, "line-blur": 2, "line-opacity": 0.18 },
    },
    {
      id: "aoc-selected",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], sel],
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": C.selectedWidth },
    },
    ...areaLayers(sat, o.layers),
    ...champagneLayers(o.layers.grades, [...o.pick.champagne??[], ...o.pick.crus??[]], sat, o.layers.crus).filter(l=>l.type!=="symbol"),
    ...pickLayers(sat, o.pick),
    ...buildingLayers(sat, base !== "atlas"),
  );
  return layers;
}

/** Highlight of a searched lieu-dit, Bordeaux appellation or château. */
function pickLayers(sat: boolean, p: Pick): LayerSpecification[] {
  return [
    {
      id: "ld-pick",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "lieuxdits",
      "source-layer": "ld_line",
      filter: idsFilter(p.lieuxdits),
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? P.cream : "#2b0d16", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.2, 16, 2.6], "line-dasharray": [3, 1.5] },
    },
    {
      id: "rh-ld-pick",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "rhone-lieuxdits",
      "source-layer": "rh_ld",
      filter: idsFilter(p.rhone),
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": C.selectedWidth },
    },
    {
      id: "rh-pick",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "rhone-outlines",
      filter: idsFilter(p.rhone),
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": C.selectedWidth },
    },
    {
      id: "bx-pick",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "bordeaux",
      "source-layer": "bx_line",
      filter: idsFilter(p.bordeaux),
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": C.selectedWidth },
    },
    {
      id: "climat-pick",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: idsFilter(p.climats),
      layout: { "line-join": "round" },
      paint: { "line-color": C.selected, "line-width": C.selectedWidth },
    },
    {
      id: "pick-label", type:"symbol",source:"pick",
      filter:["has","name"],
      layout:{"text-field":["get","name"],"text-max-width":["step",["zoom"],0,OUTLINE_ZOOM,10],"text-font":[TYPE.semibold],"text-size":15,"text-offset":[0,1.1],"text-anchor":"top","text-allow-overlap":true},
      paint:{"text-color":sat?C.text:C.ink,"text-halo-color":sat?C.halo:"#fff","text-halo-width":2},
    },
    {
      id: "pick-point",
      type: "circle",
      source: "pick",
      paint: {
        "circle-radius": ["case", ["==", ["get", "highlighted"], false], 6, 9],
        "circle-color": P.shale,
        "circle-stroke-color": ["case", ["==", ["get", "highlighted"], false], "#fff", C.selected],
        "circle-stroke-width": 3,
      },
    },
  ];
}

/** Labels drawn above everything, then the profile line on top. */
function labelLayers(base: Basemap): LayerSpecification[] {
  const sat = base === "satellite";
  const halo = sat ? "rgba(18,14,12,0.88)" : "rgba(255,252,245,0.96)";
  const ink = sat ? C.text : C.ink;
  return [
    {
      id: "region-label",
      type: "symbol",
      source: "regions",
      filter: ["!", ["has", "regionId"]],
      maxzoom: 9.8,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 7, 13, 10, 17],
        "text-letter-spacing": 0.12,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": sat ? "#ffe9c2" : P.wine,
        "text-halo-color": halo,
        "text-halo-width": 1.8,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], 9.2, 1, 9.8, 0],
      },
    },
    {
      id: "region-origin-label", type: "symbol", source: "regions",
      filter: ["all", ["has", "regionId"], ["any", ["has", "designation"], ["<", ["zoom"], REGION_NAMES_END]]],
      minzoom: 3, // The United States overview, coast to coast, opens at z3.8 on a desktop.
      maxzoom: 15,
      layout: {"text-field":["step",["zoom"],["get","name"],OUTLINE_ZOOM,["format",["get","name"],{},"\n",{},["get","designation"],{"font-scale":0.6}]],"text-font":[TYPE.semibold],"text-size":TYPE.overviewSize,
        "text-anchor":["step",["zoom"],["get","anchor"],REGION_NAMES_END,"center"],
        "text-radial-offset":["step",["zoom"],0.45,REGION_NAMES_END,0],
        "text-padding":["step",["zoom"],1,REGION_NAMES_END,16]},
      paint: {"text-color":ink,"text-halo-color":halo,"text-halo-width":2},
    },
    {
      // villages: small caps-like, spaced, the backbone of the map
      id: "village-label",
      type: "symbol",
      source: "climats",
      "source-layer": "label",
      minzoom: 9.5,
      filter: ["==", ["get", "g"], 1],
      layout: {
        "text-field": ["upcase", ["get", "n"]],
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 9, 10, 12, 13, 15, 15],
        "text-letter-spacing": 0.09,
        "text-max-width": 9,
        "symbol-sort-key": 0,
      },
      paint: {
        "text-color": sat ? "#ffe2a8" : "#6b3d10",
        "text-halo-color": halo,
        "text-halo-width": 1.6,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], 13.5, 1, 15, 0.55],
      },
    },
    {
      id: "aoc-label",
      type: "symbol",
      source: "climats",
      "source-layer": "label",
      filter: ["!=", ["get", "g"], 1],
      layout: {
        // regional denominations (Hautes Côtes…) only once zoomed in
        "text-field": ["step", ["zoom"], ["case", ["==", ["get", "g"], 0], "", ["get", "n"]], 11, ["get", "n"]],
        "text-font": [
          "match",
          ["get", "g"],
          3,
          ["literal", [TYPE.bold]],
          2,
          ["literal", [TYPE.italic]],
          ["literal", [TYPE.regular]],
        ],
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, ["match", ["get", "g"], 3, 11.5, 10], 16, ["match", ["get", "g"], 3, 17, 2, 14, 12]],
        "text-max-width": ["step", ["zoom"], 0, OUTLINE_ZOOM, 7],
        "symbol-sort-key": ["-", 10, ["get", "g"]],
        "text-padding": 3,
      },
      paint: { "text-color": ink, "text-halo-color": halo, "text-halo-width": 1.4, "text-halo-blur": TYPE.blur },
    },
  ];
}

/** The profile line (drawn or being drawn), its ends and the hover marker. */
function profileLayers(): LayerSpecification[] {
  return [
    {
      id: "profile-casing",
      type: "line",
      source: "profile",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-cap": "round" },
      paint: { "line-color": P.wine, "line-width": 6, "line-opacity": 0.55 },
    },
    {
      id: "profile-line",
      type: "line",
      source: "profile",
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["!", ["to-boolean", ["get", "draft"]]]],
      layout: { "line-cap": "round" },
      paint: { "line-color": P.ivory, "line-width": 2.5 },
    },
    {
      id: "profile-draft",
      type: "line",
      source: "profile",
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["to-boolean", ["get", "draft"]]],
      paint: { "line-color": P.ochre, "line-width": 2.5, "line-dasharray": [2, 1.5] },
    },
    {
      id: "profile-points",
      type: "circle",
      source: "profile",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": ["case", ["to-boolean", ["get", "hover"]], 7, 5],
        "circle-color": ["case", ["to-boolean", ["get", "hover"]], P.ochre, P.ivory],
        "circle-stroke-color": P.wine,
        "circle-stroke-width": 2,
        "circle-pitch-alignment": "map",
      },
    },
  ];
}

export function sky(base: Basemap): SkySpecification {
  return {
    "sky-color": base === "atlas" ? "#d6d1c5" : base === "satellite" ? "#9fbfdc" : "#c9dbe9",
    "horizon-color": "#f2e8d8",
    "fog-color": "#ece3d3",
    "sky-horizon-blend": 0.6,
    "horizon-fog-blend": 0.6,
    "fog-ground-blend": 0.55,
    "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 7, 0.8, 13, 0.25],
  };
}

/**
 * Routes a basemap source's IGN tiles through our relay and the retrying
 * protocol. Its TileJSON `url` would win over `tiles`, so it is dropped;
 * PLAN.IGN's metadata gives zooms 0-18.
 */
function retryTiles(s: SourceSpecification): SourceSpecification {
  if (!("tiles" in s) || !s.tiles?.length || !s.tiles.every((t) => t.startsWith(IGN))) return s;
  const { url: _url, ...rest } = s as SourceSpecification & { url?: string };
  void _url;
  return { ...rest, tiles: s.tiles.map((t) => viaRetry(toRelay(t))), maxzoom: ("maxzoom" in s && s.maxzoom) || 18 } as SourceSpecification;
}

/**
 * Adds the climat overlays to a basemap style: shading and fills go below
 * the basemap's own labels, our labels on top.
 */
export function compose(baseStyle: StyleSpecification, base: Basemap, o: Overlays): StyleSpecification {
  const sel = o.selected ?? NO_SELECTION;
  const overview = base === "satellite" ? overviewSatellite() : {sources:{},layers:[]};
  const regions = REGION_LIST.filter(r => !r.boundary?.byOrigin);
  const multiOrigin = REGION_LIST.filter(r => r.boundary?.byOrigin);
  const boundaries = regionBoundaries(regions,o.layers.grades,[],base === "satellite");
  const geography = geographicalBoundaries(regions,o.layers.grades,o.pick.geography,base === "satellite");
  const origins = regionBoundaries(multiOrigin,o.layers.grades,o.pick.geography,base === "satellite");
  const subzones = geographicalBoundaries(multiOrigin,o.layers.grades,o.pick.geography,base === "satellite");
  const geology: Record<string, SourceSpecification> = {};
  for (const g of GEOLOGY_LAYERS) {
    geology[g.id] = {type:"geojson", attribution:g.attribution,
      data:o.layers.soil ? g.url : {type:"FeatureCollection",features:[]}};
  }
  const empty = {sources:{}, layers:[]};
  const plans = base === "atlas" ? empty : regionalBackgrounds(REGION_LIST, base);
  const spain = base === "atlas" ? empty : spainBasemap(base);
  const priorat = base !== "atlas" && o.config?.priorat ? prioratBasemap(base) : empty;
  const context = regionalContext(REGION_LIST, base === "satellite");
  const terroir = terroirLayers(REGION_LIST, o.layers.terroir);
  const france = franceStyle(!!o.franceAvailable, o.layers.grades, o.pick.france ?? [], base);
  const detailLayer = (layer: LayerSpecification): LayerSpecification => base === "satellite" && layer.type === "raster" ? {...layer,minzoom:Math.max(10,layer.minzoom??0),paint:{...layer.paint,...(layer.id === "ortho" ? {} : {"raster-saturation": -0.18}),"raster-opacity":DETAIL_OPACITY}} : layer;
  const baseSources = Object.fromEntries(
    Object.entries(baseStyle.sources).map(([k, source]) => {
      // The relay's per-region coverage mask keeps the gaps in this bbox inert.
      const bounds = o.franceAvailable ? expandedIGNBounds : [-4.5,42.3,6.3,50] as const;
      const s = base !== "atlas" && o.config?.basemapProvider !== "usgs" && (source.type === "raster" || source.type === "vector") ? {...source,bounds:[...bounds] as [number,number,number,number]} : source;
      return [
      k,
      retryTiles(base === "plan" && !("attribution" in s && s.attribution) ? ({ ...s, attribution: `${IGN_ATTRIBUTION} (Plan IGN)` } as SourceSpecification) : s),
    ]; }),
  ) as Record<string, SourceSpecification>;
  const sources = overlaySources(o);
  // 3D building footprints are a separate PLAN.IGN dependency.
  if (base === "atlas") delete sources.bati;
  // Shared French layers stay inert outside their bounds; do not show their
  // credits on a US map (nor TTB credits on a French map).
  const us = o.config?.basemapProvider === "usgs";
  for (const [id, source] of Object.entries(sources)) {
    if ((us && !["openfreemap", "priorat", "priorat-labels", "priorat-paratges", "priorat-paratges-labels", "priorat-classified", "priorat-classified-labels", "priorat-limits", "priorat-exclusion_zone", "ava", "us-vineyards", ...PARCEL_SOURCE_IDS, "domaines", ...(o.config?.elevation ? ["terrain", "hillshade"] : [])].includes(id)) || (!us && id === "ava")) {
      if ("attribution" in source) delete source.attribution;
    }
  }
  const firstSymbol = baseStyle.layers.findIndex((l) => l.type === "symbol");
  const split = firstSymbol < 0 ? baseStyle.layers.length : firstSymbol;
  return {
    ...baseStyle,
    state: {...baseStyle.state, fillScale: {default: fillScale(o.layers, o.selected, o.pick)}},
    ...(typeof baseStyle.sprite === "string" ? { sprite: toRelay(baseStyle.sprite) } : {}),
    // self-hosted Source Sans Pro glyphs (public/fonts) for every basemap
    glyphs: `${o.origin}/fonts/{fontstack}/{range}.pbf`,
    // MapLibre never retries a failed tile: every same-origin tile source goes through the retrying protocol.
    sources: retrySameOriginSources(deferSources({ ...overview.sources, ...baseSources, ...sources, ...plans.sources, ...geology, ...context.sources, ...spain.sources, ...boundaries.sources, ...geography.sources, ...origins.sources, ...subzones.sources, ...terroir.sources, ...france.sources, ...priorat.sources } as Record<string, SourceSpecification & { tiles?: string[] }>, o.loadedSources), o.origin) as Record<string, SourceSpecification>,
    layers: [
      ...baseStyle.layers.slice(0, split).filter(l=>l.type==="background"),
      ...overview.layers,
      ...plans.layers.filter(l=>WORLD_BACKGROUNDS.includes(l.id)).map(detailLayer),
      ...baseStyle.layers.slice(0, split).filter(l=>l.type!=="background").map(detailLayer),
      ...spain.layers.map(detailLayer),
      ...plans.layers.filter(l=>!WORLD_BACKGROUNDS.includes(l.id)).map(detailLayer),
      ...priorat.layers.map(detailLayer),
      ...context.layers.filter(l=>l.type==="fill"),
      ...GEOLOGY_LAYERS.map(g => ({
        id:g.id, source:g.id, type:"fill" as const, minzoom:10,
        layout:{visibility:o.layers.soil ? "visible" as const : "none" as const},
        paint:{
          "fill-color":["match",["get","group"], ...g.legend.items.flatMap(([color,label])=>[label,color]), P.dust] as unknown as ExpressionSpecification,
          "fill-opacity":o.layers.soilOpacity, "fill-antialias":false,
        },
      })),
      ...boundaries.layers.filter(l=>!l.id.endsWith("-boundary-outline")),
      ...geography.layers,
      ...france.layers.filter(l=>l.type!=="symbol"),
      ...boundaries.layers.filter(l=>l.id.endsWith("-boundary-outline")),
      ...prioratLayers(o.layers.grades,o.pick.priorat ?? [],base,!!o.config?.priorat?.rasters?.length).filter(l=>!l.id.startsWith("priorat-classified")),
      ...underLayers(base, sel, o),
      // Keep reference dashes above shaded relief, with parent names above subzones.
      ...origins.layers.filter(l => l.type === "fill"),
      ...terroir.layers.filter(l => l.type === "line"),
      ...subzones.layers,
      ...origins.layers.filter(l => l.type !== "fill"),
      ...terroir.layers.filter(l => l.type !== "line"),
      ...baseStyle.layers.slice(split),
      ...context.layers.filter(l=>l.type!=="fill"),
      ...labelLayers(base).filter(l=>l.id!=="region-origin-label"),
      ...extraLabelLayers(base === "satellite", o.layers, o.koreanLabels).filter(l=>!l.id.startsWith("domaine-")),
      ...champagneLayers(o.layers.grades, [...o.pick.champagne??[], ...o.pick.crus??[]], base === "satellite", o.layers.crus).filter(l=>l.type==="symbol"),
      ...avaLayers(o.config, o.layers.grades, o.pick.ava, base),
      ...parcelLayers(o.layers.parcels, base),
      ...vineyardLayers(o.layers.vineyards, o.pick.vineyard ?? [], base),
      ...prioratLayers(o.layers.grades,o.pick.priorat ?? [],base).filter(l=>l.id.startsWith("priorat-classified")),
      ...extraLabelLayers(base === "satellite", o.layers).filter(l=>l.id.startsWith("domaine-")),
      // Keep navigation-scale origin names readable above denser local labels.
      ...labelLayers(base).filter(l=>l.id==="region-origin-label"),
      ...france.layers.filter(l=>l.type==="symbol"),
      {id:"selection-fill",type:"fill" as const,source:"selection-area",paint:{"fill-color":C.selected,"fill-opacity":0.22}},
      {id:"selection-outline-casing",minzoom:OUTLINE_ZOOM,type:"line" as const,source:"selection-line",paint:{"line-color":base === "satellite" ? P.charcoal : P.ivory,"line-width":6,"line-opacity":0.7}},
      {id:"selection-outline",minzoom:OUTLINE_ZOOM,type:"line" as const,source:"selection-line",paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
      ...profileLayers(),
    ].flatMap(layer => withCasing(layer, base === "satellite"))
      .map(layer => labelStyle(scaleFill(layer), base === "satellite"))
      .sort((a, b) => Number(!DRAPED_LAYER_TYPES.has(a.type)) - Number(!DRAPED_LAYER_TYPES.has(b.type))),
    sky: sky(base),
    terrain: o.terrain ? { source: "terrain", exaggeration: TERRAIN_EXAGGERATION } : undefined,
  };
}

export function usgsStyle(base: Basemap): StyleSpecification {
 if (base === "atlas") return atlasStyle();
 const service = base === "satellite" ? "us-imagery" : "us-topo";
 return {version:8, sources:{usgs:{type:"raster",tiles:[`/ign/maps/${service}/{z}/{x}/{y}`],tileSize:256,maxzoom:16,bounds:[-126,24,-66,50],
 attribution:'<a href="https://www.usgs.gov/the-national-map-data-delivery">USGS The National Map / USDA NAIP</a>'}},
 layers:[{id:"usgs-base",type:"raster",source:"usgs"}]};
}
export function avaLayers(_config: RegionConfig | undefined, shown: boolean, picked: string[], base: Basemap = "satellite"): LayerSpecification[] {
 const sat = base === "satellite";
 const broad: ExpressionSpecification = ["boolean", ["get", "broad"], false];
 const visibility = shown ? "visible" : "none";
 // Primary region comes from the source data, never the selected navigation tab.
 const color = ["match", ["get", "region"], ...AVA_REGIONS.flatMap(r => [r.id, r.avaColor!]), P.stone] as unknown as ExpressionSpecification;
 const line: ExpressionSpecification = sat ? ["interpolate", ["linear"], 0.5, 0, color, 1, P.cream] : color;
 const boundaryColor = sat ? ["match", ["get", "region"], ...AVA_REGIONS.filter(r => r.avaBoundaryColor).flatMap(r => [r.id, r.avaBoundaryColor!]), line] as unknown as ExpressionSpecification : line;
 const widthBoost: ExpressionSpecification | number = sat ? ["match", ["get", "region"], ...AVA_REGIONS.filter(r => r.avaBoundaryWidthBoost).flatMap(r => [r.id, r.avaBoundaryWidthBoost!]), 0] as unknown as ExpressionSpecification : 0;
 const halo = sat ? C.halo : P.ivory;
 // Containing AVAs (broad) are outline only. Leaves keep a crisp stroke; parents thin out and fade as the zoom increases.
 // line-sort-key draws the leaf stroke above a parent that shares an edge.
 const above: ExpressionSpecification = ["case", broad, 0, 1];
 const leafW = (w: number): ExpressionSpecification => ["+", w, widthBoost];
 return [
  // Dissolved leaf coverage, one wash per region. Parents are not in this source.
  {id:"ava-region-fill",type:"fill",source:"ava-region-fills",layout:{visibility},paint:{"fill-color":color,"fill-opacity":["interpolate",["linear"],["zoom"],8,overviewOpacity(sat),9,.42,13,.25,17,.1]}},
  // Every original polygon stays a transparent hit target, including parents outside any leaf.
  {id:"ava-fill",type:"fill",source:"ava",layout:{visibility,"fill-sort-key":["get","s"]},paint:{"fill-opacity":0}},
  {id:"ava-outline-casing",type:"line",source:"ava",minzoom:OUTLINE_ZOOM,layout:{visibility,"line-sort-key":above},paint:{"line-color":sat?P.charcoal:halo,"line-width":["interpolate",["linear"],["zoom"],7,["case",broad,1.1,2.2],10,["case",broad,.45,2.4],14,["case",broad,0,2.4]],"line-opacity":["interpolate",["linear"],["zoom"],7,["case",broad,.2,.38],10,["case",broad,.08,.38],14,["case",broad,0,.32]]}},
  {id:"ava-outline",type:"line",source:"ava",minzoom:OUTLINE_ZOOM,layout:{visibility,"line-sort-key":above},paint:{"line-color":boundaryColor,"line-width":["interpolate",["linear"],["zoom"],7,["case",broad,.9,leafW(1.2)],10,["case",broad,.55,leafW(1.4)],13,["case",broad,.3,leafW(1.55)],16,["case",broad,.12,leafW(1.6)]],"line-opacity":["interpolate",["linear"],["zoom"],7,["case",broad,.5,.95],10,["case",broad,.28,.95],13,["case",broad,.1,.92],16,["case",broad,.04,.9]]}},
  {id:"ava-label",type:"symbol",source:"ava-region-label",filter:["!",broad],minzoom:8,layout:{visibility,"text-field":["get","name"],"text-font":[TYPE.semibold],"text-size":14,"text-padding":10},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":halo,"text-halo-width":1.5}},
  {id:"ava-parent-label",type:"symbol",source:"ava-region-label",filter:broad,minzoom:REGION_NAMES_END,maxzoom:10.5,layout:{visibility,"text-field":["get","name"],"text-font":[TYPE.semibold],"text-size":16,"text-padding":12},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":halo,"text-halo-width":1.5}},
  {id:"ava-selected-label",type:"symbol",source:"ava-region-label",filter:idsFilter(picked),minzoom:REGION_NAMES_END,layout:{visibility,"text-field":["get","name"],"text-max-width":["step",["zoom"],0,OUTLINE_ZOOM,10],"text-font":[TYPE.semibold],"text-size":16,"text-padding":12},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":halo,"text-halo-width":1.5}},
  {id:"ava-pick",minzoom:OUTLINE_ZOOM,type:"line",source:"ava",layout:{visibility},filter:idsFilter(picked),paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
  {id:"ava-hover",minzoom:OUTLINE_ZOOM,type:"line",source:"ava",layout:{visibility},filter:idsFilter([]),paint:{"line-color":sat?C.hover:C.ink,"line-width":C.hoverWidth}},
 ];
}

export function vineyardLayers(shown:boolean, picked:string[], base:Basemap):LayerSpecification[] {
 const layout={visibility:shown ? "visible" as const : "none" as const};
 const polygon:FilterSpecification=["!=",["geometry-type"],"Point"];
 const detailZoom:ExpressionSpecification=["match",["get","region"],...REGION_LIST.filter(r=>r.detailZoom).flatMap(r=>[r.id,r.detailZoom!+1]),12] as unknown as ExpressionSpecification;
 const visiblePolygon:FilterSpecification=["all",polygon,[">=",["zoom"],["max",["coalesce",["get","min_display_zoom"],12],detailZoom]]];
 const pointVisibility:FilterSpecification=["any",["==",["get","location_method"],"area-estimate"],[">=",["zoom"],detailZoom]];
 const color=base==="satellite" ? C.parcel : C.ink;
 const source={source:"us-vineyards",...vineyardSourceLayer()};
 return [
  {id:"vineyard-fill",type:"fill",...source,minzoom:12,filter:visiblePolygon,layout,paint:{"fill-color":color,"fill-opacity":0.05}},
  {id:"vineyard-line",type:"line",...source,minzoom:12,filter:visiblePolygon,layout,paint:{"line-color":color,"line-width":["interpolate",["linear"],["zoom"],12,0.5,17,1.4],"line-dasharray":["case",["==",["get","location_method"],"map-registration"],["literal",[3,2]],["literal",[1,0]]]}},
  // Unconfirmed candidate areas use an open circle. A leading "?" in the name read as a missing glyph; Source Sans Pro does include ≈ (U+2248) for registered estimates.
  {id:"vineyard-dot",type:"circle",...source,minzoom:9,filter:["all",["==",["get","location_kind"],"point"],pointVisibility],layout,paint:{"circle-radius":["case",["==",["get","location_method"],"area-estimate"],5.5,4],"circle-color":color,"circle-opacity":["case",["==",["get","location_method"],"area-estimate"],0,1],"circle-stroke-color":["case",["==",["get","location_method"],"area-estimate"],color,base==="satellite"?P.charcoal:"#fff"],"circle-stroke-width":["case",["==",["get","location_method"],"area-estimate"],1.75,1.5]}},
  {id:"vineyard-label",type:"symbol",...source,minzoom:9,filter:["all",["==",["geometry-type"],"Point"],pointVisibility],layout:{...layout,"text-field":["concat",["case",["in",["get","location_method"],["literal",["map-registration","google-maps"]]],"≈ ",""],["coalesce",["get","catalog_name"],["get","name"]],["case",["!=",["coalesce",["get","location_label"],""],""],["concat"," · ",["get","location_label"]],""]],"text-max-width":["step",["zoom"],0,OUTLINE_ZOOM,10],"text-font":[TYPE.semibold],"text-size":13,"text-padding":12,"text-offset":[0,0.7],"text-anchor":"top"},paint:{"text-color":base==="satellite"?"#fff":P.umber,"text-halo-color":base==="satellite"?P.charcoal:"#fff","text-halo-width":2}},
  {id:"vineyard-pick",minzoom:OUTLINE_ZOOM,type:"line" as const,source:"selection-line",layout:{visibility:"visible"},filter:["all",polygon,vineyardPickFilter(picked)],paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
  {id:"vineyard-point-pick",type:"circle",source:"selection-area",layout:{visibility:"visible"},filter:["all",["==",["get","location_kind"],"point"],vineyardPickFilter(picked)],paint:{"circle-radius":7,"circle-color":"transparent","circle-stroke-color":C.selected,"circle-stroke-width":C.selectedWidth}},
 ];
}

export function vineyardPickFilter(picked:string[]):ExpressionSpecification {
 return ["any",["in",["get","id"],["literal",picked]],["in",["coalesce",["get","catalog_id"],""],["literal",picked]]];
}
