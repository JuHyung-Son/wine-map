import { applyLegendFilters, resetLegendPaint, type LegendFilterState } from "./legendFilters";
import type { SunView } from "./sunlight";
import { applySunlight, clearSunlight } from "./sunlightLayer";
import { applyCyclones } from "./cycloneLayer";
import type { CycloneSeason } from "./cyclones";
import { viewportRegion } from "./regionViewport";
import { shouldEnableTerrain } from "./terrainMode";
import { collapseAttribution } from "./attribution";
import {bindProducerScale,metricScale} from "./producerScale";
import {bindSelection,type SelectionCache,type SelectionGeometry} from "./selection";
import {bindVineyardViewport} from "./vineyardViewport";
import {specificAVAs} from "./avaSelection";
import {readVisibleLegend, type VisibleLegend} from "./legend";
import { track } from "../analytics";
import { trackMapPerf } from "./mapPerf";
import { webgl2Available } from "./webgl";
import { WebglFallback } from "./WebglFallback";
import type { Camera } from "../library";
import type { ParcelViewport } from "../champagne";
import type { ChampagneMapData } from "./champagneLayers";
import { getLocale, translate, useLocale } from "../locale";
import { useCallback, useEffect, useRef, useState } from "react";
import { GEOLOGY_LAYERS, REGIONS, type RegionConfig } from "../regions";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, StyleSpecification } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Entry } from "../api";
import {
  compose, EMPTY_FC,
  overlaySources,
  HANGUL_FONTS,
  MAX_BOUNDS, usgsStyle,
  NO_SELECTION,
  PLAN_STYLE_URL,
  atlasStyle,
  fillScale,
  satelliteStyle,
  TERRAIN_EXAGGERATION,
  idsFilter, vineyardPickFilter,
  type Analysis,
  type Basemap,
  type Overlays,
  type Pick,
} from "./style";
import { appellationLabel, appellationLabelLayers, applyToggles, syncExtrusions, type LayerToggles } from "./extraLayers";
import { maxParallelImageRequests } from "./imageRequests";
import { registerRetryProtocol } from "./retry";
import { applyTilesOriginToStyle } from "./tileOrigin";
import { franceOverview } from "./franceLayers";
import { bindOverviewImagery } from "./regionBoundaryLayers";
import { bindViewportSources, fetchAVA, type LoadedSources } from "./viewportSources";
import { bordeauxStack } from "./bordeauxStack";
import { avaLabelHit, chooseMapHit, type MapHit } from "./pickHit";

const terroirHits = Object.values(REGIONS).filter(r => r.terroir).flatMap(r =>
  ["view", "view-label", "river-hit", "river-label"].map(layer => `${r.id}-terroir-${layer}`));
const originLabelLayers = Object.values(REGIONS).filter(r => r.boundary?.byOrigin).map(r => `${r.id}-boundary-label`);

export interface FocusRequest {
  bbox: [number, number, number, number];
  key: number;
  /** end in the 3D slope view */
  view3d?: boolean;
  overview?: boolean;
}

/** Map area covered by floating panels, in px. */
export interface Inset {
  left?: number;
  bottom?: number;
}

/** "producer" and "wine" belong to the region of their data, not of the kind */
export type FeatureKind = "terroir" | "origin" | "origin-unit" | "municipality" | "region" | "priorat" | "vineyard" | "ava" | "lieudit" | "chateau" | "bx" | "rh" | "fr" | "producer" | "wine" | "parcel" | "champagne-lieu" | "commune" | "district" | "champagne-cru";

interface Props {
  embed: boolean;
  franceAvailable?: boolean;
  pickingAnnotation?: boolean;
  filming?: boolean;
  sceneVersion?: number;
  sceneReload?: number;
  onStyleBusy?: (busy:boolean) => void;
  initialCamera?: Camera;
  initialBounds?: [number, number, number, number];
  initialTerrain?: boolean;
  onReady: (map: MLMap | null) => void;
  champagne?: ChampagneMapData;
  rhoneOutlines?: FeatureCollection;
  onViewport?: (view: ParcelViewport) => void;
  legendFilters: LegendFilterState;
  onLegend?: (legend:VisibleLegend) => void;
  basemap: Basemap;
  sunlight: SunView;
  /** cloud cover in percent, or null when unknown */
  cloud: number | null;
  cyclones: { data: CycloneSeason; instant: number } | null;
  onSunCamera: (camera: { bearing: number; pitch: number }) => void;
  config: RegionConfig;
  onManualRegion?: (id: RegionConfig["id"]) => void;
  terrain: boolean;
  terrainAvailable: boolean;
  /** no elevation grid for the region: 3D is a flat tilt that keeps the heading */
  flatTilt?: boolean;
  canopy?: RegionConfig["canopy"];
  selected: string | null;
  focus: FocusRequest | null;
  inset: Inset;
  entries: Map<string, Entry>;
  regions: FeatureCollection;
  analysis: Analysis;
  compare: string[];
  /** searched lieu-dit / Bordeaux appellation / château */
  pick: Pick;
  layers: LayerToggles;
  chateaux: FeatureCollection;
  domaines: FeatureCollection;
  overviewDotRegion?: RegionConfig["id"];
  /** names for hover popups of non-climat features */
  names: Map<string, string>;
  /** geology legend (Korean label, original text) by unit index */
  geolLegend: { ko: string; descr: string }[];
  /** a click on a lieu-dit, château or Bordeaux appellation */
  onPickFeature: (kind: FeatureKind, id: string, stack?: string[]) => void;
  /** profile line, its end points and hover marker */
  profile: FeatureCollection;
  /** profile drawing mode: clicks place line ends instead of selecting */
  drawing: boolean;
  onSelect: (id: string | null) => void;
  onTerrainChange: (on: boolean) => void;
  onDrawClick: (p: [number, number]) => void;
  onDrawMove: (p: [number, number]) => void;
  onToggleDraw: () => void;
  onExport: () => void;
  onFilm: () => void;
  onScene: () => void;
  /** true while the WebGL fallback is shown (unsupported or context lost) */
  onWebglFallback?: (failed: boolean) => void;
  /** True after the map's first load (style and visible tiles ready); false once it is removed. */
  onMapLoaded?: (loaded: boolean) => void;
}

/** Elevation-profile tool button (Google Earth's ruler, simplified). */
class ProfileControl implements maplibregl.IControl {
  private el = document.createElement("div");
  readonly button = document.createElement("button");
  constructor(onClick: () => void) {
    this.el.className = "maplibregl-ctrl maplibregl-ctrl-group profile-ctrl";
    this.button.type = "button";
    this.button.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 16 7.5 7l3.5 5 2.5-3.5L18 16z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M2 18.5h16" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
    this.button.addEventListener("click", onClick);
    this.el.append(this.button);
    this.set(false);
  }
  set(on: boolean) {
    this.button.title = translate(on ? "단면도 그리기 취소 (Esc)" : "단면도: 지도에 선을 그어 고도 보기");
    this.button.setAttribute("aria-label", this.button.title);
    this.button.setAttribute("aria-pressed", String(on));
  }
  onAdd() {
    return this.el;
  }
  onRemove() {
    this.el.remove();
  }
}

/** Google-Earth-style 2D/3D button, stacked with the zoom buttons. */
class TerrainControl implements maplibregl.IControl {
  private el = document.createElement("div");
  readonly button = document.createElement("button");
  constructor(onClick: () => void) {
    this.el.className = "maplibregl-ctrl maplibregl-ctrl-group terrain-ctrl";
    this.button.type = "button";
    this.button.textContent = "3D";
    this.button.addEventListener("click", onClick);
    this.el.append(this.button);
  }
  set(on: boolean) {
    this.button.textContent = on ? "2D" : "3D";
    this.button.title = translate(on ? "평면으로 보기" : "3D 지형 (경사면을 동쪽에서 바라봄)");
    this.button.setAttribute("aria-label", this.button.title);
    this.button.setAttribute("aria-pressed", String(on));
  }
  onAdd() {
    return this.el;
  }
  onRemove() {
    this.el.remove();
  }
}

/** Keep the same buttons and callbacks when switching between inline and folded tools. */
function creationTools(mobile: MediaQueryList, ...buttons: HTMLElement[]): maplibregl.IControl {
  const root = document.createElement("div");
  root.className = "maplibregl-ctrl creation-tools";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "maplibregl-ctrl-creation creation-toggle";
  toggle.title = translate("저장·제작");
  toggle.setAttribute("aria-label", toggle.title);
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-controls", "creation-actions");
  toggle.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
  const actions = document.createElement("div");
  actions.id = "creation-actions";
  actions.append(...buttons);
  root.append(toggle, actions);

  const close = () => {
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("focusin", outside);
    window.removeEventListener("keydown", escape, true);
  };
  const outside = (event: Event) => {
    if (!root.contains(event.target as Node)) close();
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopImmediatePropagation();
    close();
    toggle.focus();
  };
  toggle.addEventListener("click", () => {
    if (toggle.getAttribute("aria-expanded") === "true") return close();
    toggle.setAttribute("aria-expanded", "true");
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside);
    window.addEventListener("keydown", escape, true);
  });
  actions.addEventListener("click", () => {
    if (mobile.matches) {
      close();
      toggle.focus();
    }
  });
  mobile.addEventListener("change", close);
  return {
    onAdd: () => root,
    onRemove() {
      close();
      mobile.removeEventListener("change", close);
      root.remove();
    },
  };
}

let planStyle: Promise<StyleSpecification> | null = null;

// The bundled main chunk cannot locate the worker next to itself; point it
// at the copy Vite emits.
maplibregl.setWorkerUrl(workerUrl);
registerRetryProtocol(maplibregl);

function localBase(b: Basemap, config: RegionConfig) {
  if (config.basemapProvider === "usgs") return usgsStyle(b);
  if (b === "atlas") return atlasStyle();
  return b === "satellite" ? satelliteStyle() : null;
}

function baseStyle(b: Basemap, config: RegionConfig): Promise<StyleSpecification> {
  const local = localBase(b, config);
  if (local) return Promise.resolve(local);
  planStyle ??= fetch(PLAN_STYLE_URL).then((r) => {
    if (!r.ok) throw new Error(`Plan IGN style: ${r.status}`);
    return r.json() as Promise<StyleSpecification>;
  });
  return planStyle;
}

/** 3D view: look west onto the east-facing Côte. */
const VIEW_3D = { pitch: 60, bearing: -78 };

const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Move a boolean feature-state flag on the climat polygons from one id to another. */
function setFillState(map: maplibregl.Map, key: "hover", from: string | null, to: string | null) {
  if (from === to || !map.getSource("climats")) return;
  if (from) map.setFeatureState({ source: "climats", sourceLayer: "aoc", id: from }, { [key]: false });
  if (to) map.setFeatureState({ source: "climats", sourceLayer: "aoc", id: to }, { [key]: true });
}

export function MapView(props: Props) {
  const locale = useLocale();
  const { basemap, terrain, selected, focus, analysis, compare, profile, drawing, regions } = props;
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const selectionCache=useRef<SelectionCache>({areas:new Map(),lines:new Map()});
  const selectionGeometry=useRef<SelectionGeometry>({area:EMPTY_FC,line:EMPTY_FC});
  const resetHover = useRef(() => {});
  const state = useRef(props);
  state.current = props;
  const terrainCtl = useRef<TerrainControl | null>(null);
  const terrainFromPitch = useRef(false);
  const profileCtl = useRef<ProfileControl | null>(null);
  const avaCoverage = useRef<FeatureCollection | null>(null);
  const loadedSources = useRef<LoadedSources>(new Map());
  const viewportSources = useRef<ReturnType<typeof bindViewportSources> | null>(null);
  const loadAVA = useRef(() => {});
  const [avaFillError, setAVAFillError] = useState(false);
  const [vineyardError,setVineyardError] = useState(false);
  const [selectionError,setSelectionError] = useState(false);
  const [canopyStatus, setCanopyStatus] = useState<"loading" | "ready" | "error">("loading");
  const [webglError, setWebglError] = useState(false);
  const webglFailed = useRef(false);
  const reportWebglFailure = () => {
    if (!webglFailed.current) {
      webglFailed.current = true;
      track("exception", { error_code: "webgl2_unavailable" });
    }
    setWebglError(true);
  };

  useEffect(() => {
    state.current.onWebglFallback?.(webglError);
  }, [webglError]);

  const overlays = (): Overlays => ({
    origin: location.origin,
    koreanLabels: getLocale() === "ko",
    franceAvailable: state.current.franceAvailable,
    selectionGeometry:selectionGeometry.current,
    loadedSources: loadedSources.current,
    champagne: state.current.champagne,
    rhoneOutlines: state.current.rhoneOutlines,
    config: state.current.config,
    selected: state.current.selected,
    terrain: state.current.terrain,
    regions: state.current.regions,
    analysis: state.current.analysis,
    compare: state.current.compare,
    profile: state.current.profile,
    pick: state.current.pick,
    layers: state.current.layers,
    chateaux: state.current.chateaux,
    domaines: state.current.domaines,
  });

  // Create the map once.
  useEffect(() => {
    if (!container.current) return;
    if (!webgl2Available()) {
      reportWebglFailure();
      return;
    }
    // Touch devices have much smaller GPU budgets, especially with 3D terrain.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    maplibregl.setMaxParallelImageRequests(maxParallelImageRequests(touch));
    let map: MLMap;
    loadedSources.current = new Map();
    try {
      const initial = localBase(basemap, props.config);
      map = new maplibregl.Map({
      container: container.current,
      style: initial ? applyTilesOriginToStyle(compose(initial, basemap, overlays())) : {version:8,sources:{},layers:[]},
      center: [4.86, 47.12],
      zoom: 9.3,
      ...(props.initialBounds ? {bounds:props.initialBounds,fitBoundsOptions:{padding:
        window.matchMedia("(max-width: 720px)").matches ? props.config.mobilePadding ?? 40 : 40}} : {}),
      ...props.initialCamera,
      minZoom: 3, // Fit the full east-west extent of Australian regions on small desktops.
      maxZoom: 18,
      maxPitch: 75,
      maxBounds: [
        [MAX_BOUNDS[0], MAX_BOUNDS[1]],
        [MAX_BOUNDS[2], MAX_BOUNDS[3]],
      ],
      localIdeographFontFamily: HANGUL_FONTS,
      canvasContextAttributes: { antialias: !touch },
      ...(touch ? {
        pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        maxTileCacheZoomLevels: 2,
      } : {}),
      fadeDuration: 250,
      attributionControl: false,
    });
    } catch {
      reportWebglFailure();
      return;
    }
    let removed = false;
    const removeMap = () => {
      if (removed) return;
      removed = true;
      map.getCanvas().removeEventListener("webglcontextlost", onContextLost);
      try { map.remove(); } catch { /* already removed after context loss */ }
      mapRef.current = null;
      state.current.onMapLoaded?.(false);
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      reportWebglFailure();
      removeMap();
      state.current.onReady(null);
    };
    map.getCanvas().addEventListener("webglcontextlost", onContextLost);
    map.once("load", () => { if (!removed) state.current.onMapLoaded?.(true); });
    trackMapPerf(map, props.config.id);
    viewportSources.current = bindViewportSources(map, loadedSources.current, location.origin, () => loadAVA.current());
    bindOverviewImagery(map);
    map.on("moveend", event => {
      const { config, filming, onManualRegion } = state.current;
      if (!event.originalEvent || filming || !onManualRegion) return;
      const id = viewportRegion(config.id, map.getCenter(), map.getZoom());
      if (id) onManualRegion(id);
    });
    const seenErrors = new Set<string>();
    map.on("error", (event) => {
      const resource = "sourceId" in event ? "source" : "map";
      if (seenErrors.has(resource)) return;
      seenErrors.add(resource);
      track("map_load_error", { error_code: "map_resource_error", resource_type: resource });
    });
    mapRef.current = map;
    state.current.onReady(map);
    if (import.meta.env.DEV || new URLSearchParams(location.search).has("debug")) {
      (window as unknown as { __map: MLMap }).__map = map;
      if (new URLSearchParams(location.search).has("benchmark") && ["127.0.0.1", "localhost"].includes(location.hostname)) {
        void import("./benchmark").then(({installBenchmark}) => installBenchmark(map));
      }
    }
    // bottom-right stack, Google-style: attribution, scale, zoom/compass, 3D
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    // Start with compact credits so long multi-region attribution does not cover
    // map legends; users can reopen it. Fold again when entering phone layout.
    const mobileLayout = window.matchMedia("(max-width: 720px)");
    const foldCredits = () => collapseAttribution(map);
    foldCredits();
    map.once("render", foldCredits);
    map.once("idle", foldCredits);
    const foldMobileCredits = () => { if (mobileLayout.matches) foldCredits(); };
    mobileLayout.addEventListener("change", foldMobileCredits);
    map.once("remove", () => mobileLayout.removeEventListener("change", foldMobileCredits));
    // buildings rise when the map tilts (also after a basemap switch)
    const extrusions = () => syncExtrusions(map, state.current.layers);
    map.on("move", extrusions);
    map.on("styledata", extrusions);
    map.addControl(new maplibregl.ScaleControl(metricScale), "bottom-right");
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    // NavigationControl sets pitch without forwarding the drag's originalEvent.
    const compass = map.getContainer().querySelector(".maplibregl-ctrl-compass");
    map.on("pitch", (event) => {
      const userInput = !!event.originalEvent || !!compass?.matches(":active");
      if (!shouldEnableTerrain(state.current, map.getPitch(), userInput)) return;
      terrainFromPitch.current = true;
      state.current.onTerrainChange(true);
    });
    const tc = new TerrainControl(() => state.current.onTerrainChange(!state.current.terrain));
    tc.set(state.current.terrain);
    tc.button.disabled = !state.current.terrainAvailable;
    map.addControl(tc, "bottom-right");
    terrainCtl.current = tc;
    if (!props.embed) {
      const pc = new ProfileControl(() => state.current.onToggleDraw());
      map.addControl(pc, "bottom-right");
      profileCtl.current = pc;
      const filmControl = document.createElement("div");
      filmControl.className = "maplibregl-ctrl maplibregl-ctrl-group film-ctrl";
      const filmButton = document.createElement("button");
      filmButton.type = "button";
      filmButton.className = "maplibregl-ctrl-film";
      filmButton.title = translate("촬영하기");
      filmButton.setAttribute("aria-label", filmButton.title);
      filmButton.setAttribute("aria-haspopup", "dialog");
      filmButton.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 7-4v12l-7-4z"/></svg>';
      filmButton.addEventListener("click", () => state.current.onFilm());
      filmControl.append(filmButton);
      const exportControl = document.createElement("div");
      exportControl.className = "maplibregl-ctrl maplibregl-ctrl-group export-ctrl";
      const exportButton = document.createElement("button");
      exportButton.type = "button";
      exportButton.className = "maplibregl-ctrl-export";
      exportButton.title = translate("이미지 내보내기");
      exportButton.setAttribute("aria-label", exportButton.title);
      exportButton.setAttribute("aria-haspopup", "dialog");
      exportButton.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="7" cy="7.5" r="1.5" fill="currentColor"/><path d="m3 15 5-5 3 3 3-4 4 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      exportButton.addEventListener("click", () => state.current.onExport());
      exportControl.append(exportButton);
      const sceneControl = document.createElement("div");
      sceneControl.className = "maplibregl-ctrl maplibregl-ctrl-group scene-ctrl";
      const sceneButton = document.createElement("button");
      sceneButton.type = "button";
      sceneButton.className = "maplibregl-ctrl-scene";
      sceneButton.title = translate("장면 저장·공유");
      sceneButton.setAttribute("aria-label", sceneButton.title);
      sceneButton.setAttribute("aria-haspopup", "dialog");
      sceneButton.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.5 10.5 7-4M8.5 13.5l7 4"/></svg>';
      sceneButton.addEventListener("click", () => state.current.onScene());
      sceneControl.append(sceneButton);
      map.addControl(creationTools(mobileLayout, sceneControl, exportControl, filmControl), "bottom-right");
    }

    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: "hover-popup" });
    const avaChoice = new maplibregl.Popup({closeButton:true,closeOnClick:true,offset:12,className:"ava-choice",maxWidth:"280px"});
    let hovered: string | null = null;
    let hoverFill: string | null = null;
    let hoveredFrance: string | null = null;
    const setFranceHover = (id: string | null) => {
      if (hoveredFrance === id) return;
      hoveredFrance = id;
      for (const layer of ["france-hover-fill", "france-hover-line"]) if (map.getLayer(layer)) map.setFilter(layer, idsFilter(id ? [id] : []));
    };

    type Hit = MapHit;
    const shown = (id: string) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none";
    const pickHit = (point: maplibregl.PointLike): Hit | null => {
      const regionLayers=map.getStyle().layers.filter(l=>l.id.endsWith("-boundary-fill") || originLabelLayers.includes(l.id)).map(l=>l.id);
      const municipalLayers=map.getStyle().layers.filter(l=>/-municipal-boundary-(hit|label|outline)$/.test(l.id)).map(l=>l.id);
      const geoLayers=map.getStyle().layers.filter(l=>/-geography-(fill|label)$/.test(l.id)).map(l=>l.id);
      const layers = [...terroirHits,...geoLayers,"region-origin-label",...municipalLayers,...regionLayers,"priorat-classified-label", "priorat-classified-fill", "priorat-classified-outline", "priorat-paratge-label", "priorat-paratge-fill", "priorat-fill", "vineyard-dot", "vineyard-label", "vineyard-fill", "cp-lieu-label", "cp-lieu-fill", "cp-cru-label", "cp-cru-fill", "cp-district-label", "cp-commune", "cp-parcel-hit", "domaine-dot", "chateau-dot", "ld-hit", "rh-ld-hit", "aoc-fill", "rh-fill", "bx-fill", "bx-parent-hit", "ava-parent-label", "ava-selected-label", "ava-label", "ava-fill", "france-cru-overview-label", "france-overview-label", "france-label", "france-fill"].filter(shown);
      if (!layers.length) return null;
      return chooseMapHit(map.queryRenderedFeatures(point, { layers }), {
        geoLayers, municipalLayers, regionLayers, zoom: map.getZoom(),
        entryName: id => state.current.entries.get(id)?.name,
        placeName: id => state.current.names.get(id),
      });
    };
    const soilAt = (point: maplibregl.PointLike) => {
      for (const g of GEOLOGY_LAYERS) {
        if (!shown(g.id)) continue;
        const rock = map.queryRenderedFeatures(point, {layers:[g.id]})[0]?.properties;
        if (rock) return `${translate(g.legend.title)}: ${translate(rock.group)} · ${rock.name}`;
      }
      if (!shown("geol-fill")) return "";
      const f = map.queryRenderedFeatures(point, { layers: ["geol-fill"] })[0];
      const u = f ? state.current.geolLegend[f.properties.n as number] : undefined;
      return u ? `토양: ${u.ko}\n${u.descr}` : "";
    };
    const setHover = (id: string | null) => {
      if (id === hovered || !map.getLayer("aoc-hover")) return;
      hovered = id;
      const f: maplibregl.FilterSpecification = ["==", ["get", "id"], id ?? NO_SELECTION];
      map.setFilter("aoc-hover", f);
      // Fill only vineyard-sized climats: a village or regional AOC (or a
      // village's whole 1er area) covers kilometres and would flash across
      // the plain whenever the cursor crosses a gap between climats.
      const e = id ? state.current.entries.get(id) : undefined;
      const field = !!e && (e.grade === "premier" || e.grade === "grand") && e.kind !== "aggregate";
      setFillState(map, "hover", hoverFill, field ? id : null);
      hoverFill = field ? id : null;
    };

    let frame = 0;
    map.on("mousemove", (e) => {
      if(state.current.filming || avaChoice.isOpen()){popup.remove();return;}
      // coalesce to one pick per frame; queryRenderedFeatures is not free
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if(state.current.pickingAnnotation) {map.getCanvas().style.cursor="crosshair";popup.remove();return;}
        if (state.current.drawing) {
          map.getCanvas().style.cursor = "crosshair";
          popup.remove();
          setHover(null);
          setFranceHover(null);
          state.current.onDrawMove([e.lngLat.lng, e.lngLat.lat]);
          return;
        }
        const h = pickHit(e.point);
        map.getCanvas().style.cursor = h && !state.current.embed ? "pointer" : "";
        setHover(h?.kind === "climat" ? h.id : null);
        if (map.getLayer("ava-hover")) map.setFilter("ava-hover",idsFilter(h?.kind === "ava" ? [h.id] : []));
        setFranceHover(h?.kind === "fr" ? h.id : null);
        for (const layer of map.getStyle().layers) if(layer.id.endsWith("-geography-hover")) map.setFilter(layer.id,idsFilter(h?.kind === "origin-unit" ? [h.id] : []));
        const labelledAVA = h?.kind === "ava" && map.queryRenderedFeatures({layers:["ava-label","ava-parent-label","ava-selected-label"]}).some(f=>f.properties.id===h.id);
        const text = [labelledAVA || h?.kind === "champagne-lieu" ? "" : h?.name, soilAt(e.point)].filter(Boolean).join("\n");
        if (text) popup.setLngLat(e.lngLat).setText(translate(text)).addTo(map);
        else popup.remove();
      });
    });
    map.getCanvas().addEventListener("mouseleave", () => {
      cancelAnimationFrame(frame);
      popup.remove();
      setHover(null);
      if (map.getLayer("ava-hover")) map.setFilter("ava-hover",idsFilter([]));
      setFranceHover(null);
      for (const layer of map.getStyle().layers) if(layer.id.endsWith("-geography-hover")) map.setFilter(layer.id,idsFilter([]));
    });
    map.on("click", (e) => {
      // The preview keeps hover labels, but detail panels expose full-map tools.
      if (state.current.embed || state.current.filming || state.current.pickingAnnotation) return;
      if (state.current.drawing) state.current.onDrawClick([e.lngLat.lng, e.lngLat.lat]);
      else {
        const h = pickHit(e.point);
        avaChoice.remove();
        if (h?.kind === "ava") {
          const labelLayers = ["ava-parent-label", "ava-selected-label", "ava-label"].filter(shown);
          const labelled = labelLayers.length ? avaLabelHit(map.queryRenderedFeatures(e.point, {layers: labelLayers})) : null;
          if (labelled) { state.current.onPickFeature("ava", labelled.id); return; }
          const labels = state.current.config.avaLabels ?? [];
          const hits = specificAVAs(map.queryRenderedFeatures(e.point,{layers:["ava-fill"]}).map(f=>({
            id:String(f.properties.id),name:String(f.properties.name),
            within:labels.find(label=>label.id===f.properties.id)?.within ?? [],
            broad:f.properties.broad === true || f.properties.broad === "true",
          })));
          if (hits.length > 1) {
            const content = document.createElement("div");
            content.setAttribute("role","dialog");
            content.setAttribute("aria-label",translate("이 위치의 AVA 선택"));
            const title = document.createElement("h3");
            title.textContent = translate("이 위치의 AVA 선택");
            content.append(title);
            for (const hit of hits) {
              const button = document.createElement("button");
              button.type="button";
              button.textContent=hit.name;
              button.onclick=()=>{avaChoice.remove();state.current.onPickFeature("ava",hit.id);};
              content.append(button);
            }
            content.onkeydown=event=>{if(event.key==="Escape"){avaChoice.remove();map.getCanvas().focus();}};
            avaChoice.setLngLat(e.lngLat).setDOMContent(content).addTo(map);
            avaChoice.getElement()?.querySelector(".maplibregl-popup-close-button")?.setAttribute("aria-label",translate("닫기"));
            return;
          }
        }
        if (h && h.kind !== "climat") {
          let stack: string[] | undefined;
          if (h.kind === "bx") {
            const layers = ["bx-fill", "bx-parent-hit"].filter(shown);
            const feats = layers.length ? map.queryRenderedFeatures(e.point, { layers }) : [];
            stack = bordeauxStack(feats.map(f => ({
              id: String(f.properties?.id ?? ""),
              tier: Number(f.properties?.t ?? Number(f.properties?.s ?? 0) / 10),
            }))).map(hit => hit.id);
            if (!stack.includes(h.id)) stack = [h.id, ...stack];
          }
          state.current.onPickFeature(h.kind, h.id, stack);
        }
        else state.current.onSelect(h ? h.id : null);
        // A newly opened mobile sheet can cover the field that was just tapped.
        // Keep neighbouring fields in reach without changing the user's zoom.
        if (h && window.matchMedia("(max-width: 720px)").matches) {
          requestAnimationFrame(() => {
            const sheet = container.current?.parentElement?.querySelector(".place:not(.collapsed)");
            if (!sheet || map.isMoving()) return;
            const top = sheet.getBoundingClientRect().top - map.getCanvas().getBoundingClientRect().top;
            const y = map.project(e.lngLat).y;
            if (y >= top) map.panBy([0, y - top + 80], { duration: reduceMotion() ? 0 : 240 });
          });
        }
      }
    });
    resetHover.current = () => {
      avaChoice.remove();
      hovered = null;
      hoverFill = null;
      hoveredFrance = null;
    };
    return () => {
      cancelAnimationFrame(frame);
      popup.remove();
      avaChoice.remove();
      removeMap();
      state.current.onReady(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.sunlight.on) return;
    const update = () => state.current.onSunCamera({ bearing: map.getBearing(), pitch: map.getPitch() });
    update();
    map.on("rotate", update);
    map.on("pitch", update);
    return () => { map.off("rotate", update); map.off("pitch", update); };
  }, [props.sunlight.on]);

  const sunFrame = useRef(0);
  const scheduleSunlight = useCallback(() => {
    cancelAnimationFrame(sunFrame.current);
    sunFrame.current = requestAnimationFrame(() => {
      const map = mapRef.current;
      if (!map || !map.getLayer("aoc-fill")) return;
      const { sunlight, cloud, cyclones, flatTilt, basemap } = state.current;
      if (!flatTilt && sunlight.on) applySunlight(map, sunlight, basemap, cloud);
      else clearSunlight(map, basemap);
      applyCyclones(map, cyclones);
    });
  }, []);
  useEffect(scheduleSunlight, [scheduleSunlight, props.sunlight, props.cloud, props.cyclones, props.flatTilt, basemap]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.on("style.load", scheduleSunlight);
    map.on("moveend", scheduleSunlight);
    return () => {
      map.off("style.load", scheduleSunlight);
      map.off("moveend", scheduleSunlight);
      cancelAnimationFrame(sunFrame.current);
    };
  }, [scheduleSunlight]);

  // Switch basemap, keeping overlays, selection and terrain.
  const appliedReload = useRef(props.sceneReload);
  // Navigation within a shared DEM does not require a style diff.
  const sourceKey = props.config.elevation?.tiles ?? props.config.id;
  const styleKey = `${basemap}:${sourceKey}:${props.terrainAvailable}:${!!props.config.priorat}:${!!props.franceAvailable}:${props.layers.terroir}`;
  const appliedBase = useRef(props.config.basemapProvider === "usgs" || basemap !== "plan" ? styleKey : "");
  useEffect(() => {
    const key = styleKey;
    if (key === appliedBase.current && props.sceneReload === appliedReload.current) { props.onStyleBusy?.(false); return; }
    let cancelled = false;
    props.onStyleBusy?.(true);
    baseStyle(basemap, props.config).then((s) => {
      if (cancelled || !mapRef.current) return;
      resetHover.current();
      const map = mapRef.current;
      const next = applyTilesOriginToStyle(compose(s, basemap, overlays()));
      const before = map.getStyle()?.sources.terrain;
      const after = next.sources.terrain;
      // Rebind active terrain before a style diff replaces its DEM source.
      if (map.getTerrain() && before?.type === "raster-dem" && after?.type === "raster-dem" && before.tiles?.[0] !== after.tiles?.[0]) {
        map.setTerrain(null);
      }
      clearSunlight(map, map.getLayer("hillshade") ? "plan" : "satellite");
      map.setStyle(next);
      // Reapply the live sun position after changing the underlying relief.
      scheduleSunlight();
      appliedBase.current = key;
      appliedReload.current = props.sceneReload;
      state.current.onStyleBusy?.(false);
    }).catch((error: unknown) => {
      if(cancelled)return;
      appliedBase.current="";
      state.current.onStyleBusy?.(false);
      mapRef.current?.fire("error", {error:error instanceof Error ? error : new Error("style")});
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleKey, props.sceneVersion, props.sceneReload]);

  // MapLibre owns these DOM controls; update their labels without recreating
  // the map or moving the camera when the language changes.
  useEffect(() => {
    terrainCtl.current?.set(terrain);
    profileCtl.current?.set(drawing);
    const labels: [string, string][] = [["creation", "저장·제작"], ["film", "촬영하기"], ["scene", "장면 저장·공유"], ["export", "이미지 내보내기"], ["zoom-in", "확대"], ["zoom-out", "축소"], ["compass", "북쪽으로"], ["attrib-button", "데이터 출처"]];
    for (const [cls, label] of labels) {
      const button = container.current?.querySelector<HTMLButtonElement>(`.maplibregl-ctrl-${cls}`);
      if (button) { button.title = translate(label); button.setAttribute("aria-label", translate(label)); }
    }
    resetHover.current();
  }, [locale, terrain, drawing]);

  useEffect(() => {
    const map = mapRef.current;
    for (const id of appellationLabelLayers) {
      if (map?.getLayer(id)) map.setLayoutProperty(id, "text-field", appellationLabel(locale === "ko"));
    }
  }, [locale]);

  // 3D terrain on/off with a camera move that shows the slopes.
  const appliedTerrain = useRef(false);
  const initialTilt = useRef(props.initialTerrain ? props.initialCamera : undefined);
  // A quick-pick fly already aims the camera. Don't ease to the old centre when terrain turns on for that fly.
  const terrainFocusKey = useRef<number | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || terrain === appliedTerrain.current) return;
    appliedTerrain.current = terrain;
    const keepCamera = terrain && terrainFromPitch.current;
    terrainFromPitch.current = false;
    terrainCtl.current?.set(terrain);
    const apply = () => {
      const on = state.current.terrain;
      map.setTerrain(on ? { source: "terrain", exaggeration: TERRAIN_EXAGGERATION } : null);
      // Regions without an elevation grid keep a flat tilt;
      // keep their heading, the Côte d'Or view faces the slopes
      if (keepCamera || state.current.filming || state.current.pickingAnnotation) return;
      const restored = initialTilt.current;
      initialTilt.current = undefined;
      const focus = state.current.focus;
      const flyOwnsCamera = !!focus?.view3d && focus.key !== terrainFocusKey.current;
      terrainFocusKey.current = focus?.key ?? null;
      if (!restored && flyOwnsCamera) return;
      const cam = restored ?? (on ? (state.current.flatTilt ? { pitch: VIEW_3D.pitch } : VIEW_3D) : { pitch: 0, bearing: 0 });
      if (restored || reduceMotion()) map.jumpTo(cam);
      else map.easeTo({ ...cam, duration: 1600, essential: true });
    };
    // A failed background tile must not prevent switching terrain.
    if (map.getLayer("aoc-fill")) apply();
    else map.once("style.load", apply);
    return () => { map.off("style.load", apply); };
  }, [terrain]);

  useEffect(() => {
    if (terrainCtl.current) {
      terrainCtl.current.button.disabled = !props.terrainAvailable;
      if (!props.terrainAvailable) terrainCtl.current.button.title = translate("이 산지 고도 데이터 준비 중");
      else terrainCtl.current.set(state.current.terrain);
    }
  }, [props.terrainAvailable, locale]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      const d = state.current.champagne;
      const empty: FeatureCollection = {type:"FeatureCollection",features:[]};
      for (const [id, data] of [["cp-lieux",d?.lieux], ["cp-lieu-areas",d?.lieuAreas], ["cp-districts",d?.districts], ["cp-parcels",d?.parcels], ["cp-vines",d?.vegetation], ["cp-communes",d?.communes]] as const)
        (map.getSource(id) as maplibregl.GeoJSONSource | undefined)?.setData(data ?? empty);
    };
    if (map.getSource("cp-parcels")) apply();
    map.on("style.load", apply);
    return () => { map.off("style.load", apply); };
  }, [props.champagne]);

  useEffect(()=>{
    const map=mapRef.current;
    if(map)return bindProducerScale(map,props.layers.domaines,props.overviewDotRegion);
  },[props.layers.domaines,props.overviewDotRegion]);


  useEffect(()=>{
    const map=mapRef.current;
    if(map)return bindVineyardViewport(map,props.layers.vineyards,setVineyardError);
  },[props.layers.vineyards]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      if (avaCoverage.current) (map.getSource("ava-region-fills") as maplibregl.GeoJSONSource | undefined)?.setData(avaCoverage.current);
    };
    map.on("style.load",apply);
    let worker: Worker | undefined, url = "", loading = false;
    const abort = new AbortController();
    loadAVA.current = () => {
      if (loading) return;
      loading = true;
      setAVAFillError(false);
      // A failed download runs again when the camera next moves near an AVA.
      const fail = () => { loading = false; setAVAFillError(true); };
      fetchAVA(window.location.origin, abort.signal).then(objectURL => {
        if (abort.signal.aborted) { URL.revokeObjectURL(objectURL); return; }
        url = objectURL;
        loadedSources.current.set("ava", url);
        (map.getSource("ava") as maplibregl.GeoJSONSource | undefined)?.setData(url);
        worker = new Worker(new URL("./avaGeometry.worker.ts",import.meta.url),{type:"module"});
        worker.onmessage = event => {
          worker?.terminate();
          if (event.data.error) { setAVAFillError(true); return; }
          avaCoverage.current=event.data.data;
          apply();
        };
        worker.onerror=()=>{setAVAFillError(true);worker?.terminate();};
        worker.postMessage(url);
      }).catch(() => { if (!abort.signal.aborted) fail(); });
    };
    return ()=>{map.off("style.load",apply);abort.abort();worker?.terminate();if(url)URL.revokeObjectURL(url);};
  },[]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      const source = overlaySources(overlays())["ava-region-label"] as maplibregl.GeoJSONSourceSpecification;
      (map.getSource("ava-region-label") as maplibregl.GeoJSONSource | undefined)?.setData(source.data);
    };
    // The AVA index can arrive after the initial style was created.
    if (map.getSource("ava-region-label")) apply();
    map.on("style.load", apply);
    return () => { map.off("style.load", apply); };
  }, [props.config.avaLabels]);

  useEffect(() => {
    const map=mapRef.current;
    const report=props.onViewport;
    if(!map || !report) return;
    const update=()=>{
      const b=map.getBounds();
      report({bbox:[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],zoom:map.getZoom()});
    };
    update();
    map.on("moveend",update);
    map.on("resize",update);
    return ()=>{map.off("moveend",update);map.off("resize",update);};
  },[props.onViewport]);

  useEffect(() => {
    const map=mapRef.current;
    if(!map || !props.onLegend) return;
    const update=()=>{if(map.getStyle()) props.onLegend?.(readVisibleLegend(map));};
    // Unavailable background tiles must not delay legends for loaded overlays.
    let pending:ReturnType<typeof setTimeout> | undefined;
    const schedule=()=>{if(pending===undefined) pending=setTimeout(()=>{pending=undefined;update();},100);};
    map.on("idle",update); map.on("moveend",update); map.on("sourcedata",schedule);
    update();
    return ()=>{map.off("idle",update);map.off("moveend",update);map.off("sourcedata",schedule);clearTimeout(pending);};
  },[props.onLegend]);

  // Load the LiDAR canopy automatically in supported regions while 3D terrain is active.
  useEffect(() => {
    const map=mapRef.current, config=props.canopy;
    if (!map || !config || !terrain || analysis !== "none") return;
    let disposed=false, detach: (() => void) | undefined;
    setCanopyStatus("loading");
    import("./canopyTiles").then(module=>{
      if(!disposed) detach=module.attachCanopy(map,config.url,setCanopyStatus);
    }).catch(()=>{if(!disposed) setCanopyStatus("error");});
    return ()=>{disposed=true;detach?.();};
  },[props.canopy,terrain,analysis]);

  // Region labels data (the source exists once the style has loaded).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // read the latest data: a handler queued for "load" may run after a newer one
    const apply = () => (map.getSource("regions") as maplibregl.GeoJSONSource | undefined)?.setData(state.current.regions);
    if (map.getSource("regions")) apply();
    else map.once("load", apply);
  }, [regions]);

  // Run once the style can take layer changes.
  const whenReady = (map: MLMap, fn: () => void) => {
    // Tile loading need not finish before changing existing style layers.
    if (map.getLayer("aoc-fill")) fn();
    else map.once("style.load", fn);
  };

  // Slope / aspect raster on or off.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    whenReady(map, () => {
      for (const k of ["slope", "aspect"]) {
        if (map.getLayer(`analysis-${k}`)) map.setLayoutProperty(`analysis-${k}`, "visibility", state.current.analysis === k ? "visible" : "none");
      }
    });
  }, [analysis]);

  // Climats being compared.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    whenReady(map, () => map.getLayer("aoc-compare") && map.setFilter("aoc-compare", idsFilter(state.current.compare)));
  }, [compare]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) whenReady(map, () => {
      const {layers, selected, pick} = state.current;
      map.setGlobalStateProperty("fillScale", fillScale(layers, selected, pick));
    });
  }, [props.layers.fillOpacity, selected, props.pick]);

  // Layer card toggles and the château markers.
  useEffect(() => {
    const map = mapRef.current;
    if (map) whenReady(map, () => applyToggles(map, state.current.layers, GEOLOGY_LAYERS));
  }, [props.layers.grades, props.layers.vineyards, props.layers.parcels, props.layers.lieuxdits, props.layers.soil,
    props.layers.buildings3d, props.layers.soilOpacity, props.layers.hydro, props.layers.crus]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // MapLibre emits style.load on both full replacement and style diffs.
    const reload = () => {
      resetLegendPaint(map);
      const { config, legendFilters, layers } = state.current;
      applyLegendFilters(map, config, legendFilters, layers);
    };
    map.on("style.load", reload);
    return () => { map.off("style.load", reload); };
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer("aoc-fill")) applyLegendFilters(map, props.config, props.legendFilters, props.layers);
  }, [props.config, props.legendFilters, props.layers.grades, props.layers.crus]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !props.franceAvailable) return;
    whenReady(map, () => {
      const overview = franceOverview();
      if (overview.type === "geojson") (map.getSource("france-overview") as maplibregl.GeoJSONSource | undefined)?.setData(overview.data);
    });
  }, [locale, props.franceAvailable]);
  useEffect(() => {
    const map = mapRef.current;
    if (map) whenReady(map, () => (map.getSource("chateaux") as maplibregl.GeoJSONSource | undefined)?.setData(state.current.chateaux));
  }, [props.chateaux]);
  useEffect(() => {
    const map = mapRef.current;
    if (map) whenReady(map, () => (map.getSource("domaines") as maplibregl.GeoJSONSource | undefined)?.setData(state.current.domaines));
  }, [props.domaines]);

  // Searched lieu-dit / Bordeaux appellation / château.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    whenReady(map, () => {
      const p = state.current.pick;
      for(const id of ["priorat-pick","priorat-paratge-pick","priorat-classified-pick"]) if(map.getLayer(id)) map.setFilter(id,idsFilter(p.priorat ?? []));
      for (const id of ["cp-pick", "cp-lieu-pick", "cp-lieu-pick-fill"]) if (map.getLayer(id)) map.setFilter(id, idsFilter(p.champagne ?? []));
      if (map.getLayer("ld-pick")) map.setFilter("ld-pick",idsFilter(p.lieuxdits));
      for (const id of ["rh-pick", "rh-ld-pick"]) if (map.getLayer(id)) map.setFilter(id, idsFilter(p.rhone));
      for (const id of ["france-pick-fill", "france-pick-line"]) if (map.getLayer(id)) map.setFilter(id, idsFilter(p.france ?? []));
      if (map.getLayer("vineyard-point-pick")) map.setFilter("vineyard-point-pick",["all",["==",["get","location_kind"],"point"],vineyardPickFilter(p.vineyard ?? [])]);
      if (map.getLayer("vineyard-pick")) map.setFilter("vineyard-pick",["all",["!=",["geometry-type"],"Point"],vineyardPickFilter(p.vineyard ?? [])]);
      for (const id of ["ava-pick", "ava-selected-label"]) if (map.getLayer(id)) map.setFilter(id, idsFilter(p.ava));
      for (const layer of map.getStyle().layers) if(layer.id.endsWith("-geography-pick") || layer.id.endsWith("-boundary-pick")) map.setFilter(layer.id,idsFilter(p.geography ?? []));
      if (map.getLayer("bx-pick")) map.setFilter("bx-pick", idsFilter(p.bordeaux));
      if (map.getLayer("climat-pick")) map.setFilter("climat-pick", idsFilter(p.climats));
      (map.getSource("pick") as maplibregl.GeoJSONSource | undefined)?.setData(p.point);
    });
  }, [props.pick]);

  useEffect(() => {
    const map=mapRef.current;
    if(map)return bindSelection(map,selected,props.pick,setSelectionError,data=>{selectionGeometry.current=data;},selectionCache.current);
  },[selected,props.pick]);

  useEffect(()=>{
    const map=mapRef.current;
    if(!map)return;
    const apply=()=>(map.getSource("rhone-outlines") as maplibregl.GeoJSONSource|undefined)?.setData(state.current.rhoneOutlines??EMPTY_FC);
    apply();map.on("style.load",apply);
    return ()=>{map.off("style.load",apply);};
  },[props.rhoneOutlines]);

  // Profile line and marker.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => (map.getSource("profile") as maplibregl.GeoJSONSource | undefined)?.setData(state.current.profile);
    if (map.getSource("profile")) apply();
    else map.once("idle", apply);
  }, [profile]);

  useEffect(() => {
    const map = mapRef.current;
    profileCtl.current?.set(drawing);
    if (map) map.getCanvas().style.cursor = drawing ? "crosshair" : "";
  }, [drawing]);

  // Selection highlight.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      if (!map.getLayer("aoc-selected")) return;
      const f: maplibregl.FilterSpecification = ["==", ["get", "id"], state.current.selected ?? NO_SELECTION];
      for (const id of ["aoc-selected", "aoc-selected-glow"]) map.setFilter(id, f);
    };
    if (map.isStyleLoaded()) apply();
    else map.once("idle", apply);
  }, [selected]);

  // Fly to a requested extent, keeping the 3D tilt when terrain is on.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    const [w, s, e, n] = focus.bbox;
    const tilt = focus.overview ? { pitch: 0, bearing: 0 } : focus.view3d
      ? VIEW_3D
      : state.current.terrain
        ? { pitch: Math.max(map.getPitch(), 50), bearing: map.getBearing() }
        : { pitch: 0, bearing: 0 };
    const pad = 80;
    const config = state.current.config;
    const side = map.getCanvas().clientWidth <= 720 && focus.bbox.every((v,i) => v === config.box[i]) ? config.mobilePadding ?? pad : pad;
    const { left = 0, bottom = 0 } = state.current.inset;
    const cam = map.cameraForBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: { top: pad, right: side, bottom: pad + bottom, left: side + left }, maxZoom: focus.overview ? 6.9 : 15.5, ...tilt },
    );
    if (!cam) return;
    if (reduceMotion()) map.jumpTo({ ...cam, ...tilt });
    else {
      map.flyTo({ ...cam, ...tilt, duration: 1700, curve: 1.35, essential: true });
      viewportSources.current?.flyingTo(focus.bbox, cam.zoom ?? map.getZoom());
    }
  }, [focus]);

  return <>
    <div ref={container} className="map" role={webglError ? undefined : "application"} aria-hidden={webglError || undefined} aria-label={webglError ? undefined : translate("부르고뉴 클리마 지도")} />
    {webglError ? <WebglFallback /> : <>
    <a className="map-source-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    {selectionError && <div className="canopy-error" role="alert">{translate("데이터를 불러오지 못했습니다.")}</div>}
    {vineyardError && <div className="canopy-error" role="alert">{translate("밭 데이터를 불러오지 못했습니다. 지도를 이동하거나 새로고침해 주세요.")}</div>}
    {props.config.basemapProvider === "usgs" && avaFillError && <div className="canopy-error" role="alert">{translate("지역 색상을 불러오지 못했습니다. 새로고침해 주세요.")}</div>}
    {props.canopy && terrain && analysis === "none" && canopyStatus === "error" &&
      <div className="canopy-error" role="alert">{translate("숲을 불러오지 못했습니다. 3D를 껐다 켜서 다시 시도하세요.")}</div>}
    </>}
  </>;
}
