import { champagneSources, champagneLayers, type ChampagneMapData } from "./champagneLayers";
import { REGIONS, type RegionConfig } from "../regions";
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
import { areaLayers, buildingLayers, extraLabelLayers, extraSources, groundLayers, type LayerToggles } from "./extraLayers";
import { IGN_RELAY, viaRetry } from "./retry";

export type Basemap = "satellite" | "plan";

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
export const MAX_BOUNDS: [number, number, number, number] = [-125, 37, 6.1, 49.7]; // French and US wine regions
/** Extent of our own tiles; requests outside are skipped. */
export const ELEVATION_BOUNDS: [number, number, number, number] = [3.25, 43.3, 6.1, 48.04];
export const DATA_BOUNDS: [number, number, number, number] = [3.25, 46.19, 5.09, 48.04];
export const BORDEAUX_BOUNDS: [number, number, number, number] = [-1.27, 44.19, 0.32, 45.58];

export const TERRAIN_EXAGGERATION = 1.6;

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

/** Outlines over imagery need lighter tints of the grade colours. */
const satelliteLine = { regional: "#efe2bf", village: "#ffcf86", premier: "#ff9a7e", grand: "#ff7aa0" };

type Stops = [number, [number, number, number, number]][];

const zoomed = (stops: Stops): ExpressionSpecification =>
  ["interpolate", ["linear"], ["zoom"], ...stops.flatMap(([z, v]) => [z, byGrade(v)])] as unknown as ExpressionSpecification;

/**
 * Fill opacity by zoom and grade (regional, village, premier, grand).
 * Far out the villages read as a soft wash; premiers and grands fade in
 * around z10; close in the colour steps back so the vines show through.
 */
const FILL: Record<Basemap, Stops> = {
  // regional areas drape a veil over the imagery: only a wash far out,
  // outlines when zoomed in
  satellite: [
    [8, [0.3, 0.5, 0, 0]],
    [10.5, [0, 0.36, 0.48, 0.6]],
    // nested areas stack (village under premier under grand), so close in
    // each layer stays faint and the outlines carry the grade
    [13, [0, 0.2, 0.28, 0.36]],
    [15, [0, 0.06, 0.1, 0.14]],
    [17, [0, 0.03, 0.05, 0.07]],
  ],
  plan: [
    [8, [0.45, 0.68, 0, 0]],
    [10.5, [0.36, 0.55, 0.66, 0.78]],
    [14, [0.3, 0.45, 0.56, 0.68]],
    [17, [0.18, 0.3, 0.4, 0.5]],
  ],
};

const LINE_OPACITY: Stops = [
  [9, [0, 0.5, 0, 0]],
  [10.5, [0.3, 0.7, 0.5, 0.7]],
  [12, [0.5, 0.8, 0.85, 0.95]],
];

export const NO_SELECTION = "__none__";

export type Analysis = "none" | "slope" | "aspect";

export interface Overlays {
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
  vineyard?: string[];
  champagne?: string[];
  lieuxdits: string[];
  bordeaux: string[];
  rhone: string[];
  ava: string[];
  /** climats highlighted together (a domaine's vineyards, a history event) */
  climats: string[];
  point: FeatureCollection;
}

export const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };
export const EMPTY_PICK: Pick = { lieuxdits: [], bordeaux: [], rhone: [], ava: [], climats: [], point: EMPTY_FC };

/** Filter matching any of the given climat ids. */
export const idsFilter = (ids: string[]): FilterSpecification => ["in", ["get", "id"], ["literal", ids.length ? ids : [NO_SELECTION]]];

export function overlaySources(o: Overlays): Record<string, SourceSpecification> {
  const dem = (): SourceSpecification => ({
    type: "raster-dem",
    tiles: [o.config?.elevation ? `${o.origin}${o.config.elevation.tiles}` : `${o.origin}/tiles/terrain/{z}/{x}/{y}.png`],
    tileSize: 512,
    minzoom: 5,
    maxzoom: 13,
    encoding: "terrarium",
    bounds: o.config?.elevation?.bounds ?? ELEVATION_BOUNDS,
    attribution: o.config?.elevation ? '<a href="https://www.usgs.gov/3d-elevation-program">USGS 3DEP</a> · ~10 m · public domain · resampled' : `${IGN_ATTRIBUTION} (RGE ALTI®)${o.config?.canopy ? ' · <a href="https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd">IGN LiDAR HD · Licence Ouverte 2.0</a>' : ""}`,
  });
  return {
    // One anchor per AVA: polygon symbols repeat across clipped tiles in 2D and 3D.
    "ava-region-label": { type: "geojson", data: {
      type: "FeatureCollection", features: (o.config?.avaLabels ?? []).map(label => ({
        type: "Feature", properties: {id:label.id, region:o.config!.id, name:label.name},
        geometry: {type: "Point", coordinates:label.center},
      })),
    } },
    "us-vineyards": {type:"geojson", data:o.config?.vineyardData ? `${o.origin}/api/us-vineyards/${o.config.id}` : EMPTY_FC,
      attribution:o.config?.vineyardAttribution ?? ""},
    ava: { type:"geojson", data: `${o.origin}/api/avas/geojson`, attribution: '<a href="https://www.ttb.gov/regulated-commodities/beverage-alcohol/wine/ava-map-explorer">TTB AVA Map Explorer</a> · CC0 · reference boundaries' },
    climats: {
      type: "vector",
      tiles: [`${o.origin}/tiles/climats/{z}/{x}/{y}.mvt`],
      // feature-state keys (hover / selected fills; see MapView setFillState)
      promoteId: "id",
      minzoom: 5,
      maxzoom: 14,
      bounds: DATA_BOUNDS,
      attribution:
        '<a href="https://www.inao.gouv.fr/" target="_blank" rel="noopener noreferrer">INAO</a> délimitation parcellaire (reference only)',
    },
    // separate DEM sources for terrain and hillshade, as MapLibre recommends
    terrain: dem(),
    hillshade: dem(),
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
    pick: { type: "geojson", data: o.pick.point },
    ...extraSources(o.origin, o.chateaux, o.domaines),
    ...champagneSources(o.champagne),
    // slope / aspect computed by the server from the 5 m grid
    ...Object.fromEntries(
      (["slope", "aspect"] as const).map((k) => [
        k,
        {
          type: "raster",
          tiles: [`${o.origin}/tiles/${k}/{z}/{x}/{y}.png`],
          tileSize: 256,
          minzoom: 10,
          maxzoom: 16,
          bounds: ELEVATION_BOUNDS,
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
  if (!sat) {
    // mute the busy topographic base into a paper tone, then add relief
    // (imagery already carries its own shading)
    layers.push(
      { id: "paper-wash", type: "fill", source: "wash", paint: { "fill-color": "#f7f1e6", "fill-opacity": 0.42 } },
      {
        id: "hillshade",
        type: "hillshade",
        source: "hillshade",
        paint: {
          "hillshade-method": "multidirectional",
          "hillshade-exaggeration": 0.45,
          "hillshade-shadow-color": "#5b4a3a",
          "hillshade-highlight-color": "#fffdf7",
          "hillshade-accent-color": "#6d5a46",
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
        "fill-opacity": zoomed(FILL[base]),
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
    // Hover and selected fills keep a fixed filter and switch on through
    // feature-state: changing a fill layer's filter with 3D terrain on left
    // stale triangles of other polygons in the draped texture.
    {
      id: "aoc-hover-fill",
      type: "fill",
      source: "climats",
      "source-layer": "aoc",
      filter: [">=", ["get", "g"], 2], // 1er and grand cru: see MapView setHover
      paint: { "fill-color": sat ? "#fff4dc" : "#7a1631", "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], sat ? 0.22 : 0.14, 0] },
    },
    {
      id: "aoc-selected-fill",
      type: "fill",
      source: "climats",
      "source-layer": "aoc",
      paint: { "fill-color": "#ffe9a8", "fill-opacity": ["case", ["boolean", ["feature-state", "selected"], false], sat ? 0.14 : 0.4, 0] },
    },
    {
      id: "aoc-outline",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      layout: { "line-join": "round", "line-cap": "round", "line-sort-key": ["get", "s"], visibility: gradesVis },
      paint: {
        "line-color": colorExpr(sat ? satelliteLine : gradeColor),
        "line-opacity": zoomed(LINE_OPACITY),
        "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 9, ["*", 0.35, ["+", 1, ["get", "g"]]], 16, ["*", 0.9, ["+", 1, ["get", "g"]]]],
      },
    },
    {
      id: "aoc-hover",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], NO_SELECTION],
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? "#ffffff" : "#2b0d16", "line-width": ["interpolate", ["linear"], ["get", "g"], 0, 0.8, 1, 1.1, 2, 1.6], "line-opacity": ["interpolate", ["linear"], ["get", "g"], 0, 0.5, 2, 0.85] },
    },
    {
      // climats picked for comparison: dashed white/ink ring
      id: "aoc-compare",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: idsFilter(o.compare),
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? "#ffffff" : "#1d3557", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.6, 16, 3], "line-dasharray": [2, 1.4] },
    },
    {
      id: "aoc-selected-glow",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], sel],
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 16, 14], "line-blur": 6, "line-opacity": 0.55 },
    },
    {
      id: "aoc-selected",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: ["==", ["get", "id"], sel],
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.8, 16, 3.5] },
    },
    ...areaLayers(sat, o.layers),
    ...champagneLayers(o.layers.grades, o.pick.champagne, sat).filter(l=>l.type!=="symbol"),
    ...pickLayers(sat, o.pick),
    ...buildingLayers(sat),
  );
  return layers;
}

/** Highlight of a searched lieu-dit, Bordeaux appellation or château. */
function pickLayers(sat: boolean, p: Pick): LayerSpecification[] {
  return [
    {
      id: "ld-pick-fill",
      type: "fill",
      source: "lieuxdits",
      "source-layer": "ld",
      filter: idsFilter(p.lieuxdits),
      paint: { "fill-color": "#ffe9a8", "fill-opacity": sat ? 0.18 : 0.35 },
    },
    {
      id: "ld-pick",
      type: "line",
      source: "lieuxdits",
      "source-layer": "ld_line",
      filter: idsFilter(p.lieuxdits),
      layout: { "line-join": "round" },
      paint: { "line-color": sat ? "#fff4dc" : "#2b0d16", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1.2, 16, 2.6], "line-dasharray": [3, 1.5] },
    },
    {
      id: "rh-ld-pick",
      type: "line",
      source: "rhone-lieuxdits",
      "source-layer": "rh_ld",
      filter: idsFilter(p.rhone),
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.4, 14, 3.2] },
    },
    {
      id: "rh-pick",
      type: "line",
      source: "rhone",
      "source-layer": "rh",
      filter: idsFilter(p.rhone),
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.4, 14, 3.2] },
    },
    {
      id: "bx-pick",
      type: "line",
      source: "bordeaux",
      "source-layer": "bx_line",
      filter: idsFilter(p.bordeaux),
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 7, 1.4, 14, 3.2] },
    },
    {
      id: "climat-pick",
      type: "line",
      source: "climats",
      "source-layer": "outline",
      filter: idsFilter(p.climats),
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffd166", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.6, 15, 3.4] },
    },
    {
      id: "pick-point",
      type: "circle",
      source: "pick",
      paint: { "circle-radius": 7, "circle-color": "#7a1631", "circle-stroke-color": "#ffd166", "circle-stroke-width": 2.5 },
    },
  ];
}

/** Labels drawn above everything, then the profile line on top. */
function labelLayers(base: Basemap): LayerSpecification[] {
  const sat = base === "satellite";
  const halo = sat ? "rgba(18,14,12,0.88)" : "rgba(255,252,245,0.96)";
  const ink = sat ? "#fbf6ec" : "#3a1420";
  return [
    {
      id: "region-label",
      type: "symbol",
      source: "regions",
      maxzoom: 9.8,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["literal", ["Source Sans Pro Semibold"]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 7, 13, 10, 17],
        "text-letter-spacing": 0.12,
        "text-allow-overlap": false,
      },
      paint: {
        "text-color": sat ? "#ffe9c2" : "#7a1631",
        "text-halo-color": halo,
        "text-halo-width": 1.8,
        "text-opacity": ["interpolate", ["linear"], ["zoom"], 9.2, 1, 9.8, 0],
      },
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
        "text-font": ["literal", ["Source Sans Pro Semibold"]],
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
          ["literal", ["Source Sans Pro Bold"]],
          2,
          ["literal", ["Source Sans Pro Italic"]],
          ["literal", ["Source Sans Pro Regular"]],
        ],
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, ["match", ["get", "g"], 3, 11.5, 10], 16, ["match", ["get", "g"], 3, 17, 2, 14, 12]],
        "text-max-width": 7,
        "symbol-sort-key": ["-", 10, ["get", "g"]],
        "text-padding": 3,
      },
      paint: { "text-color": ink, "text-halo-color": halo, "text-halo-width": 1.4, "text-halo-blur": 0.4 },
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
      paint: { "line-color": "#1b1215", "line-width": 6, "line-opacity": 0.55 },
    },
    {
      id: "profile-line",
      type: "line",
      source: "profile",
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["!", ["to-boolean", ["get", "draft"]]]],
      layout: { "line-cap": "round" },
      paint: { "line-color": "#ffffff", "line-width": 2.5 },
    },
    {
      id: "profile-draft",
      type: "line",
      source: "profile",
      filter: ["all", ["==", ["geometry-type"], "LineString"], ["to-boolean", ["get", "draft"]]],
      paint: { "line-color": "#ffffff", "line-width": 2.5, "line-dasharray": [2, 1.5] },
    },
    {
      id: "profile-points",
      type: "circle",
      source: "profile",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-radius": ["case", ["to-boolean", ["get", "hover"]], 7, 5],
        "circle-color": ["case", ["to-boolean", ["get", "hover"]], "#ffd166", "#ffffff"],
        "circle-stroke-color": "#1b1215",
        "circle-stroke-width": 2,
        "circle-pitch-alignment": "map",
      },
    },
  ];
}

export function sky(base: Basemap): SkySpecification {
  return {
    "sky-color": base === "satellite" ? "#9fbfdc" : "#c9dbe9",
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
  const baseSources = Object.fromEntries(
    Object.entries(baseStyle.sources).map(([k, s]) => [
      k,
      retryTiles(base === "plan" && !("attribution" in s && s.attribution) ? ({ ...s, attribution: `${IGN_ATTRIBUTION} (Plan IGN)` } as SourceSpecification) : s),
    ]),
  ) as Record<string, SourceSpecification>;
  const sources = overlaySources(o);
  // Shared French layers stay inert outside their bounds; do not show their
  // credits on a US map (nor TTB credits on a French map).
  const us = o.config?.basemapProvider === "usgs";
  for (const [id, source] of Object.entries(sources)) {
    if ((us && !["ava", "us-vineyards", ...(o.config?.elevation ? ["terrain", "hillshade"] : [])].includes(id)) || (!us && id === "ava")) {
      if ("attribution" in source) delete source.attribution;
    }
  }
  const firstSymbol = baseStyle.layers.findIndex((l) => l.type === "symbol");
  const split = firstSymbol < 0 ? baseStyle.layers.length : firstSymbol;
  return {
    ...baseStyle,
    ...(typeof baseStyle.sprite === "string" ? { sprite: toRelay(baseStyle.sprite) } : {}),
    // self-hosted Source Sans Pro glyphs (public/fonts) for both basemaps
    glyphs: `${o.origin}/fonts/{fontstack}/{range}.pbf`,
    sources: { ...baseSources, ...sources },
    layers: [
      ...baseStyle.layers.slice(0, split),
      ...underLayers(base, sel, o),
      ...baseStyle.layers.slice(split),
      ...labelLayers(base),
      ...extraLabelLayers(base === "satellite", o.layers),
      ...champagneLayers(o.layers.grades, o.pick.champagne, base === "satellite").filter(l=>l.type==="symbol"),
      ...avaLayers(o.config, o.layers.grades, o.pick.ava, base),
      ...vineyardLayers(o.layers.grades, o.pick.vineyard ?? [], base),
      ...profileLayers(),
    ],
    sky: sky(base),
    terrain: o.terrain ? { source: "terrain", exaggeration: TERRAIN_EXAGGERATION } : undefined,
  };
}

export function usgsStyle(base: Basemap): StyleSpecification {
 const service = base === "satellite" ? "USGSImageryOnly" : "USGSTopo";
 return {version:8, sources:{usgs:{type:"raster",tiles:[`https://basemap.nationalmap.gov/arcgis/rest/services/${service}/MapServer/tile/{z}/{y}/{x}`],tileSize:256,maxzoom:16,
 attribution:'<a href="https://www.usgs.gov/the-national-map-data-delivery">USGS The National Map / USDA NAIP</a>'}},
 layers:[{id:"usgs-base",type:"raster",source:"usgs"}]};
}
export function avaLayers(_config: RegionConfig | undefined, shown: boolean, picked: string[], base: Basemap = "satellite"): LayerSpecification[] {
 const sat = base === "satellite";
 const halo = sat ? "#17232b" : "#fff";
 const parentColor = sat ? "#ffc857" : "#986000";
 const childColor = sat ? "#55e6ff" : "#006d88";
 // Navigation selects a destination, never a geographic data filter.
 const parent: ExpressionSpecification = ["in", ["get", "id"], ["literal", Object.values(REGIONS).flatMap(r => r.parentAVA ? [r.parentAVA] : [])]];
 const visibility = shown ? "visible" : "none";
 const parentFilter: FilterSpecification = parent;
 const childFilter: FilterSpecification = ["!", parent];
 // Geographic hierarchy, not quality: broad areas recede as local AVAs appear.
 return [
  {id:"ava-fill",type:"fill",source:"ava",layout:{visibility,"fill-sort-key":["get","s"]},paint:{
   "fill-color":["case",parent,parentColor,childColor],
   "fill-opacity":["interpolate",["linear"],["zoom"],7,["case",parent,0.22,0.06],9,["case",parent,0.1,0.24],10.5,["case",parent,0,0.2],14,["case",parent,0,0.08]],
  }},
  {id:"ava-outline-casing",type:"line",source:"ava",layout:{visibility},paint:{"line-color":halo,"line-width":["case",parent,5,4],"line-opacity":0.7}},
  {id:"ava-outline",type:"line",source:"ava",layout:{visibility},paint:{
   "line-color":["case",parent,parentColor,childColor],
   "line-width":["case",parent,3,2],
   "line-opacity":["interpolate",["linear"],["zoom"],7,["case",parent,0.9,0.3],10,["case",parent,1,1]],
  }},
  {id:"ava-parent-label",type:"symbol",source:"ava-region-label",filter:parentFilter,maxzoom:12.5,layout:{visibility,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":18,"text-letter-spacing":0.1},paint:{"text-color":sat ? "#ffe2a0" : "#76541e","text-halo-color":halo,"text-halo-width":2,"text-opacity":["interpolate",["linear"],["zoom"],11.5,1,12.5,0]}},
  {id:"ava-label",type:"symbol",source:"ava-region-label",filter:childFilter,minzoom:10,layout:{visibility,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":13},paint:{"text-color":sat ? "#f3fcff" : "#164c60","text-halo-color":halo,"text-halo-width":2,"text-opacity":["interpolate",["linear"],["zoom"],10,0,10.5,1]}},
  {id:"ava-pick",type:"line",source:"ava",filter:idsFilter(picked),paint:{"line-color":"#ffdf65","line-width":4}},
  {id:"ava-hover",type:"line",source:"ava",filter:idsFilter([]),paint:{"line-color":"#fff","line-width":3}},
 ];
}


export function vineyardLayers(shown:boolean, picked:string[], base:Basemap):LayerSpecification[] {
 const layout={visibility:shown ? "visible" as const : "none" as const};
 const polygon:FilterSpecification=["!=",["geometry-type"],"Point"];
 const color=base==="satellite" ? "#ffe2a0" : "#806020";
 return [
  {id:"vineyard-fill",type:"fill",source:"us-vineyards",minzoom:12,filter:polygon,layout,paint:{"fill-color":color,"fill-opacity":0.10}},
  {id:"vineyard-line",type:"line",source:"us-vineyards",minzoom:12,filter:polygon,layout,paint:{"line-color":color,"line-width":["interpolate",["linear"],["zoom"],12,0.5,17,1.4]}},
  {id:"vineyard-label",type:"symbol",source:"us-vineyards",minzoom:14,filter:["==",["geometry-type"],"Point"],layout:{...layout,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":13,"text-padding":12},paint:{"text-color":base==="satellite"?"#fff":"#302426","text-halo-color":base==="satellite"?"#17232b":"#fff","text-halo-width":2}},
  {id:"vineyard-pick",type:"line",source:"us-vineyards",minzoom:12,layout,filter:["all",polygon,["in",["get","id"],["literal",picked]]],paint:{"line-color":"#fff","line-width":3}},
 ];
}
