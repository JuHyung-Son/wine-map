import { PALETTE as P, REGION_DETAIL_ZOOM, REGION_NAMES_END } from "./map/cartography";
import galiciaTerroir from "./data/galicia-terroir.json";
import galiciaLabels from "./data/galiciaLabels.json";
import riberaInfo from "./data/ribera.json";
import riojaInfo from "./data/rioja.json";
import {PRIORAT_COLORS,PRIORAT_VILLAGES,type PrioratIndex} from "./priorat";
import { districts } from "./champagneGuide";
import { RHONE_CATEGORIES } from "./rhone";
import { GRADES, gradeColor, gradeLabel } from "./grades";
import { BX_REGION_COLOR, BX_REGION_LEGEND, CHATEAU_CC, CHATEAU_LOW, CHATEAU_MID, CHATEAU_TOP } from "./map/extraLayers";
import type { FeatureKind } from "./map/MapView";
import type { BBox } from "./tree";
import { ORIGINS, originUnit, type OriginDefinition } from "./origins";
import { US_REGIONS } from "./regions/us";
import { GERMANY_REGIONS } from "./regions/germany";
import { AUSTRIA_REGIONS } from "./regions/austria";
import { PORTUGAL_REGIONS } from "./regions/portugal";
import { SOUTH_AMERICA_REGIONS } from "./regions/south-america";
import { NEW_ZEALAND_REGIONS, SOUTH_AFRICA_REGIONS } from "./regions/names-only";
import { italyRegions, TOSCANA_IMAGERY } from "./regions/italy";
import franceBounds from "../../internal/ign/france_bounds.json";

/**
 * Per-region settings. Each wine region grades differently (Burgundy grades
 * vineyards, Bordeaux grades châteaux) and has different data, so everything
 * the UI does differently by region is read from here instead of
 * `region === "..."` checks. A new region = a new entry (plus its data).
 */
const FRANCE_REGION_SPECS = [
  ["alsace", "알자스", [7.47,48.48], P.ochre],
  ["beaujolais", "보졸레", [4.57,46.07], P.rose],
  ["loire", "루아르", [0.35,47.43], P.pine],
  ["jura", "쥐라", [5.69,46.73], P.mauve],
  ["languedoc", "랑그도크", [3.16,43.43], P.terracotta],
  ["roussillon", "루시용", [2.8,42.62], P.mutedWine],
  ["provence", "프로방스", [6.05,43.45], P.sand],
  ["sud-ouest", "남서부", [0.48,43.83], P.slate],
  ["savoie", "사부아", [6.03,45.76], P.sage],
  ["corse", "코르시카", [9.05,42.26], P.olive],
] as const;

// One seamless overview (Mapzen, z5-11) with IGN 5 m detail near the vineyards (z12-13): cmd/france-terrain-unified.
// Display DEM and fallback profiles. Server profiles and slope/aspect use the local analysis grid.
export const FRANCE_ELEVATION: NonNullable<RegionConfig["elevation"]> = {
  tiles: "/tiles/france-terrain-unified/{z}/{x}/{y}.png",
  bounds: [-2.07, 41.40, 9.60, 49.42],
  encoding: "terrarium", tileSize: 512, maxzoom: 13,
  attribution: '<a href="https://geoservices.ign.fr/rgealti">IGN RGE ALTI® · 5 m · Licence Ouverte</a> · <a href="https://www.data.gouv.fr/datasets/nuages-de-points-lidar-hd">IGN LiDAR HD · Licence Ouverte 2.0</a> · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>',
};

export type FranceRegionId = typeof FRANCE_REGION_SPECS[number][0];
export type RegionId = "barossa" | "adelaide-hills" | "hunter" | "mclaren-vale" | "margaret-river" | "yarra-valley" | "tasmania" | "great-southern" | "barolo" | "barbaresco" | "chianti-classico" | "etna" | "ribera" | "rioja" | "galicia" | "priorat" | "burgundy" | "bordeaux" | "rhone" | "champagne" | "napa" | "willamette" | "sonoma" | "paso-robles" | "santa-barbara" | "walla-walla" | "finger-lakes" | "us-ava" | "mosel" | "pfalz" | "rheinhessen" | "nahe" | "ahr" | "rheingau" | "franken" | "baden" | "douro" | "vinho-verde" | "dao" | "madeira" | "portugal" | "wachau" | "kamptal" | "kremstal" | "austria" | "montalcino" | "bolgheri" | "montepulciano" | "alto-adige" | "soave" | "valpolicella" | "conegliano-valdobbiadene" | "franciacorta" | "maipo" | "colchagua" | "uco-valley" | "mendoza" | "chile-wine" | "argentina-wine" | "marlborough" | "central-otago" | "hawkes-bay" | "new-zealand" | "stellenbosch" | "swartland" | "walker-bay" | "south-africa" | FranceRegionId;

/** A map overlay that needs region-specific data. */
export type RegionOverlay = "lieuxdits" | "domaines" | "soil" | "hydro" | "crus";

/** Top navigation: AOC selector, story cards, château class filters. */
export type RegionChip = "terroir" | "origin" | "tour" | "expertTour" | "history" | "chateauClasses" | "appellations";

export interface LegendRow {
  toggleKeys?: Record<string, string>;
  overview?: boolean;
  name: string;
  title: string;
  items: [string, string][];
  round?: boolean;
  note?: string;
}

const AVA_COLORS = {napa: P.clay, sonoma: P.ochre, willamette: P.mutedWine};

/**
 * Independent cru AOCs drawn in their own colour inside a French region. Matched by
 * catalogue id, so the INAO vector tiles need no new property. `center` is the label
 * point of each INAO boundary (france.json), used for names below the tile label zoom.
 */
export interface FranceCruLayer { color: string; label: string; items: readonly { id: string; name: string; center: [number, number] }[] }

/** The ten Beaujolais crus (Inter Beaujolais, INAO), label points from france.json (INAO 2026-11-09). */
export const BEAUJOLAIS_CRUS: FranceCruLayer = {
  color: P.wine, label: "크뤼 AOC",
  items: [
    { id: "beaujolais-saint-amour", name: "Saint-Amour", center: [4.717249, 46.246808] },
    { id: "beaujolais-julienas", name: "Juliénas", center: [4.729814, 46.233351] },
    { id: "beaujolais-chenas", name: "Chénas", center: [4.742991, 46.227514] },
    { id: "beaujolais-moulin-a-vent", name: "Moulin-à-Vent", center: [4.723665, 46.19248] },
    { id: "beaujolais-fleurie", name: "Fleurie", center: [4.690581, 46.194343] },
    { id: "beaujolais-chiroubles", name: "Chiroubles", center: [4.664983, 46.193773] },
    { id: "beaujolais-morgon", name: "Morgon", center: [4.659697, 46.168352] },
    { id: "beaujolais-regnie", name: "Régnié", center: [4.641204, 46.132119] },
    { id: "beaujolais-brouilly", name: "Brouilly", center: [4.64237, 46.094909] },
    { id: "beaujolais-cote-de-brouilly", name: "Côte de Brouilly", center: [4.668019, 46.113604] },
  ],
};

export interface RegionConfig {
  classification?: "grade" | "category" | "district" | "cru" | "zone" | "do" | "village" | "gi";
  villageTree?: boolean;
  /** Named camera extents for areas spanning multiple catalog entries. */
  focusBoxes?: Record<string, BBox>;
  id: RegionId;
  /** The box spans other regions, so navigation gives way to the region under the camera. */
  catchAll?: boolean;
  /** Colour the whole parentAVA: its nested AVAs cover too little of it to show the region. */
  fillParentAVA?: boolean;
  france?: { color: string; detailColor?: string; crus?: FranceCruLayer };
  priorat?: PrioratIndex;
  /** byOrigin: each boundary feature identifies a separate origin in the catalog. overlapping: those origins cover the same ground, so they are drawn by rank and their fills stay faint. */
  boundary?: {url:string; color:string; byOrigin?:boolean; overlapping?:boolean; attribution:string; approx?:boolean; maxzoom?:number; labelMinzoom?:number; labelMaxzoom?:number};
  municipalBoundary?: {url:string; attribution:string; sourceUrl:string; note?:string; legend?:LegendRow};
  terroir?: {
    url: string; source: string; source_url: string;
    places: Record<string, {name: string; note?: Record<"ko" | "en" | "ja", string>}>;
  };
  originInfo?: typeof riberaInfo | { labelGuides: typeof galiciaLabels };
  /** Note under the listed place names; defaults to saying their own boundaries are not mapped. */
  originUnitsNote?: string;
  originClassification?: OriginDefinition;
  /** On-screen base tiles only; independent of the active navigation region. */
  planBackground?: { id: string; tiles: string; bounds: BBox; attribution: string; maxzoom: number };
  satelliteBackground?: RegionConfig["planBackground"];
  geology?: {id:string; url:string; attribution:string; legend:LegendRow};
  geographicalBoundaries?: {id:string;url:string;tiles?:string;bounds?:[number,number,number,number];attribution:string;legend:LegendRow;minzoom?:number;labelMinzoom?:number;compactLabels?:boolean;color?:string;labelColor?:string;fillOpacity?:number;
    /** origin_id → name. One file holds the units of several origins, so the legend names only those on screen. */
    legendOrigins?:Record<string,string>};
  /** Further files of the same kind, for a region whose units come from separate registers. */
  moreGeographicalBoundaries?: NonNullable<RegionConfig["geographicalBoundaries"]>[];
  contextMap?: { id: string; url: string; attribution: string; legend: LegendRow };
  detailZoom?: number;
  name: string;
  /** camera box when switching to the region */
  box: BBox;
  /** Side padding for a phone overview with densely grouped labels. */
  mobilePadding?: number;
  /** Editorial label anchors, not legal boundaries; visible independently of selection. */
  overviewAnchor?: "left" | "right" | "top" | "bottom";
  overviewLabels?: { id: string; name: string; center: [number, number] }[];
  /** the "grades" overlay: its layer-card label and legend */
  areaLabel: string;
  areaHint?: string;
  areaLegend: LegendRow;
  /** Rendered layers that make this region’s area legend relevant. */
  legendLayers: string[];
  pointLegendLayers?: string[];
  /** point markers always shown (Bordeaux châteaux) */
  pointLegend?: LegendRow;
  /** overlays whose data exists for this region */
  overlays: RegionOverlay[];
  chips: RegionChip[];
  appellationKind: "priorat" | "climat" | "bx" | "rh" | "fr" | "ava" | "none";
  basemapProvider?: "usgs";
  elevation?: {note?:string; tiles:string; bounds:BBox; attribution:string; encoding?:"mapbox" | "terrarium"; maxzoom?:number; tileSize?:number};
  appellationLabel?: "AVA" | "와인 마을" | "원산지 5단계";
  parentAVA?: string;
  avaColor?: string;
  avaBoundaryColor?: string;
  avaBoundaryWidthBoost?: number;
  avaLabels?: { id: string; name: string; broad: boolean; within: string[]; center: [number, number] }[];
  parcelExplorer?: boolean;
  /** map features that live in this region (opening one switches to it);
   * producers and wines carry their region in their data */
  features: FeatureKind[];
  /** Small, opt-in LiDAR pilot; other regions do not request this asset. */
  canopy?: { url: string };
  terrain: {
    view3d: boolean;
    /** elevation grid: 3D relief faces the slopes; otherwise 3D is a flat tilt */
    dem: boolean;
    /** slope / aspect analysis */
    analysis: boolean;
    /** Server-side profile with parcel segments; other DEMs use displayed terrain. */
    profile: boolean;
  };
}

const SHORT_GRADE: Record<string, string> = { premier: "1er 크뤼" };

// Background coverage and editorial navigation extents, NOT appellation boundaries.
const OSM_PLAN = {
  maxzoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
};
const AU_BOUNDS: BBox = [112.5, -45, 152.5, -13.5];
const WINE_AUSTRALIA = '<a href="https://services6.arcgis.com/s8j6JbJJCqmhNgh7/ArcGIS/rest/services/Wine_Geographical_Indications_Australia/FeatureServer">Geographical Indications of Australia, © Wine Australia</a> · simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
// .jpg: a new URL, because browsers and CloudFront keep the PNG of the extensionless one for 30 days.
const PIEMONTE_IMAGERY: NonNullable<RegionConfig["satelliteBackground"]> = {
 id:"it-piemonte-imagery", tiles:"/ign/maps/it-piemonte-imagery/{z}/{x}/{y}.jpg", bounds:[7.5,44.2,8.6,45.1], maxzoom:18,
 attribution:'<a href="https://www.geoportale.piemonte.it/">Regione Piemonte · ortofoto 2010 · CC BY 4.0</a>',
};
const ITALY_EXPLORATION = {
  areaLabel: "포도밭 참고면", areaHint: "줌 12+", areaLegend: {name:"산지 경계",title:"산지 경계",items:[],note:"DOC·DOCG 및 세부 구역의 법정 경계는 아직 연결하지 않았습니다. 포도밭 참고면은 공동 편집 자료이며 소유 경계가 아닙니다."},
  legendLayers: [], overlays: [], chips: ["origin"], appellationKind: "none", features: [],
  planBackground: {...OSM_PLAN, id:"italy-plan", tiles:"/ign/maps/italy-plan/{z}/{x}/{y}", bounds:[6.6,35.4,18.6,47.2]}, detailZoom: 12,
  contextMap: {id:"italy-context",url:"/data/italy-context.geojson",attribution:'<a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth · Public domain</a>',legend:{name:"행정 참고 경계",title:"행정 참고 경계",items:[[P.slate,"이탈리아 주 · 개요"]],note:"Natural Earth의 소축척 행정 참고 경계입니다. DOC·DOCG 경계나 밭 경계가 아닙니다."}},
  elevation:{note:"확대 시 수집 범위의 완전한 타일에 INGV TINITALY 1.1(2023) 10m 지형을 사용합니다. 개요·범위 밖·결측 타일은 Mapzen 지형입니다. 좌표 변환·재표본화한 탐색용 자료이며 정밀 측량이나 최신 화산 지형을 보장하지 않습니다.",tiles:"/tiles/italy-terrain/{z}/{x}/{y}",bounds:[6.6,35.4,18.6,47.2],encoding:"terrarium",maxzoom:14,tileSize:256,attribution:'<a href="https://tinitaly.pi.ingv.it/Download_Area1_1.html">Tarquini et al. (2023), INGV · TINITALY 1.1, 10 m · reprojected</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
  terrain: {view3d:true,dem:true,analysis:false,profile:false},
} satisfies Partial<RegionConfig>;
const ITALY_REGIONS = italyRegions(ITALY_EXPLORATION);

const PIEMONTE_MGA: NonNullable<RegionConfig["geographicalBoundaries"]> = {
 id:"piemonte-mga",tiles:"/tiles/italy-geography/piemonte-mga/{z}/{x}/{y}.mvt",bounds:[7.82,44.48,8.17,44.8],url:"/data/piemonte-mga.geojson",attribution:'<a href="https://gis.oikosweb.com/consorziotutela/">Consorzio · OIKOS public GIS · reference MGA boundaries</a> · <a href="https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:7560d0b2-7ae9-421d-94f7-5fac2791f5b9">Regione Piemonte · BDTRE × DOCG context · CC BY 4.0</a>',
 legend:{name:"MGA",title:"MGA · 지리 구분",items:[[P.slate,"MGA·코뮌 참고 경계"]],note:"MGA는 품질 등급이 아닙니다. Comune · DOCG는 법정 MGA가 아닌 참고면입니다."},
};

const LR_BASIN: NonNullable<RegionConfig["geographicalBoundaries"]> = {
  id: "lr-basin", url: "/data/languedoc-roussillon-basin.geojson", color: P.gold, fillOpacity: 0, minzoom: REGION_DETAIL_ZOOM,
  attribution: '<a href="https://geoservices.ign.fr/adminexpress">IGN · ADMIN EXPRESS · Licence Ouverte 2.0</a> · <a href="https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000036441438">Code rural, annexe à l\'art. D665-16</a>',
  legend: {
    name: "와인 분지", title: "와인 분지 참고 경계",
    items: [[P.gold, "Languedoc-Roussillon basin (renamed Sud de France)"]],
    note: "Code rural의 분지 구성(데파르트망·코뮌 단위)을 IGN 코뮌 경계로 합친 참고선입니다. AOC 경계나 품질 등급이 아니며, 남서부(South West France)와도 다른 범위입니다. 협의회는 2026-11-30 \"Sud de France\"로 개명을 결정했으나 법령은 대기 중이며 병 라벨 표기는 2027 빈티지가 예상됩니다. 님(Nîmes)은 제외 칸톤이라 이 선 밖에 있습니다.",
  },
};

const FRANCE_REGIONS = Object.fromEntries(FRANCE_REGION_SPECS.map(([id, name, center, color]): [FranceRegionId, RegionConfig] => [
  id, {
    id, name, box: franceBounds.newRegions[id] as BBox, france: { color, ...(id === "alsace" ? { detailColor: P.bronze } : {}), ...(id === "beaujolais" ? { crus: BEAUJOLAIS_CRUS } : {}) },
    overviewLabels: [{ id: "overview", name, center: [...center] }],
    areaLabel: "AOC 참고 경계",
    areaLegend: {
      name: "AOC 참고 경계", title: "AOC 참고 경계", items: [[color, name], ...(id === "alsace" ? [[P.gold, "그랑 크뤼 AOC"] as [string, string]] : []), ...(id === "beaujolais" ? [[BEAUJOLAIS_CRUS.color, BEAUJOLAIS_CRUS.label] as [string, string]] : [])],
      note: "INAO 공개 참고 경계입니다. 실제 재배 구역이나 소유 경계가 아닙니다.",
    },
    legendLayers: ["france-fill", "france-outline", "france-detail-outline"],
    ...(id === "languedoc" || id === "roussillon" ? { geographicalBoundaries: LR_BASIN } : {}),
    appellationKind: "fr", chips: ["appellations"], features: [], overlays: [],
    elevation: FRANCE_ELEVATION,
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
  },
])) as Record<FranceRegionId, RegionConfig>;

function sarig(region: RegionId, excluded: string[] = []): NonNullable<RegionConfig["geology"]> {
  const items: LegendRow["items"] = [
    [P.gold,"모래·사암"], [P.slate,"석회암"], [P.rose,"화성암"],
    [P.mauve,"변성암"], [P.sage,"실트암·이암·셰일"], [P.dust,"기타 암석·퇴적물"],
  ];
  return {
    id: region + "-geology", url: `/data/${region}-geology.geojson`,
    attribution: '<a href="https://sarigdata.pir.sa.gov.au/geoserver/wfs?service=WFS&amp;request=GetCapabilities">Geological Survey of South Australia · SARIG SA Geology 1:100,000</a> · clipped and simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
    legend: {name:"지표 지질", title:"지표 지질", items:items.filter(([,label]) => !excluded.includes(label))},
  };
}

function australianGI(id: RegionId, name: string, box: BBox, center: [number, number],
  bounds: BBox, items: LegendRow["items"], geology?: RegionConfig["geology"]): RegionConfig {
  const origin = ORIGINS[id];
  const title = origin.geography.term === "Subregion" ? "GI 하위 산지" : "GI 산지·하위 산지";
  return {
    id, name, box, originClassification: origin, geology, classification: "gi",
    overviewLabels: [{id:"origin", name, center}],
    boundary: {url:`/data/${id}.geojson`, color:P.gold, attribution:WINE_AUSTRALIA},
    geographicalBoundaries: items.length ? {
      id:`${id}-subregions`, url:`/data/${id}-subregions.geojson`, attribution:WINE_AUSTRALIA,
      minzoom:6, labelMinzoom:6, compactLabels:true, fillOpacity:0.18,
      legend:{name:title, title, items},
    } : undefined,
    areaLabel:"산지·지리 구역", areaHint:"", legendLayers:[`${id}-boundary-fill`,`${id}-boundary-outline`],
    areaLegend:{name:"GI", title:"GI", items:[[P.gold,origin.name]], note:"색상은 품질 등급을 뜻하지 않습니다."},
    planBackground:{...OSM_PLAN, id:"au-plan", tiles:"/ign/maps/au-plan/{z}/{x}/{y}", bounds:AU_BOUNDS},
    satelliteBackground:{id:"au-imagery", tiles:"/ign/maps/world/{z}/{x}/{y}", bounds:AU_BOUNDS, maxzoom:18,
      attribution:"Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community"},
    elevation:{tiles:`/tiles/${id}-terrain/{z}/{x}/{y}.png`, bounds,
      encoding:"terrarium", maxzoom:13, tileSize:256,
      attribution:'<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
    terrain:{view3d:true, dem:true, analysis:false, profile:false},
    overlays:geology ? ["soil"] : ["domaines"], chips:["origin"], appellationKind:"none", features:[],
  };
}

export const REGIONS: Record<RegionId, RegionConfig> = {
  ...GERMANY_REGIONS,
  ...PORTUGAL_REGIONS,
  ...AUSTRIA_REGIONS,
  ...ITALY_REGIONS,
  ...SOUTH_AMERICA_REGIONS,
  ...SOUTH_AFRICA_REGIONS,
  ...NEW_ZEALAND_REGIONS,
  barolo: {
    overviewAnchor: "right",
    ...ITALY_EXPLORATION, satelliteBackground:PIEMONTE_IMAGERY, id:"barolo", name:"바롤로", box:[7.88,44.54,8.08,44.69],
    overviewLabels:[{id:"origin",name:"바롤로",center:[7.96,44.61]}],
    municipalBoundary:{url:"/data/barolo-municipalities.geojson",sourceUrl:"https://geoservices.csi.it/ms/wfs/taims/rp-01/taimswfs/bdtre_amm",attribution:"Regione Piemonte · BDTRE · CC BY 4.0",note:"규정의 생산구역에 전부 포함되는 3개 코뮌의 행정 경계만 표시합니다. 전체 DOCG 경계·포도밭 재배 적격성·소유 경계가 아닙니다.",legend:{name:"행정 경계",title:"코뮌 행정 경계",items:[[P.blueGrey,"Comune"]],note:"생산구역에 전부 포함되는 코뮌만 표시합니다. 일부만 포함되는 코뮌은 생략되어 있으며, 전체 DOCG·MGA·개별 밭·소유 경계가 아닙니다."}},
    boundary:{url:"/data/barolo-boundary.geojson",color:P.terracotta,attribution:'<a href="https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67">Regione Piemonte · DOC/DOCG production zones · CC BY 4.0</a>'},
    legendLayers:["barolo-boundary-outline","barolo-boundary-fill"],areaLabel:"산지·지리 구역",areaHint:"",
    areaLegend:{name:"산지 경계",title:"DOCG 생산구역",items:[[P.terracotta,"Barolo DOCG"]],note:"공식 생산구역 경계입니다. MGA 세부 구역·개별 밭의 재배 적격성·소유 경계와는 다릅니다."},
    geographicalBoundaries:PIEMONTE_MGA, originClassification:ORIGINS["barolo"],
  },
  barbaresco: {
    overviewAnchor: "left",
    ...ITALY_EXPLORATION, satelliteBackground:PIEMONTE_IMAGERY, id:"barbaresco", name:"바르바레스코", box:[8.01,44.65,8.15,44.75],
    overviewLabels:[{id:"origin",name:"바르바레스코",center:[8.08,44.70]}],
    municipalBoundary:{url:"/data/barbaresco-municipalities.geojson",sourceUrl:"https://geoservices.csi.it/ms/wfs/taims/rp-01/taimswfs/bdtre_amm",attribution:"Regione Piemonte · BDTRE · CC BY 4.0",note:"규정의 생산구역에 전부 포함되는 3개 코뮌의 행정 경계만 표시합니다. 전체 DOCG 경계·포도밭 재배 적격성·소유 경계가 아닙니다.",legend:{name:"행정 경계",title:"코뮌 행정 경계",items:[[P.blueGrey,"Comune"]],note:"생산구역에 전부 포함되는 코뮌만 표시합니다. 일부만 포함되는 코뮌은 생략되어 있으며, 전체 DOCG·MGA·개별 밭·소유 경계가 아닙니다."}},
    boundary:{url:"/data/barbaresco-boundary.geojson",color:P.pine,attribution:'<a href="https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67">Regione Piemonte · DOC/DOCG production zones · CC BY 4.0</a>'},
    legendLayers:["barbaresco-boundary-outline","barbaresco-boundary-fill"],areaLabel:"산지·지리 구역",areaHint:"",
    areaLegend:{name:"산지 경계",title:"DOCG 생산구역",items:[[P.pine,"Barbaresco DOCG"]],note:"공식 생산구역 경계입니다. MGA 세부 구역·개별 밭의 재배 적격성·소유 경계와는 다릅니다."},
    geographicalBoundaries:PIEMONTE_MGA, originClassification:ORIGINS["barbaresco"],
  },
  "chianti-classico": {
    overviewAnchor: "left",
    ...ITALY_EXPLORATION,
    boundary:{url:"/data/chianti-classico-boundary.geojson",color:P.gold,attribution:'<a href="https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip">Regione Toscana · Zone di produzione vini · CC BY 4.0</a>'},
    geographicalBoundaries:{id:"italy-units",tiles:"/tiles/italy-geography/italy-geographical-units/{z}/{x}/{y}.mvt",bounds:[11.0,43.2,11.7,43.85],url:"/data/italy-geographical-units.geojson",attribution:'<a href="https://www502.regione.toscana.it/geoscopio/download/tematici/ambiti_amministrativi/ambiti_amministrativi.zip">Regione Toscana · Ambiti Amministrativi · CC BY 4.0 · five derived UGA</a> · <a href="https://www.chianticlassico.com/territorio/uga/">Consorzio · six georeferenced reference UGA</a>',legend:{name:"UGA",title:"UGA · 지리 구분",items:[[P.chalk,"UGA · 지리 구분"]],note:"5개 구역은 GIS 경계, ≈ 6개 구역은 협회 도식 지도를 옮긴 추정 경계입니다. 품질 등급이나 소유 경계가 아닙니다."}},
    areaLabel:"산지·지리 구역",areaHint:"",legendLayers:["chianti-classico-boundary-fill","chianti-classico-boundary-outline"],areaLegend:{name:"산지 경계",title:"산지 경계",items:[[P.gold,"Chianti Classico DOCG"]],note:"공식 생산구역 GIS입니다. 개별 포도밭의 등록·재배 적격성이나 소유 경계를 뜻하지 않습니다."},
    satelliteBackground:TOSCANA_IMAGERY, id:"chianti-classico", name:"키안티 클라시코", box:[11.10,43.30,11.60,43.73],
    overviewLabels:[{id:"origin",name:"키안티 클라시코",center:[11.35,43.52]}],
    originClassification:ORIGINS["chianti-classico"],
  },
  "barossa": { overviewAnchor: "bottom", ...australianGI("barossa", "바로사", [138.73, -34.82, 139.28, -34.29], [138.93, -34.39],
    [138.3, -35.2, 139.7, -33.9], [[P.ochre, "Barossa Valley"], [P.pine, "Eden Valley"], [P.mutedWine, "High Eden"]]) },
  "adelaide-hills": { overviewAnchor: "left", ...australianGI("adelaide-hills", "애들레이드 힐스", [138.56, -35.36, 139.1, -34.67], [138.83, -35.1],
    [138.2, -35.8, 139.5, -34.3], [[P.ochre, "Lenswood"], [P.pine, "Piccadilly Valley"]], sarig("adelaide-hills")) },
  "mclaren-vale": { overviewAnchor: "right", ...australianGI("mclaren-vale", "맥라렌 베일", [138.43, -35.36, 138.71, -35.03], [138.55, -35.2],
    [137.9, -35.9, 139.2, -34.5], [], sarig("mclaren-vale", ["화성암"])) },
  "margaret-river": { overviewAnchor: "right", ...australianGI("margaret-river", "마거릿 리버", [114.96, -34.39, 115.32, -33.51], [115.1, -33.95],
    [114.4, -34.9, 115.9, -33], []) },
  "yarra-valley": australianGI("yarra-valley", "야라 밸리", [145.07, -38, 146.18, -37.43], [145.45, -37.7],
    [144.6, -38.5, 146.7, -36.9], []),
  tasmania: australianGI("tasmania", "태즈메이니아", [143.8, -43.76, 148.52, -39.17], [146.6, -41.9],
    [143.3, -44.3, 149, -38.7], []),
  "hunter": australianGI("hunter", "헌터", [149.65, -33.16, 151.85, -31.58], [150.8, -32.47],
    [149.2, -33.6, 152.3, -31.2], [[P.ochre, "Pokolbin"], [P.pine, "Broke Fordwich"], [P.mutedWine, "Upper Hunter Valley"]]),
  "great-southern": { overviewAnchor: "left", ...australianGI("great-southern", "그레이트 서던", [116.55,-35.16,118.94,-34.10], [117.74,-34.32],
    [116,-35.7,119.5,-33.6], [[P.ochre,"Albany"], [P.pine,"Denmark"], [P.olive,"Frankland River"],
      [P.mutedWine,"Mount Barker"], [P.mauve,"Porongurup"]]) },
  etna: {
    overviewAnchor: "top",
    boundary:{url:"/data/etna-doc-reference.geojson",color:P.gold,approx:true,maxzoom:11,attribution:'<a href="https://wineinsicilycom.cdn-immedia.net/wp-content/uploads/2022/02/EXE_MAPPA_DOC_ETNA_IT.pdf">Consorzio Etna DOC · georeferenced overview reference</a>'},
    ...ITALY_EXPLORATION, satelliteBackground:{id:"it-etna-imagery",tiles:"/ign/maps/world/{z}/{x}/{y}",bounds:[14.78,37.56,15.25,37.99],maxzoom:19,attribution:'Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community'}, id:"etna", name:"에트나", box:[14.78,37.56,15.25,37.99],
    overviewLabels:[{id:"origin",name:"에트나",center:[15.04,37.80]}],
    geographicalBoundaries:{id:"etna-contrada",tiles:"/tiles/italy-geography/etna-contrada-reference/{z}/{x}/{y}.mvt",bounds:[14.78,37.56,15.25,37.99],minzoom:7,labelMinzoom:8,color:P.ochre,fillOpacity:0.25,url:"/data/etna-contrada-reference.geojson",attribution:'<a href="https://oraziocampoli.com/italian-wine-map/">Orazio Campoli · reconstructed reference Contrada</a> · <a href="https://indigenousselections.com/wp-content/uploads/2024/08/Cottanera-Contrade-Map-2-page.pdf">Cottanera · georeferenced promotional map</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a>',legend:{name:"Contrada",title:"Contrada · 참고 경계",items:[[P.ochre,"≈ 재구성 참고 구역"]],note:"제3자가 재구성한 일부 참고 구역입니다. 공식 법정 경계·품질 등급·소유 경계가 아닙니다."}},
    areaLabel:"산지·지리 구역",areaHint:"",
    legendLayers:["etna-boundary-fill","etna-boundary-outline"],areaLegend:{name:"산지 참고 범위",title:"산지 참고 범위",items:[[P.gold,"≈ Etna DOC · 개요"]],note:"협회 개요 지도를 옮긴 근사 범위입니다. 대조점에서 약 289~621m 차이가 있으며 법정 경계나 밭의 인증·소유 경계가 아닙니다. 상세 확대에서는 숨깁니다."},
    originClassification:ORIGINS["etna"],
  },
  ribera: {
    overviewAnchor: "top",
    municipalBoundary:{sourceUrl:"https://servicios.itacyl.es/arcgis/rest/services/MCSNCyL/MapServer/1",url:"/data/ribera-municipalities.geojson",attribution:"ITACyL · SIGPAC municipal reference boundaries"},
    originInfo:riberaInfo, id:"ribera", name:"리베라 델 두에로", box:[-4.43,41.41,-3.09,41.88],
    boundary:{url:"/data/ribera-boundary.geojson",color:P.mauve,attribution:'<a href="https://atlas.itacyl.es/descarga">©Junta de Castilla y León · ITACyL · 2020</a>'},
    areaLabel:"DO 산지 경계",areaLegend:{name:"DO 산지 경계",title:"DO 산지 경계",items:[[P.mauve,"Ribera del Duero DO"]],note:"2020년 공식 참고 경계입니다. 개별 포도밭·소유 경계가 아닙니다."},
    legendLayers:["ribera-boundary-fill","ribera-boundary-outline"],
    pointLegendLayers:["ribera-municipal-boundary-outline"],
    pointLegend:{name:"행정 경계·재배 구획",title:"행정 경계·재배 구획",items:[[P.blueGrey,"행정 경계"],[P.chalk,"포도 재배 구획 · SIGPAC 2025"]],note:"행정 경계와 재배 구획은 DO 등급·생산자 소유 경계가 아닙니다."},
    overlays:["domaines"],chips:[],appellationKind:"climat",features:[],
    elevation:{tiles:"/tiles/ribera-terrain/{z}/{x}/{y}",bounds:[-4.6,41.3,-2.9,42],encoding:"terrarium",maxzoom:15,tileSize:256,attribution:'<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  rioja: {
    overviewAnchor: "bottom",
    classification: "zone",
    municipalBoundary:{sourceUrl:"https://api-features.ign.es/collections/administrativeunit",url:"/data/rioja-municipalities.geojson",attribution:'<a href="https://www.ign.es/">© IGN España · CC BY 4.0</a>',note:"규정(pliego)에 생산지로 기재된 시·읍(municipio)의 행정 경계입니다. 이 이름은 'Vino de [municipio]' 표기에 쓰일 수 있습니다. 포도밭·소유 경계가 아닙니다.",legend:{name:"행정 경계",title:"Municipio 행정 경계",items:[[P.blueGrey,"규정 기재 municipio"]],note:"행정 경계이며 포도밭·소유 경계가 아닙니다."}},
    originInfo:riojaInfo, originUnitsNote:"규정(pliego)에 생산지로 기재된 지명입니다. 지도에는 각 지명이 속한 municipio의 행정 경계를 그렸으며(El Ternero 엔클레이브 제외), 포도밭·소유 경계나 품질 등급을 뜻하지 않습니다.", id:"rioja", name:"리오하", box:[-3.1,41.95,-1.7,42.72],
    boundary:{url:"/data/rioja-boundary.geojson",color:P.straw,attribution:'<a href="https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos">© Ministerio de Agricultura, Pesca y Alimentación · CC BY 4.0</a> · <a href="https://www.ign.es/">IGN España · CC BY 4.0</a>'},
    areaLabel:"DOCa·지역 경계",areaLegend:{name:"DOCa·지역 경계",title:"DOCa Rioja · 3개 지역",items:[[P.straw,"DOCa Rioja 외곽 · MAPA"],[P.terracotta,"Rioja Alta"],[P.slate,"Rioja Alavesa"],[P.ochre,"Rioja Oriental"]],note:"외곽은 농림부(MAPA) 2014년 공식 지도이며 Miranda de Ebro 전체를 포함합니다(규정은 El Ternero 엔클레이브만 포함). 3개 지역은 규정에 나열된 municipio 경계를 합친 것으로, 색은 품질 등급이 아닙니다. Viñedo Singular 경계는 아직 표시하지 않습니다."},
    legendLayers:["rioja-boundary-fill","rioja-boundary-outline"],
    overlays:[],chips:[],appellationKind:"none",features:[],
    elevation:{tiles:"/tiles/rioja-terrain/{z}/{x}/{y}",bounds:[-3.3,41.8,-1.5,42.9],encoding:"terrarium",maxzoom:15,tileSize:256,attribution:'<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  galicia: {
    classification: "do",
    originInfo: {labelGuides: galiciaLabels},
    terroir: galiciaTerroir,
    id:"galicia", name:"갈리시아", box:[-9.02,41.76,-6.65,42.98], mobilePadding:20,
    boundary:{
      url:"/data/galicia-boundary.geojson", byOrigin:true, color:P.straw,
      attribution:'<a href="https://b2w.wine">DO outlines: Simone Popov and Ben Baranowski</a> · <a href="https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos">Rías Baixas DO outline: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014</a>',
    },
    areaLabel:"DO 산지 경계", legendLayers:["galicia-boundary-fill","galicia-boundary-outline"],
    areaLegend:{name:"갈리시아 DO",title:"갈리시아 DO",items:[
      [P.slate,"Rías Baixas"],[P.clay,"Ribeira Sacra"],[P.sage,"Ribeiro"],[P.mauve,"Valdeorras"],[P.ochre,"Monterrei"],
    ],note:"색은 산지 구분이며 품질 등급이 아닙니다. Rías Baixas DO outline: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014"},
    geographicalBoundaries:{
      id:"galicia-subzones",url:"/data/galicia-subzones.geojson",minzoom:6,labelMinzoom:REGION_NAMES_END,color:P.gold,fillOpacity:0.16,
      attribution:'<a href="https://b2w.wine">Expert notes & subzone outlines: Simone Popov & Ben Baranowski (b2w.wine)</a>',
      legend:{name:"서브존",title:"서브존",items:[[P.gold,"≈ 서브존 · 참고 경계"]],note:"점선은 서브존의 참고 경계입니다. 법정 경계나 포도밭의 소유 범위가 아닙니다. Expert notes & subzone outlines: Simone Popov & Ben Baranowski (b2w.wine)"},
    },
    overlays:["domaines"],chips:["origin","terroir","expertTour"],appellationKind:"none",features:[],
    elevation:{tiles:"/tiles/galicia-terrain/{z}/{x}/{y}",bounds:[-9.27,41.56,-6.4,43.18],encoding:"terrarium",maxzoom:16,tileSize:256,attribution:'<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  priorat: {
    overviewAnchor: "top",
    classification: "village",
    id:"priorat", name:"프리오랏", box:[0.70,41.13,0.93,41.29],
    // MAPA CDZ_Vinos DO70 (CC BY 4.0, March 2014), the same collection as the Rioja ring.
    // It covers Falset and El Molar whole and overlaps MAPA Montsant. The April 2026 pliego
    // includes only parts of those two municipalities and describes a smaller area. The ring is
    // the published 2014 polygon, not a municipal union or a trace of the limits raster.
    // The name yields at zoom 10; the ring stays. docs/priorat-doq-boundary-2026-12-13.json
    boundary:{url:"/data/priorat-boundary.geojson",color:P.terracotta,labelMaxzoom:10,attribution:'<a href="https://www.mapa.gob.es/es/cartografia-y-sig/ide/descargas/alimentacion/vinos">Boundary: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014 revision</a>. 2014 delimitation; the 2026 rules define a smaller area.'},
    areaLabel:"원산지 5단계", appellationLabel:"원산지 5단계",
    areaLegend:{name:"와인 마을 구역",title:"와인 마을 구역",items:PRIORAT_VILLAGES.map((v,i)=>[PRIORAT_COLORS[i],v.name]),note:"색상은 품질 등급을 뜻하지 않습니다. 외곽은 2014년 경계입니다. Boundary: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014 revision. 2026년 규정은 더 좁은 생산구역을 정합니다."},
    legendLayers:["priorat-fill","priorat-outline"], overlays:["domaines"], chips:["appellations"],
    pointLegendLayers:["priorat-paratge-outline","priorat-paratge-label","priorat-classified-fill","priorat-classified-outline"],
    pointLegend:{name:"원산지 5단계",title:"원산지 5단계",items:[[P.clay,"DOQ 외곽·제외 구역"],[P.chalk,"파라헤 경계"],[P.terracotta,"Vinya Classificada"],[P.wine,"Gran Vinya Classificada"],[P.gold,"도형 확인 필요"]],note:"상위 등급 경계는 2022년 명부와 대조한 참고 자료입니다."},
    appellationKind:"priorat",features:["priorat"],
    elevation:{tiles:"/tiles/priorat-terrain/{z}/{x}/{y}",bounds:[0.5,40.98,1.13,41.44],encoding:"terrarium",maxzoom:16,attribution:'<a href="https://www.icgc.cat/en/Tools-and-viewers/Viewers/ContextMaps">ICGC · terrain 5 m · CC BY 4.0</a> · <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  champagne: {
    classification: "cru",
    legendLayers: ["cp-commune", "cp-commune-outline", "cp-lieu-outline", "cp-parcel-line"],
    id: "champagne", name: "상파뉴", box: [3.2, 47.85, 4.95, 49.4],
    areaLabel: "코뮌·지적 필지·포도 재배 구역",
    areaLegend: { name: "경계 종류", title: "경계 종류", items: [...districts.map(d=>[d.color,d.ko] as [string,string]), [P.stone, "지역 분류 미확인"]], note: "공식 AOC 경계가 아닙니다" },
    pointLegendLayers: ["cp-cru-fill", "cp-cru-outline"],
    pointLegend: { name: "크뤼 명칭", title: "크뤼 명칭", items: [[P.wine, "그랑 크뤼"], [P.ochre, "프르미에 크뤼"]], note: "승인 규정이 적시한 역사적 마을 영역입니다. 선택한 필지나 와인의 자격을 자동으로 판정하지 않습니다." },
    appellationKind: "climat", parcelExplorer: true, overlays: ["crus"], chips: [], features: ["parcel", "champagne-lieu", "commune", "district", "champagne-cru"],
    elevation: FRANCE_ELEVATION,
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
  },
  burgundy: {
    // Union of /api/climats entry bounds for region "cote-nuits".
    focusBoxes: { "cote-de-nuits": [4.832517, 47.082208, 5.006969, 47.307854] },
    classification: "grade",
    villageTree: true,
    legendLayers: ["aoc-fill", "aoc-outline"],
    id: "burgundy",
    name: "부르고뉴",
    box: [3.55, 46.25, 5.15, 47.95],
    areaLabel: "등급 색칠",
    areaLegend: { name: "등급", title: "등급", items: GRADES.map((g) => [gradeColor[g], SHORT_GRADE[g] ?? gradeLabel[g]]) },
    overlays: ["lieuxdits", "domaines", "soil", "hydro"],
    chips: ["appellations", "tour", "history"],
    appellationKind: "climat",
    features: ["lieudit"],
    canopy: { url: "/api/canopy/index.json" },
    elevation: FRANCE_ELEVATION,
    terrain: { view3d: true, dem: true, analysis: true, profile: true },
  },
  bordeaux: {
    classification: "district",
    legendLayers: ["bx-exclusive-fill", "bx-fill", "bx-parent-outline", "bx-outline"],
    id: "bordeaux",
    name: "보르도",
    overviewLabels: [
      { id: "medoc", name: "메독", center: [-0.81, 45.15] },
      { id: "graves", name: "그라브·소테른", center: [-0.48, 44.55] },
      { id: "libournais", name: "리부르네", center: [-0.12, 44.97] },
      { id: "blaye", name: "블라이·부르", center: [-0.52, 45.15] },
      { id: "entre-deux-mers", name: "앙트르 되 메르", center: [-0.14, 44.72] },
    ],
    box: [-1.05, 44.45, 0.1, 45.35],
    areaLabel: "AOC 구역 색칠",
    areaLegend: { name: "AOC 구역", title: "AOC", items: BX_REGION_LEGEND.map(([k, l]) => [BX_REGION_COLOR[k], l]), note: "마을 AOC는 색으로, 그것을 포함하는 상위 아펠라시옹은 경계선만 표시합니다" },
    pointLegendLayers: ["chateau-dot"],
    pointLegend: {
      name: "샤토 등급",
      title: "샤토",
      round: true,
      items: [
        [CHATEAU_TOP, "1등급·A"],
        [CHATEAU_MID, "2–3등급·B"],
        [CHATEAU_LOW, "4–5등급·GCC"],
        [CHATEAU_CC, "그라브 CC"],
      ],
    },
    overlays: ["soil", "hydro"],
    chips: ["appellations", "chateauClasses"],
    appellationKind: "bx",
    features: ["chateau", "bx"],
    elevation: FRANCE_ELEVATION,
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
  },
  rhone: {
    classification: "category",
    legendLayers: ["rh-fill", "rh-outline"],
    overviewLabels: [
      { id: "north", name: "북부 론", center: [4.78, 45.17] },
      { id: "south", name: "남부 론", center: [4.86, 44.14] },
    ],
    id: "rhone", name: "론", box: [3.8, 43.45, 5.85, 45.65],
    areaLabel: "AOC 구역 색칠",
    areaLegend: { name: "론 AOC", title: "AOC 분류", items: Object.values(RHONE_CATEGORIES).map((c) => [c.color, c.label]), note: "기타 AOC는 낮은 등급을 뜻하지 않음" },
    appellationKind: "rh",
    overlays: ["soil", "hydro", "lieuxdits", "domaines"], chips: ["appellations"], features: ["rh"],
    elevation: FRANCE_ELEVATION,
    terrain: { view3d: true, dem: true, analysis: true, profile: true },
  },
  ...FRANCE_REGIONS,
  napa: {
    overviewAnchor: "left",
    avaColor: AVA_COLORS.napa,
    legendLayers: ["ava-fill", "ava-outline"],
    id: "napa", parentAVA: "ava-9-23", name: "나파 밸리", box: [-122.8,38.1,-122.05,38.8],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[[AVA_COLORS.napa,"나파 밸리"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  sonoma: {
    overviewAnchor: "right",
    avaColor: AVA_COLORS.sonoma,
    legendLayers: ["ava-fill", "ava-outline"],
    id: "sonoma", name: "소노마", box: [-123.6,38.05,-122.3,38.95],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[[AVA_COLORS.sonoma,"소노마"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  willamette: {
    avaColor: AVA_COLORS.willamette,
    avaBoundaryColor: P.straw,
    avaBoundaryWidthBoost: 0.45,
    legendLayers: ["ava-fill", "ava-outline"],
    id: "willamette", parentAVA: "ava-9-90", name: "오리건 · 윌래밋 밸리", box: [-123.8,43.5,-122.05,45.85],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[[AVA_COLORS.willamette,"오리건 · 윌래밋 밸리"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  ...US_REGIONS,
};

export const REGION_LIST: RegionConfig[] = [REGIONS.burgundy, REGIONS.bordeaux, REGIONS.rhone, REGIONS.champagne, ...Object.values(FRANCE_REGIONS), REGIONS.napa, REGIONS.sonoma, REGIONS.willamette, ...Object.values(US_REGIONS), REGIONS.priorat, REGIONS.ribera, REGIONS.rioja, REGIONS.galicia, ...Object.values(PORTUGAL_REGIONS), REGIONS.barolo, REGIONS.barbaresco, REGIONS["chianti-classico"], REGIONS.etna, ...Object.values(ITALY_REGIONS), ...Object.values(GERMANY_REGIONS), ...Object.values(AUSTRIA_REGIONS), ...Object.values(SOUTH_AMERICA_REGIONS), ...Object.values(SOUTH_AFRICA_REGIONS), REGIONS["great-southern"], REGIONS.barossa, REGIONS["adelaide-hills"], REGIONS.hunter, REGIONS["mclaren-vale"], REGIONS["margaret-river"], REGIONS["yarra-valley"], REGIONS.tasmania, ...Object.values(NEW_ZEALAND_REGIONS)];

export const regionGeographies = (r: RegionConfig) => [r.geographicalBoundaries, ...(r.moreGeographicalBoundaries ?? [])].filter(g => g != null);

export const GEOLOGY_LAYERS = REGION_LIST.flatMap(r => r.geology ? [r.geology] : []);
export const AVA_REGIONS = REGION_LIST.filter(r => r.appellationKind === "ava");

/** Region of the climat index (INAO Burgundy climats, tour, history, villages). */
export const CLIMAT_REGION: RegionId = "burgundy";

/** The region a map feature belongs to, if any. */
export const regionOf = (kind: FeatureKind): RegionId | null => REGION_LIST.find((r) => r.features.includes(kind))?.id ?? null;

export function geographyPick(kind: FeatureKind, id: string): string[] {
  // A name alone has no outline to highlight.
  if (ORIGINS[kind === "origin-unit" ? originUnit(id)?.origin_id ?? "" : id]?.names_only) return [];
  if (kind === "origin-unit") return [id];
  if (kind !== "origin") return [];
  const region = ORIGINS[id]?.region_id as RegionId;
  return REGIONS[region]?.boundary?.byOrigin ? [id] : [];
}
