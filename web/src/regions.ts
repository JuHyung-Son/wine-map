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
export type RegionId = "burgundy" | "bordeaux" | "rhone";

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
  /** the "grades" overlay: its layer-card label and legend */
  areaLabel: string;
  areaLegend: LegendRow;
  /** point markers always shown (Bordeaux châteaux) */
  pointLegend?: LegendRow;
  /** overlays whose data exists for this region */
  overlays: RegionOverlay[];
  chips: RegionChip[];
  appellationKind: "climat" | "bx" | "rh";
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
  burgundy: {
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
    id: "bordeaux",
    name: "보르도",
    box: [-1.05, 44.45, 0.1, 45.35],
    areaLabel: "AOC 구역 색칠",
    areaLegend: { name: "AOC 구역", title: "AOC", items: BX_REGION_LEGEND.map(([k, l]) => [BX_REGION_COLOR[k], l]), note: "진할수록 마을 AOC" },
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
    id: "rhone", name: "론", box: [3.8, 43.45, 5.85, 45.65],
    areaLabel: "AOC 구역 색칠",
    areaLegend: { name: "론 AOC", title: "AOC 분류", items: Object.values(RHONE_CATEGORIES).map((c) => [c.color, c.label]), note: "기타 AOC는 낮은 등급을 뜻하지 않음" },
    appellationKind: "rh",
    overlays: ["soil", "hydro", "lieuxdits", "domaines"], chips: ["appellations"], features: ["rh"],
    terrain: { view3d: true, dem: true, analysis: true, profile: true },
  },
};

export const REGION_LIST: RegionConfig[] = Object.values(REGIONS);

/** Region of the climat index (INAO Burgundy climats, tour, history, villages). */
export const CLIMAT_REGION: RegionId = "burgundy";

/** The region a map feature belongs to, if any. */
export const regionOf = (kind: FeatureKind): RegionId | null => REGION_LIST.find((r) => r.features.includes(kind))?.id ?? null;
