import { OUTLINE_ZOOM, PALETTE as P, TYPE } from "./cartography";
import {applyProducerVisibility} from "./producerScale";
import { RHONE_CATEGORIES } from "../rhone";
import type { FeatureCollection } from "geojson";
import { ignDetailBoxes, IGN_RELAY, viaRetry } from "./retry";
import type { FilterSpecification, ExpressionSpecification, LayerSpecification, Map as MLMap, SourceSpecification } from "maplibre-gl";

/** Layers the user switches in the layer card. */
export interface LayerToggles {
  buildings3d: boolean;
  forest3d: boolean;
  grades: boolean;
  fillOpacity: number;
  vineyards: boolean;
  lieuxdits: boolean;
  soil: boolean;
  soilOpacity: number;
  hydro: boolean;
  terroir: boolean;
  /** cellars of the domaines in content/producers.json */
  domaines: boolean;
  /** Champagne village-level Grand Cru / Premier Cru colouring */
  crus: boolean;
}

export const DEFAULT_LAYERS: LayerToggles = { buildings3d: true, forest3d: true, grades: true, fillOpacity: 1, vineyards: true, lieuxdits: true, soil: false, soilOpacity: 0.6, hydro: false, terroir: false, domaines: true, crus: true };

export const DOMAINE_DOT = P.shale;

/** Tilt (degrees) from which the buildings rise. */
export const BUILDING_PITCH = 15;

/** Bordeaux sub-region colours (key = Go aoc.bxApp.region). */
export const BX_REGION_COLOR: Record<string, string> = {
  medoc: P.wine,
  graves: P.ochre,
  libournais: P.rose,
  "blaye-bourg": P.bronze,
  "entre-deux-mers": P.clay,
  bordeaux: P.mutedWine,
};
export const BX_REGION_LEGEND: [string, string][] = [
  ["medoc", "메독"],
  ["graves", "그라브·소테른"],
  ["libournais", "리부르네"],
  ["blaye-bourg", "블라예·부르"],
  ["entre-deux-mers", "앙트르 되 메르"],
];
const bxRegionExpr = ["match", ["get", "r"], ...Object.entries(BX_REGION_COLOR).flat(), BX_REGION_COLOR.bordeaux] as unknown as ExpressionSpecification;

/** Rock-type colours (same keys as the Go geol package). */
export const LITH_COLOR: Record<string, string> = {
  limestone: P.slate,
  "marl-limestone": P.marl,
  marl: P.sage,
  chalk: P.limestone,
  clay: P.sand,
  sand: P.gold,
  scree: P.chalk,
  alluvium: P.ivory,
  silt: P.silt,
  tufa: P.straw,
  crystalline: P.rose,
  made: P.stone,
  water: P.blueGrey,
  other: P.dust,
};

/** Legend order: bedrock first, then the superficial deposits. */
export const LITH_LEGEND: [string, string][] = [
  ["limestone", "석회암"],
  ["marl-limestone", "이회토·석회암"],
  ["marl", "이회토"],
  ["clay", "점토"],
  ["sand", "모래·사암"],
  ["scree", "붕적층"],
  ["alluvium", "충적층"],
  ["crystalline", "화성암"],
];

const lithExpr = ["match", ["get", "k"], ...Object.entries(LITH_COLOR).flat(), LITH_COLOR.other] as unknown as ExpressionSpecification;

/** Château marker colour: classification tier. */
export const CHATEAU_TOP = P.wine;
export const CHATEAU_MID = P.clay;
export const CHATEAU_LOW = P.ochre;
export const CHATEAU_CC = P.straw;
export const CHATEAU_CLASSES: [string, string][] = [
  ["medoc1855", "1855 메독"],
  ["sauternes1855", "소테른·바르삭"],
  ["saintemilion2022", "생테밀리옹"],
  ["graves1959", "그라브"],
];

export function chateauColor(cls: string, tier: unknown): string {
  const t = String(tier);
  switch (cls) {
    case "medoc1855":
      return t === "1" ? CHATEAU_TOP : t === "2" || t === "3" ? CHATEAU_MID : CHATEAU_LOW;
    case "sauternes1855":
      return t === "0" || t === "1" ? CHATEAU_TOP : CHATEAU_MID;
    case "saintemilion2022":
      return t === "A" ? CHATEAU_TOP : t === "B" ? CHATEAU_MID : t === "GCC" ? CHATEAU_LOW : P.stone;
  }
  return CHATEAU_CC;
}

export function extraSources(origin: string, chateaux: FeatureCollection, domaines: FeatureCollection): Record<string, SourceSpecification> {
  const vec = (name: string, minzoom: number, attribution: string): SourceSpecification => ({
    type: "vector",
    tiles: [`${origin}/tiles/${name}/{z}/{x}/{y}.mvt`],
    minzoom,
    maxzoom: 14,
    attribution,
  });
  return {
    geology: vec("geology", 10, '<a href="https://www.brgm.fr/" target="_blank" rel="noopener noreferrer">BRGM</a> BD Charm-50'),
    hydro: vec("hydro", 6, "IGN BD TOPO®"),
    // building footprints with heights (BD TOPO via Plan IGN vector tiles)
    openfreemap: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · OpenMapTiles · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
    },
    bati: {
      type: "vector",
      tiles: [viaRetry(`${IGN_RELAY}/tms/PLAN.IGN/{z}/{x}/{y}.pbf`)],
      minzoom: 14,
      maxzoom: 18,
      attribution: "IGN BD TOPO® (bâti)",
    },
    chateaux: { type: "geojson", data: chateaux, attribution: "Wikidata · IGN · © OpenStreetMap" },
    domaines: { type: "geojson", data: domaines, attribution: '<a href="https://gis2.moval.es/doqpriorat/visor/">DOQ Priorat GIS · Moval</a> · BAN · Wikidata (CC0) · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors (ODbL)</a> · <a href="https://napacounty.maps.arcgis.com/home/item.html?id=2db1acd33d2e4187b5ff44310ca3983d">Napa County (PDDL)</a> · <a href="https://www.dati.gov.it/node/view-dataset/dataset?id=c069fc68-1d79-4eb4-a01f-c78da6bd053f">ANNCSU (Agenzia delle Entrate / Istat)</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · producer websites' },
  };
}

const vis = (on: boolean) => (on ? "visible" : "none") as "visible" | "none";

/** Soil and water: between the basemap and the grade colours. */
export function groundLayers(sat: boolean, l: LayerToggles): LayerSpecification[] {
  return [
    {
      id: "geol-fill",
      type: "fill",
      source: "geology",
      "source-layer": "geol",
      minzoom: 10,
      layout: { visibility: vis(l.soil) },
      paint: { "fill-color": lithExpr, "fill-opacity": l.soilOpacity, "fill-antialias": false },
    },
    {
      id: "geol-line",
      type: "line",
      source: "geology",
      "source-layer": "geol",
      minzoom: 12,
      layout: { visibility: vis(l.soil) },
      paint: { "line-color": sat ? "#ffffff" : P.umber, "line-opacity": 0.35, "line-width": 0.6 },
    },
    {
      id: "water-fill",
      type: "fill",
      source: "hydro",
      "source-layer": "water",
      layout: { visibility: vis(l.hydro) },
      paint: { "fill-color": P.slate, "fill-opacity": sat ? 0.55 : 0.7 },
    },
    {
      id: "river-line",
      type: "line",
      source: "hydro",
      "source-layer": "river",
      layout: { visibility: vis(l.hydro), "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": sat ? P.blueGrey : P.slate,
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, ["match", ["get", "i"], 1, 2.2, 2, 1.6, 3, 1, 0.5], 14, ["match", ["get", "i"], 1, 6, 2, 4, 3, 2.6, 4, 2, 1.4]],
      },
    },
  ];
}

/** Lieux-dits (dashed, thin) and Bordeaux appellations: above the grade colours. */
export function areaLayers(sat: boolean, l: LayerToggles): LayerSpecification[] {
  return [
    {
      // invisible fill for picking; the dashed line carries the look
      id: "rh-ld-hit",
      type: "fill",
      source: "rhone-lieuxdits",
      "source-layer": "rh_ld",
      minzoom: 12,
      layout: { visibility: vis(l.lieuxdits) },
      paint: { "fill-color": "#000", "fill-opacity": 0.01 },
    },
    {
      id: "rh-ld-line",
      type: "line",
      source: "rhone-lieuxdits",
      "source-layer": "rh_ld_line",
      minzoom: 12,
      layout: { visibility: vis(l.lieuxdits), "line-join": "round" },
      paint: { "line-color": sat ? P.cream : P.umber, "line-opacity": 0.7, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.6, 16, 1.4], "line-dasharray": [3, 2] },
    },
    {
      // invisible fill for picking; the dashed line carries the look
      id: "ld-hit",
      type: "fill",
      source: "lieuxdits",
      "source-layer": "ld",
      minzoom: 12,
      layout: { visibility: vis(l.lieuxdits) },
      paint: { "fill-color": "#000", "fill-opacity": 0.01 },
    },
    {
      id: "ld-line",
      type: "line",
      source: "lieuxdits",
      "source-layer": "ld_line",
      minzoom: 12,
      layout: { visibility: vis(l.lieuxdits), "line-join": "round" },
      paint: { "line-color": sat ? P.cream : P.umber, "line-opacity": 0.7, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.6, 16, 1.4], "line-dasharray": [3, 2] },
    },
    {
      id: "rh-fill",
      type: "fill",
      source: "rhone",
      "source-layer": "rh",
      layout: { visibility: vis(l.grades), "fill-sort-key": ["get", "s"] },
      paint: {
        "fill-color": rhoneCategoryExpr,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0.52, 11, 0.48, 14, 0.24, 17, 0.08],
        "fill-antialias": false,
      },
    },
    {
      id: "rh-outline",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "rhone",
      "source-layer": "rh_line",
      layout: { visibility: vis(l.grades), "line-join": "round" },
      paint: {
        "line-color": sat ? ["interpolate", ["linear"], 0.3, 0, rhoneCategoryExpr, 1, P.cream] : rhoneCategoryExpr,
        "line-opacity": 0.85,
        "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.45, 11, 1, 14, 1.25],
      },
    },
    {
      id: "bx-exclusive-fill",
      type: "fill",
      source: "bordeaux-appellations",
      filter: ["==", ["get", "role"], "exclusive"],
      layout: { visibility: vis(l.grades) },
      paint: {
        "fill-color": bxRegionExpr,
        // Hidden while the vector district wash still covers this ground.
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0, 8, 0.22, 11, 0.2, 14, 0.08, 17, 0.05],
        "fill-antialias": false,
      },
    },
    {
      id: "bx-fill",
      type: "fill",
      source: "bordeaux",
      "source-layer": "bx",
      layout: { visibility: vis(l.grades), "fill-sort-key": ["get", "s"] },
      paint: {
        "fill-color": bxRegionExpr,
        // From zoom 8 a broader zone is outline-only, so it does not darken the
        // village AOC drawn on top of it. Closer overview zooms still use the
        // vector wash, before village polygons are in the tiles.
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, ["match", ["get", "t"], 2, 0.55, 0.28], 7, ["match", ["get", "t"], 2, 0.5, 0.22], 8, ["match", ["get", "t"], 2, 0.45, 0], 11, ["match", ["get", "t"], 2, 0.4, 0], 14, ["match", ["get", "t"], 2, 0.16, 0], 17, ["match", ["get", "t"], 2, 0.05, 0]],
        "fill-antialias": false,
      },
    },
    {
      id: "bx-parent-hit",
      type: "fill",
      source: "bordeaux-appellations",
      filter: ["==", ["get", "role"], "hit"],
      layout: { visibility: vis(l.grades) },
      paint: { "fill-color": "#000", "fill-opacity": 0 },
    },
    {
      id: "bx-parent-outline",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "bordeaux-appellations",
      filter: ["==", ["get", "role"], "outline"],
      layout: { visibility: vis(l.grades), "line-join": "round" },
      paint: {
        "line-color": sat ? ["interpolate", ["linear"], 0.3, 0, bxRegionExpr, 1, P.cream] : bxRegionExpr,
        "line-opacity": 0.95,
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.15, 10, 1.7, 13, 2.1],
      },
    },
    {
      id: "bx-outline",
      minzoom: OUTLINE_ZOOM,
      type: "line",
      source: "bordeaux",
      "source-layer": "bx_line",
      layout: { visibility: vis(l.grades), "line-join": "round" },
      // Boundaries follow the same geographic hues as their fills.
      paint: {
        "line-color": sat ? ["interpolate", ["linear"], 0.3, 0, bxRegionExpr, 1, P.cream] : bxRegionExpr,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0.65, 11, 0.85, 13, 0.95],
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, ["match", ["get", "t"], 2, 0.9, 0.4], 13, ["match", ["get", "t"], 2, 1.6, 1]],
      },
    },
  ];
}

export function forestFilter(coordinates: GeoJSON.MultiPolygon["coordinates"] = []): FilterSpecification {
  const wood: ExpressionSpecification = ["==", ["get", "class"], "wood"];
  return coordinates.length ? ["all", wood, [">", ["distance", { type: "MultiPolygon", coordinates }], 0]] : wood;
}

export function buildingLayers(sat: boolean, useIGN: boolean): LayerSpecification[] {
  const stone = sat ? P.chalk : P.sand;
  const layers: LayerSpecification[] = [
    {
      id: "forest-3d", type: "fill-extrusion", source: "openfreemap", "source-layer": "landcover",
      minzoom: 13, layout: { visibility: "none" },
      filter: forestFilter(),
      // Symbolic canopy, not a measured tree height.
      paint: { "fill-extrusion-color": sat ? P.pine : P.sage, "fill-extrusion-height": 9, "fill-extrusion-opacity": 0.72 },
    },
    {
      id: "buildings-3d", type: "fill-extrusion", source: "openfreemap", "source-layer": "building",
      minzoom: 13.5, layout: { visibility: "none" },
      paint: {
        "fill-extrusion-color": stone,
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 5],
        "fill-extrusion-base": ["to-number", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.9,
      },
    },
  ];
  if (useIGN) layers.push(
    {
      id: "bati-3d",
      type: "fill-extrusion",
      source: "bati",
      "source-layer": "bati_surf",
      minzoom: 15,
      layout: { visibility: "none" },
      paint: {
        "fill-extrusion-color": stone,
        "fill-extrusion-height": ["coalesce", ["get", "hauteur"], 5],
        "fill-extrusion-base": 0,
        "fill-extrusion-opacity": 0.9,
        "fill-extrusion-vertical-gradient": true,
      },
    },
  );
  return layers;
}

export const appellationLabelLayers = ["rh-label", "bx-label"] as const;

export function appellationLabel(korean: boolean): ExpressionSpecification {
  const name: ExpressionSpecification = ["upcase", ["get", "n"]];
  // These vector tiles provide the French name and a Korean alias only.
  return korean ? ["step", ["zoom"], ["coalesce", ["get", "ko"], name], OUTLINE_ZOOM,
    ["format", name, {}, "\n", {}, ["get", "ko"], { "font-scale": 0.85 }]] : name;
}

/** Labels: lieux-dits, rivers, Rhône and Bordeaux appellations and châteaux. */
export function extraLabelLayers(sat: boolean, l: LayerToggles, korean = true): LayerSpecification[] {
  const halo = sat ? "rgba(18,14,12,0.88)" : "rgba(255,252,245,0.96)";
  return [
    {
      id: "river-label",
      type: "symbol",
      source: "hydro",
      "source-layer": "river",
      minzoom: 11,
      filter: ["all", ["!=", ["get", "n"], ""], ["<=", ["get", "i"], 5]],
      layout: {
        visibility: vis(l.hydro),
        "symbol-placement": "line",
        "text-field": ["get", "n"],
        "text-font": ["literal", [TYPE.italic]],
        "text-size": 11,
        "symbol-spacing": 400,
      },
      paint: { "text-color": sat ? P.limestone : P.shale, "text-halo-color": halo, "text-halo-width": 1.3 },
    },
    {
      // lieux-dits sharing an INAO climat's name are labelled by the climat
      id: "rh-ld-label",
      type: "symbol",
      source: "rhone-lieuxdits",
      "source-layer": "rh_ld_label",
      minzoom: 13,

      layout: {
        visibility: vis(l.lieuxdits),
        "text-field": ["get", "n"],
        "text-font": ["literal", [TYPE.italic]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10.5, 16, 12.5],
        "text-letter-spacing": 0.03,
        "text-max-width": 7,
        "text-padding": 2,
      },
      paint: { "text-color": sat ? P.cream : P.umber, "text-halo-color": halo, "text-halo-width": 1.2, "text-opacity": 0.92 },
    },
    {
      // lieux-dits sharing an INAO climat's name are labelled by the climat
      id: "ld-label",
      type: "symbol",
      source: "lieuxdits",
      "source-layer": "ld_label",
      minzoom: 13,
      filter: ["==", ["get", "c"], 0],
      layout: {
        visibility: vis(l.lieuxdits),
        "text-field": ["get", "n"],
        "text-font": ["literal", [TYPE.italic]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10.5, 16, 12.5],
        "text-letter-spacing": 0.03,
        "text-max-width": 7,
        "text-padding": 2,
      },
      paint: { "text-color": sat ? P.cream : P.umber, "text-halo-color": halo, "text-halo-width": 1.2, "text-opacity": 0.92 },
    },
    {
      id: appellationLabelLayers[0],
      type: "symbol",
      source: "rhone",
      "source-layer": "rh_label",
      layout: {
        visibility: vis(l.grades),
        "text-field": appellationLabel(korean),
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 8, 10, 13, 13],
        "text-letter-spacing": 0.06,
        "text-max-width": 10,
      },
      paint: { "text-color": sat ? P.cream : P.umber, "text-halo-color": halo, "text-halo-width": 1.6 },
    },
    {
      id: appellationLabelLayers[1],
      type: "symbol",
      source: "bordeaux",
      "source-layer": "bx_label",
      layout: {
        visibility: vis(l.grades),
        "text-field": appellationLabel(korean),
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 8, ["match", ["get", "t"], 2, 11, 10], 13, ["match", ["get", "t"], 2, 15, 12]],
        "text-letter-spacing": 0.06,
        "text-max-width": 10,
        "symbol-sort-key": ["-", 3, ["get", "t"]],
      },
      paint: { "text-color": sat ? P.cream : P.umber, "text-halo-color": halo, "text-halo-width": 1.6 },
    },
    {
      id: "chateau-dot",
      filter: ["has","id"],
      type: "circle",
      source: "chateaux",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, ["*", 0.6, ["get", "r"]], 13, ["get", "r"], 16, ["*", 1.4, ["get", "r"]]],
        "circle-color": ["get", "c"],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 1.4,
        "circle-pitch-alignment": "map",
      },
    },
    {
      id: "chateau-label",
      filter: ["has","id"],
      type: "symbol",
      source: "chateaux",
      layout: {
        "text-field": ["get", "short"],
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": 11,
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-max-width": 8,
        "symbol-sort-key": ["-", 10, ["get", "r"]],
      },
      paint: { "text-color": sat ? P.cream : P.wine, "text-halo-color": halo, "text-halo-width": 1.5 },
    },
    {
      // Cellars keep existing styling; dense regional catalogs use smaller markers.
      id: "domaine-dot",
      filter: [">=", ["zoom"], ["coalesce", ["get", "min_display_zoom"], 0]],
      type: "circle",
      source: "domaines",
      layout: { visibility: vis(l.domaines) },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, ["case", [">", ["coalesce", ["get", "min_display_zoom"], 0], 0], 2.5, 4], 14, ["match", ["get", "registration"], ["RM","NM"], 10, ["case", [">", ["coalesce", ["get", "min_display_zoom"], 0], 0], 4.5, 7]]],
        "circle-color": ["match", ["get","registration"], "RM", P.bronze, "NM", P.wine, DOMAINE_DOT],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["case", [">", ["coalesce", ["get", "min_display_zoom"], 0], 0], 1.3, 2.2],
        "circle-pitch-alignment": "map",
      },
    },
    {
      id: "domaine-label",
      filter: [">=", ["zoom"], ["+", ["coalesce", ["get", "min_display_zoom"], 0], 1]],
      type: "symbol",
      source: "domaines",
      layout: {
        visibility: vis(l.domaines),
        "text-field": ["get", "short"],
        "text-font": ["literal", [TYPE.semibold]],
        "text-size": 11,
        "text-offset": ["case", ["in", ["get","registration"], ["literal",["RM","NM"]]], ["literal",[0,1.35]], ["literal",[0,1.1]]],
        "text-anchor": "top",
        "text-max-width": 9,
      },
      paint: { "text-color": sat ? P.cream : P.shale, "text-halo-color": halo, "text-halo-width": 1.5 },
    },
    {
      id: "domaine-registration",
      type: "symbol",
      source: "domaines",
      filter: ["all", ["in", ["get","registration"], ["literal",["RM","NM"]]], [">=", ["zoom"], ["get","min_display_zoom"]]],
      layout: {
        visibility: vis(l.domaines),
        "text-field": ["get","registration"],
        "text-font": ["literal",[TYPE.semibold]],
        "text-size": 10,
        "text-allow-overlap": true,
      },
      paint: {"text-color": "#fff"},
    },
  ];
}

/** Applies the layer card's toggles to a live map. */
export function applyToggles(map: MLMap, l: LayerToggles, geology: {id:string; url:string}[] = []) {
  const set = (id: string, on: boolean) => {
    if (map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== vis(on)) map.setLayoutProperty(id, "visibility", vis(on));
  };
  for (const layer of map.getStyle().layers) {
    if ((layer.id.endsWith("-outline-casing") && layer.id !== "selection-outline-casing") || layer.id.startsWith("france-") || /-(?:boundary|geography)-(fill|outline|label|hit|casing|pick|hover)$/.test(layer.id)) set(layer.id, l.grades);
  }
  for (const id of ["priorat-classified-fill", "priorat-classified-outline", "priorat-classified-warning", "priorat-classified-label", "priorat-classified-pick", "priorat-limits", "priorat-exclusion", "priorat-paratge-fill", "priorat-paratge-outline", "priorat-paratge-label", "priorat-paratge-pick", "priorat-fill", "priorat-outline-casing", "priorat-outline", "priorat-label", "priorat-pick", "cp-lieu-label", "cp-lieu-fill", "cp-lieu-outline", "cp-lieu-pick", "cp-lieu-pick-fill", "cp-district-label", "cp-commune", "cp-commune-outline-casing", "cp-commune-outline", "cp-commune-label", "cp-vines", "cp-parcel-hit", "cp-parcel-line", "cp-pick", "aoc-fill", "aoc-outline", "bx-exclusive-fill", "bx-fill", "bx-parent-hit", "bx-parent-outline", "bx-outline", "bx-label", "rh-fill", "rh-outline", "rh-label", "ava-region-fill", "ava-selected-label", "ava-pick", "ava-hover", "ava-fill", "ava-outline-casing", "ava-outline", "ava-parent-label", "ava-label"]) set(id, l.grades);
  for (const id of ["cp-cru-fill", "cp-cru-outline", "cp-cru-label", "cp-cru-pick", "cp-cru-pick-fill"]) set(id, l.crus);
  for(const id of ["vineyard-fill","vineyard-line","vineyard-dot","vineyard-label"])set(id,l.vineyards);
  for (const id of ["ld-hit", "ld-line", "ld-label", "rh-ld-hit", "rh-ld-line", "rh-ld-label"]) set(id, l.lieuxdits);
  for (const g of geology) {
    if (!map.getLayer(g.id)) continue;
    if (l.soil && map.getLayoutProperty(g.id, "visibility") === "none") {
      map.getSource<import("maplibre-gl").GeoJSONSource>(g.id)?.setData(g.url);
    }
    set(g.id, l.soil);
    map.setPaintProperty(g.id, "fill-opacity", l.soilOpacity);
  }
  for (const id of ["geol-fill", "geol-line"]) set(id, l.soil);
  for (const id of ["water-fill", "river-line", "river-label"]) set(id, l.hydro);
  applyProducerVisibility(map,l.domaines);
  if (map.getLayer("geol-fill")) map.setPaintProperty("geol-fill", "fill-opacity", l.soilOpacity);
  syncExtrusions(map, l);
}

/** Choose one building source for the camera, independently of the selected region. */
export function syncExtrusions(map: MLMap, layers: LayerToggles) {
  if (!map.getLayer("buildings-3d")) return;
  const tilted = map.getPitch() >= BUILDING_PITCH;
  const {lng, lat} = map.getCenter();
  const ign = !!map.getLayer("bati-3d") && map.getZoom() >= 15 &&
    ignDetailBoxes.some(([w,s,e,n]) => lng >= w && lng <= e && lat >= s && lat <= n);
  const set = (id: string, on: boolean) => {
    const want = vis(tilted && on);
    if (map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== want) map.setLayoutProperty(id, "visibility", want);
  };
  set("bati-3d", layers.buildings3d && ign);
  set("buildings-3d", layers.buildings3d && !ign);
  set("forest-3d", layers.forest3d);
}

const rhoneCategoryExpr = ["match", ["get", "c"], ...Object.entries(RHONE_CATEGORIES).flatMap(([k, v]) => [k, v.color]), P.stone] as unknown as ExpressionSpecification;
