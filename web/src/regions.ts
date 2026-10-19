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
export type RegionId = "burgundy" | "bordeaux" | "rhone" | "champagne" | "napa" | "willamette" | "sonoma";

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

export interface RegionConfig {
  id: RegionId;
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
  appellationKind: "climat" | "bx" | "rh" | "ava";
  basemapProvider?: "usgs";
  elevation?: {tiles:string; bounds:BBox};
  appellationLabel?: "AVA";
  parentAVA?: string;
  vineyardData?: boolean;
  vineyardAttribution?: string;
  avaLabels?: { id: string; name: string; center: [number, number] }[];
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
    legendLayers: ["ava-fill", "ava-outline"],
    vineyardAttribution:'<a href="https://gis.napacounty.gov/">Napa County · registered agricultural fields</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · <a href="/api/us-vineyards/napa">GeoJSON</a>',
    id: "napa", parentAVA: "ava-9-23", name: "나파 밸리", box: [-122.8,38.1,-122.05,38.8],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[["#ffc857","전체 AVA"],["#55e6ff","하위·중첩 AVA"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  sonoma: {
    legendLayers: ["ava-fill", "ava-outline"],
    vineyardAttribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · <a href="/api/us-vineyards/sonoma">GeoJSON</a>',
    id: "sonoma", name: "소노마", box: [-123.6,38.05,-122.3,38.95],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[["#55e6ff","AVA 구역"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
  willamette: {
    legendLayers: ["ava-fill", "ava-outline"],
    vineyardAttribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · <a href="/api/us-vineyards/willamette">GeoJSON</a>',
    id: "willamette", parentAVA: "ava-9-90", name: "오리건 · 윌래밋 밸리", box: [-123.8,43.5,-122.05,45.85],
    areaLabel: "AVA 구역", areaLegend: {name:"AVA",title:"AVA 구역",items:[["#ffc857","전체 AVA"],["#55e6ff","하위·중첩 AVA"]],note:"색상은 품질 등급을 뜻하지 않습니다."},
    appellationKind:"ava", appellationLabel:"AVA", basemapProvider:"usgs",
    overlays:[], chips:["appellations"], features:[],
    terrain:{view3d:true,dem:true,analysis:false,profile:false},
  },
};

export const REGION_LIST: RegionConfig[] = [REGIONS.burgundy, REGIONS.bordeaux, REGIONS.rhone, REGIONS.champagne, REGIONS.napa, REGIONS.sonoma, REGIONS.willamette];

/** Region of the climat index (INAO Burgundy climats, tour, history, villages). */
export const CLIMAT_REGION: RegionId = "burgundy";

/** The region a map feature belongs to, if any. */
export const regionOf = (kind: FeatureKind): RegionId | null => REGION_LIST.find((r) => r.features.includes(kind))?.id ?? null;
