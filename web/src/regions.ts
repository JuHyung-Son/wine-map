import riberaInfo from "./data/ribera.json";
import {PRIORAT_COLORS,PRIORAT_VILLAGES,type PrioratIndex} from "./priorat";
import { districts } from "./champagneGuide";
import { RHONE_CATEGORIES } from "./rhone";
import { GRADES, gradeColor, gradeLabel } from "./grades";
import { BX_REGION_COLOR, BX_REGION_LEGEND, CHATEAU_CC, CHATEAU_LOW, CHATEAU_MID, CHATEAU_TOP } from "./map/extraLayers";
import type { FeatureKind } from "./map/MapView";
import type { BBox } from "./tree";

/**
 * Per-region settings. Each wine region grades differently (Burgundy grades
 * vineyards, Bordeaux grades châteaux) and has different data, so everything
 * the UI does differently by region is read from here instead of
 * `region === "..."` checks. A new region = a new entry (plus its data).
 */
export type RegionId = "ribera" | "priorat" | "burgundy" | "bordeaux" | "rhone" | "champagne" | "napa" | "willamette" | "sonoma";

/** A map overlay that needs region-specific data. */
export type RegionOverlay = "lieuxdits" | "domaines" | "soil" | "hydro";

/** Top navigation: AOC selector, story cards, château class filters. */
export type RegionChip = "tour" | "history" | "chateauClasses" | "appellations";

export interface LegendRow {
  name: string;
  title: string;
  items: [string, string][];
  round?: boolean;
  note?: string;
}

const AVA_COLORS = {napa: "#c66b4d", sonoma: "#d78b4d", willamette: "#ae7957"};

export interface RegionConfig {
  id: RegionId;
  priorat?: PrioratIndex;
  boundary?: {url:string; color:string; attribution:string};
  municipalBoundary?: {url:string; attribution:string; sourceUrl:string};
  originInfo?: typeof riberaInfo;
  name: string;
  /** camera box when switching to the region */
  box: BBox;
  /** Editorial label anchors, not legal boundaries; visible independently of selection. */
  overviewLabels?: { id: string; name: string; center: [number, number] }[];
  /** the "grades" overlay: its layer-card label and legend */
  areaLabel: string;
  areaLegend: LegendRow;
  /** Rendered layers that make this region’s area legend relevant. */
  legendLayers: string[];
  pointLegendLayers?: string[];
  /** point markers always shown (Bordeaux châteaux) */
  pointLegend?: LegendRow;
  /** overlays whose data exists for this region */
  overlays: RegionOverlay[];
  chips: RegionChip[];
  appellationKind: "priorat" | "climat" | "bx" | "rh" | "ava";
  basemapProvider?: "usgs";
  elevation?: {tiles:string; bounds:BBox; attribution:string; encoding?:"mapbox" | "terrarium"; maxzoom?:number; tileSize?:number};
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
    /** cross-section tool */
    profile: boolean;
  };
}

const SHORT_GRADE: Record<string, string> = { premier: "1er 크뤼" };

export const REGIONS: Record<RegionId, RegionConfig> = {
  ribera: {
    municipalBoundary:{sourceUrl:"https://servicios.itacyl.es/arcgis/rest/services/MCSNCyL/MapServer/1",url:"/data/ribera-municipalities.geojson",attribution:"ITACyL · SIGPAC municipal reference boundaries"},
    originInfo:riberaInfo, id:"ribera", name:"리베라 델 두에로", box:[-4.43,41.41,-3.09,41.88],
    boundary:{url:"/data/ribera-boundary.geojson",color:"#b48aee",attribution:'<a href="https://atlas.itacyl.es/descarga">©Junta de Castilla y León · ITACyL · 2020</a>'},
    areaLabel:"DO 산지 경계",areaLegend:{name:"DO 산지 경계",title:"DO 산지 경계",items:[["#b48aee","Ribera del Duero DO"]],note:"2020년 공식 참고 경계입니다. 개별 포도밭·소유 경계가 아닙니다."},
    legendLayers:["ribera-boundary-fill","ribera-boundary-outline"],
    pointLegendLayers:["ribera-municipal-boundary-outline"],
    pointLegend:{name:"행정 경계·재배 구획",title:"행정 경계·재배 구획",items:[["#d6baff","행정 경계"],["#eee3cd","포도 재배 구획 · SIGPAC 2025"]],note:"행정 경계와 재배 구획은 DO 등급·생산자 소유 경계가 아닙니다."},
    overlays:["domaines"],chips:[],appellationKind:"climat",features:[],
    elevation:{tiles:"/ign/maps/ribera-terrain/{z}/{x}/{y}",bounds:[-4.6,41.3,-2.9,42],encoding:"terrarium",maxzoom:15,tileSize:256,attribution:'<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  priorat: {
    id:"priorat", name:"프리오랏", box:[0.70,41.13,0.93,41.29],
    areaLabel:"원산지 5단계", appellationLabel:"원산지 5단계",
    areaLegend:{name:"와인 마을 구역",title:"와인 마을 구역",items:PRIORAT_VILLAGES.map((v,i)=>[PRIORAT_COLORS[i],v.name]),note:"색상은 품질 등급을 뜻하지 않습니다."},
    legendLayers:["priorat-fill","priorat-outline"], overlays:["domaines"], chips:["appellations"],
    pointLegendLayers:["priorat-paratge-outline","priorat-paratge-label","priorat-classified-fill","priorat-classified-outline"],
    pointLegend:{name:"원산지 5단계",title:"원산지 5단계",items:[["#d85548","DOQ 외곽·제외 구역"],["#eee3cd","파라헤 경계"],["#cf794c","Vinya Classificada"],["#8d2946","Gran Vinya Classificada"],["#f4c75e","도형 확인 필요"]],note:"상위 등급 경계는 2022년 명부와 대조한 참고 자료입니다."},
    appellationKind:"priorat",features:["priorat"],
    elevation:{tiles:"/ign/maps/cat-terrain/{z}/{x}/{y}",bounds:[0.15,40.4,3.4,42.9],encoding:"mapbox",maxzoom:16,attribution:'<a href="https://www.icgc.cat/en/Tools-and-viewers/Viewers/ContextMaps">ICGC · terrain 5 m · CC BY 4.0</a>'},
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  champagne: {
    legendLayers: ["cp-commune", "cp-commune-outline", "cp-parcel-line"],
    id: "champagne", name: "상파뉴", box: [3.2, 47.85, 4.95, 49.4],
    areaLabel: "코뮌·지적 필지·포도 재배 구역",
    areaLegend: { name: "경계 종류", title: "경계 종류", items: [...districts.map(d=>[d.color,d.ko] as [string,string]), ["#a6a09a", "지역 분류 미확인"]], note: "공식 AOC 경계가 아닙니다" },
    appellationKind: "climat", parcelExplorer: true, overlays: [], chips: [], features: ["parcel", "commune", "district"],
    terrain: { view3d: false, dem: false, analysis: false, profile: false },
  },
  burgundy: {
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
    terrain: { view3d: true, dem: true, analysis: true, profile: true },
  },
  bordeaux: {
    legendLayers: ["bx-fill", "bx-outline"],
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
    areaLegend: { name: "AOC 구역", title: "AOC", items: BX_REGION_LEGEND.map(([k, l]) => [BX_REGION_COLOR[k], l]), note: "진할수록 마을 AOC" },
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
    terrain: { view3d: true, dem: false, analysis: false, profile: false },
  },
  rhone: {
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
    terrain: { view3d: true, dem: true, analysis: true, profile: true },
  },
  napa: {
    avaColor: AVA_COLORS.napa,
    legendLayers: ["ava-fill", "ava-outline"],
    id: "napa", parentAVA: "ava-9-23", name: "나파 밸리", box: [-122.8,38.1,-122.05,38.8],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[[AVA_COLORS.napa,"나파 밸리"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  sonoma: {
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
    avaBoundaryColor: "#ead5be",
    avaBoundaryWidthBoost: 0.45,
    legendLayers: ["ava-fill", "ava-outline"],
    id: "willamette", parentAVA: "ava-9-90", name: "오리건 · 윌래밋 밸리", box: [-123.8,43.5,-122.05,45.85],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[[AVA_COLORS.willamette,"오리건 · 윌래밋 밸리"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
};

export const REGION_LIST: RegionConfig[] = [REGIONS.burgundy, REGIONS.bordeaux, REGIONS.rhone, REGIONS.champagne, REGIONS.napa, REGIONS.sonoma, REGIONS.willamette, REGIONS.priorat, REGIONS.ribera];

export const AVA_REGIONS = REGION_LIST.filter(r => r.appellationKind === "ava");

/** Region of the climat index (INAO Burgundy climats, tour, history, villages). */
export const CLIMAT_REGION: RegionId = "burgundy";

/** The region a map feature belongs to, if any. */
export const regionOf = (kind: FeatureKind): RegionId | null => REGION_LIST.find((r) => r.features.includes(kind))?.id ?? null;
