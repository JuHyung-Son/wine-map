import { overviewPoints } from "./map/overviewPoints";
import {DEFAULT_LEGEND_FILTERS, legendControls, type LegendFilterState} from "./map/legendFilters";
import { SunlightControl } from "./components/SunlightControl";
import { useWeather, type Weather } from "./components/useWeather";
import { WeatherPill } from "./components/WeatherPill";
import { useRegionRain } from "./components/useRegionRain";
import { CloudFx, RainFx, WeatherHaze } from "./components/WeatherFx";
import { WindFlow, type WindStatus } from "./components/WindFlow";
import { weatherEffect } from "./map/weather";
import { rainCells, type RainField } from "./map/regionRain";
import { windInstant, type GroundWind } from "./map/windField";
import { DEFAULT_SUNLIGHT, playSun, readSunlightParam, isSeasonDate, resolveSun, SUN_TICK_MS, solarInstant, solarPosition, writeSunlightParam, type SunlightState } from "./map/sunlight";
import { BUNDLED_FOCUS_UNITS, loadedFocusUnits, readDeepLink, resolveFocus } from "./deeplink";
import { MapLegend } from "./components/MapLegend";
import {HighlightContext,HighlightList} from "./components/Highlights";
import {mergeHighlights,hasHighlight,type KeptHighlight} from "./highlights";
import {personalAnnotations} from './annotations';
import {OriginUnitPanel,OriginPanel} from "./components/OriginUnitPanel";
import {ORIGINS,isLazyUnit,loadOriginUnit,originFrame,originUnit,unitFrame} from "./origins";
import {TerroirPanel} from "./components/TerroirPanel";
import {RegionInfoPanel} from "./components/RegionInfoPanel";
import {PrioratPanel} from "./components/PrioratPanel";
import {PRIORAT_LEVELS} from "./priorat";
import {EMPTY_LEGEND, visibleLegendRows, type VisibleLegend} from "./map/legend";
import { Filming, waitForFilmMap } from "./components/Filming";
import { setLocale } from "./locale";
import { ShareActions } from "./components/ShareActions";
import { SceneDialog, useScenes } from "./components/Scenes";
import { ALL_WEATHER, readScene, sceneSun, type Scene } from "./scenes";
import { MapExport } from "./components/MapExport";
import { watchExportErrors } from "./mapExport";
import { USVineyardPanel } from "./components/USVineyardPanel";
import { AVAPanel } from "./components/AVAPanel";
import { regionTerrain } from "./map/terrainMode";
import type { AVAIndex } from "./api";
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { ITEM_KINDS, readShare, shareURL, type LibraryItem } from "./library";
import { LibraryContext, LibrarySection, useLibrary } from "./components/Library";
import { mergedCommune, communeUnavailableLabel, districts, districtFeatures, districtBox, communeColor, communeName, placeName, cruVillage, cruBBox } from "./champagneGuide";
import { ChampagneGuidePanel } from "./components/ChampagneGuidePanel";
import { useChampagne } from "./champagne";
import { ChampagneLieuPanel, ChampagnePanel } from "./components/ChampagnePanel";
import { text, translate, useLocale } from "./locale";
import { RegionPicker } from "./components/RegionPicker";
import type { Country } from "./components/drawerCountries";
import { BusinessPill } from "./components/BusinessPill";
import { RegionNavigation, regionChipsRef } from "./components/RegionNavigation";
import { StoryEntry, type StoryKind } from "./components/StoryEntry";
import { LanguageMenu, LanguageSwitcher } from "./components/LanguageSwitcher";
import { BRAND, fullTitle } from "./brand";
import { RhonePanel } from "./components/RhonePanel";
import { FrancePanel } from "./components/FrancePanel";
import { RHONE_CATEGORIES } from "./rhone";
import type { Feature, FeatureCollection } from "geojson";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { setAnalyticsRegion, track } from "./analytics";
import { api, type Bordeaux, type FranceEntry, type FranceIndex, type Entry, type Geology, type HistoryEvent, type Index, type LieuDitDetail, type Place, type ProducerBrief, type WineDetail, type Profile, type TourStop } from "./api";
import { BxPanel, ChateauPanel, LieuDitPanel } from "./components/ExtraPanel";
import { HistoryBar, PlaceWinesSection, ProducerPanel, TourCard, VillagePanel, WinePanel } from "./components/ContentPanel";
import { fieldPlaces, winePlaces } from "./wines";
import { lowDensityRegions } from "./map/producerScale";
import { CHATEAU_CLASSES, CHATEAU_MID, CHATEAU_TOP, chateauColor, DEFAULT_LAYERS, type LayerToggles } from "./map/extraLayers";
import { CLIMAT_REGION, REGION_LIST, REGIONS, geographyPick, regionOf, type RegionId } from "./regions";
import { ComparePanel, MAX_COMPARE } from "./components/ComparePanel";
import { DrawerRegions } from "./components/DrawerRegions";
import { Drawer } from "./components/Drawer";
import { FirstVisitHint } from "./components/FirstVisitHint";
import { guideSeen, showCoach } from "./components/coachState";
import { autoStartGuide, dismissFirstVisitHint, firstVisitHintDismissed, isUserMapGesture, showFirstVisitHint, trackHintDismiss, trackHintShown, trackQuickPick } from "./firstVisitHint";
import { HomeOverlay, dismissHomeOverlay, showHomeOverlay } from "./components/HomeOverlay";
import { HelpMenu } from "./components/HelpMenu";
import { BASEMAP_LABEL, LayerSwitcher } from "./components/LayerSwitcher";
import { PlacePanel } from "./components/PlacePanel";
import { terrainProfile } from "./map/elevationProfile";
import { ProfilePanel } from "./components/ProfilePanel";
import { SearchBox, type ExtraPick } from "./components/SearchBox";
import { Sidebar } from "./components/Sidebar";
import { StatsPanel } from "./components/StatsPanel";
import { moveTourCamera } from "./map/tourCamera";
import type { FeatureKind, FocusRequest } from "./map/MapView";
import { webgl2Available } from "./map/webgl";
const MapView = lazy(() => import("./map/MapView").then((m) => ({ default: m.MapView })));
import { EMPTY_FC, EMPTY_PICK, type Analysis, type Basemap, type Pick } from "./map/style";
import { buildTree, neighbours, regionLabels, type BBox } from "./tree";

/** Width the place panel covers on the left of the map (see styles.css). */
const PANEL_WIDTH = 408;
// Mobile detail sheet height as a share of the viewport. Keep in sync with --sheet-h in styles.css.
const SHEET_RATIO = 0.56;

const SLOPE_LEGEND: [string, string][] = [
  ["#ffeda0", "2–5°"],
  ["#feb24c", "5–10°"],
  ["#f03b20", "10–15°"],
  ["#a50f15", "15–25°"],
  ["#54278f", "25°+"],
];
const ASPECT_LEGEND: [string, string][] = [
  ["#3b6fb6", "북"],
  ["#f2c14e", "동"],
  ["#f08a3c", "남동"],
  ["#d9534f", "남"],
  ["#6a5acd", "서"],
];

type LngLat = [number, number];

const ptBox = ([lon, lat]: LngLat): BBox => [lon - 0.006, lat - 0.004, lon + 0.006, lat + 0.004];

/** Box around several climats. */
function unionBox(es: Entry[]): BBox | null {
  if (!es.length) return null;
  return es.reduce<BBox>((b, e) => [Math.min(b[0], e.bbox[0]), Math.min(b[1], e.bbox[1]), Math.max(b[2], e.bbox[2]), Math.max(b[3], e.bbox[3])], [...es[0].bbox] as BBox);
}

const isVillage = (e: Entry) => e.grade === "village" && e.kind !== "aggregate";

/** East-west line through a climat: the cross-section of the Côte. */
function crossSection(e: Entry): [LngLat, LngLat] {
  const [w, , ea] = e.bbox;
  const [lon, lat] = e.center;
  const mPerDeg = 111320 * Math.cos((lat * Math.PI) / 180);
  const half = Math.min(4000, Math.max(800, ((ea - w) * mPerDeg) / 2 + 600)) / mPerDeg;
  return [
    [lon - half, lat],
    [lon + half, lat],
  ];
}

// The tour is only needed on a first visit, after the map has loaded: keep it out of the initial bundle.
const loadCoach = () => import('./components/Coach').then(m=>({default:m.Coach}));
const Coach = lazy(loadCoach);
const Annotations = lazy(() => import('./components/Annotations').then(m=>({default:m.Annotations})));

// Keep successful indexes for this map, share concurrent requests and allow retries.
function useLazyIndex<T>(fetchIndex: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const request = useRef<Promise<T | null> | null>(null);
  const load = useCallback(() => {
    return request.current ??= fetchIndex().then(value => {
      setData(value);
      return value;
    }).catch(() => {
      request.current = null;
      return null;
    });
  }, [fetchIndex]);
  return [data, load] as const;
}

const emptyProducers: ProducerBrief[] = [];
const NO_WEATHER: Weather = { status: "none" };
const NO_RAIN: RainField = [];
const itemError = "항목을 열 수 없습니다. 링크를 확인하거나 잠시 후 다시 시도해 주세요.";

export function App({incomingScene, portfolio}: {
  incomingScene?: Scene;
  portfolio?: {
    /** Without a point the whole region is framed. */
    destination: { region: RegionId; lonlat?: [number, number] };
    pins: FeatureCollection;
  };
} = {}) {
  const destination = portfolio?.destination;
  const locale = useLocale();
  const [embed] = useState(() => !!destination || new URLSearchParams(location.search).get("embed") === "1");
  const library = useLibrary();
  const scenes = useScenes();
  const [sceneApplying,setSceneApplying]=useState(false);
  const sceneNavigation=useRef<AbortController|null>(null);
  const [filming,setFilming] = useState<string|null>(null);
  const filmRestore = useRef<null | (()=>Promise<void>)>(null);
  const [sceneReload,setSceneReload]=useState(0);
  const [initialScene] = useState(() => incomingScene ?? readScene(location.search));
  const [sceneDraft, setSceneDraft] = useState<{scene: Scene; name: string; unsupported: boolean} | null>(null);
  const [libraryTab, setLibraryTab] = useState<"saved" | "recent" | "scenes">("saved");
  const [shared] = useState(() => incomingScene?.item ? {item:incomingScene.item,camera:incomingScene.camera,terrain:incomingScene.terrain} : new URLSearchParams(location.search).has("scene") && !initialScene ? null : readShare(location.search));
  const sharedOpened = useRef(false);
  const sharedWine = useRef(shared?.camera && shared.item.kind === "wine" ? shared.item.id : null);
  const mapHandle = useRef<MLMap | null>(null);
  const [annotationMap,setAnnotationMap] = useState<MLMap|null>(null);
  const [pins,setPins] = useState(()=>initialScene ? initialScene.annotations ?? [] : personalAnnotations());
  const [viewingSnapshot,setViewingSnapshot] = useState(!!initialScene);
  const [pickingPin,setPickingPin] = useState(false);
  const mapReady = useCallback((map: MLMap | null) => { mapHandle.current = map; setAnnotationMap(map); if (map) watchExportErrors(map); }, []);
  useEffect(()=>{
    if(!annotationMap || !initialScene) return;
    const controller=new AbortController();
    const link_format=incomingScene ? 'short' : 'legacy';
    void waitForFilmMap(annotationMap,controller.signal).then(()=>{
      track('shared_map_ready',{result:'success',link_format,interaction_source:'shared_link'});
    }).catch(()=>{if(!controller.signal.aborted)track('shared_map_ready',{result:'error',link_format,error_code:'map_restore_failed',interaction_source:'shared_link'});});
    return ()=>controller.abort();
  },[annotationMap,initialScene,incomingScene]);
  const [exportOpen, setExportOpen] = useState(false);
  const [openError, setOpenError] = useState("");
  const link = (item: LibraryItem) => {
    const m = mapHandle.current;
    return shareURL(location.origin, item, locale, m ? { center: [m.getCenter().lng, m.getCenter().lat], zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() } : undefined, terrain);
  };
  useEffect(() => {
    document.documentElement.lang = locale;
    if (!destination) document.title = fullTitle();
    document.querySelector('meta[name="description"]')?.setAttribute("content", translate(BRAND.description));
  }, [locale]);
  const [index, setIndex] = useState<Index | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deepLink] = useState(() => readDeepLink(location.pathname, location.search));
  const [basemap, setBasemap] = useState<Basemap>(() => {
    if (initialScene) return initialScene.basemap;
    if (deepLink.atlas) return "atlas";
    // "plan" is the former general map, now part of Atlas.
    try { const saved = localStorage.getItem("winegis.basemap"); return saved === "atlas" || saved === "plan" ? "atlas" : "satellite"; } catch { return "satellite"; }
  });
  const [analysis, setAnalysis] = useState<Analysis>(initialScene?.analysis ?? "none");
  const [initialSun] = useState(() => {
    return readSunlightParam(new URLSearchParams(location.search).get("sun")) ?? (initialScene && sceneSun(initialScene));
  });
  const [terrainRequested, setTerrain] = useState(initialScene?.terrain ?? shared?.terrain ?? (!!destination || !!deepLink.terrain));
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [drawer, setDrawer] = useState<"menu" | "regions" | null>(null);
  const [stats, setStats] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  // profile: drawing state, the line and its data
  const [pickHL, setPickHL] = useState<Pick>(EMPTY_PICK);
  const [keptHighlights,setKeptHighlights]=useState<KeptHighlight[]>([]);
  const [layers, setLayers] = useState<LayerToggles>(initialScene?.layers ?? DEFAULT_LAYERS);

  const [landingRegion] = useState<RegionId | undefined>(() => {
    return !initialScene && !shared ? deepLink.region : undefined;
  });
  const [region, setActiveRegion] = useState<RegionId>(destination?.region ?? initialScene?.region ?? landingRegion ?? CLIMAT_REGION);
  const [overview, setOverview] = useState<Country | null>(null);
  const [priorat, loadPriorat] = useLazyIndex(api.priorat);
  const [rh, loadRhone] = useLazyIndex(api.rhone);
  const [producerIndex, loadProducers] = useLazyIndex(api.producers);
  const producers = producerIndex ?? emptyProducers;
  const setRegion = useCallback((id: RegionId) => {
    void loadProducers();
    setOverview(null);
    setActiveRegion(id);
  }, [loadProducers]);

  const [avas, setAVAs] = useState<AVAIndex | null>();
  const cfg = useMemo(() => {
    const c = {...REGIONS[region], priorat:priorat ?? undefined,
      avaLabels: avas?.entries.map(e => ({id:e.id, name:e.name, broad:e.broad, within:e.within, center:[(e.bbox[0]+e.bbox[2])/2,(e.bbox[1]+e.bbox[3])/2] as [number,number]})),
    };
    if (c.appellationKind !== "ava" || c.elevation) return c;
    const data = avas?.terrain_regions?.[region];
    return {...c, terrain:{...c.terrain,view3d:!!data,dem:!!data},
      elevation:data ? {tiles:`/tiles/ava-terrain-${region}/{z}/{x}/{y}.png`,bounds:data.bounds,attribution:'<a href="https://www.usgs.gov/3d-elevation-program">USGS 3DEP</a> · ~10 m · public domain · resampled'} : undefined};
  },[region,avas,priorat]);
  const terrainMode = regionTerrain(terrainRequested, cfg, avas === undefined);
  // Waiting for AVA coverage must not toggle 3D off and back on (two camera moves).
  const terrain = terrainMode ?? terrainRequested;
  const [webglFallback, setWebglFallback] = useState(() => !webgl2Available());
  const [sunCamera, setSunCamera] = useState({ bearing: 0, pitch: 0 });
  const [sunCenter, setSunCenter] = useState({ lat: cfg.box[1], lng: cfg.box[0] });
  // A chosen day stays while the panel is closed.
  const [sunlight, setSunlight] = useState<SunlightState>(() => initialSun ? { ...initialSun, on: true } : DEFAULT_SUNLIGHT);
  useEffect(() => {
    if (!annotationMap) return;
    const update = () => {
      const { lat, lng } = annotationMap.getCenter().wrap();
      setSunCenter({ lat, lng });
    };
    update();
    annotationMap.on("moveend", update);
    return () => { annotationMap.off("moveend", update); };
  }, [annotationMap]);
  const live = sunlight.on && sunlight.date === "live";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [sunlight.on, live]);
  const sunView = useMemo(() => resolveSun(sunlight, sunCenter.lng, now), [sunlight, sunCenter.lng, now]);
  const [filmScene, setFilmScene] = useState<{ sunlight?: Scene["sunlight"]; weather?: Scene["weather"] }>({});
  // Films only show the weather their scene asks for: any other would change the light.
  const shownWeather = filming ? filmScene.weather : ALL_WEATHER;
  // Embeds offer the weather with 3D only.
  const weatherShown = (!embed || terrain || sunlight.on) && !filming && !webglFallback;
  // One request serves both: the panel's moment when it has one, otherwise the present for the pill.
  const dated = sunlight.on && !isSeasonDate(sunView.date);
  const moment = useMemo(() => dated ? sunView : resolveSun({ ...sunlight, date: "live" }, sunCenter.lng, now), [dated, sunView, sunlight, sunCenter.lng, now]);
  const loadedWeather = useWeather(filming ? dated && !!shownWeather : weatherShown && annotationMap !== null, moment, !dated || live, sunCenter.lat, sunCenter.lng);
  const weather = dated ? loadedWeather : NO_WEATHER;
  const weatherPill = weatherShown && (
    <WeatherPill weather={dated && !live ? NO_WEATHER : loadedWeather} on={sunlight.on} onToggle={() => setSunlight(s => ({ ...s, on: !s.on }))} />
  );
  // Season presets have no year, so nothing that needs an actual moment.
  const sunInstant = sunlight.on && shownWeather && !isSeasonDate(sunView.date) ? solarInstant(sunView.date, sunView.minutes, sunCenter.lng) : null;
  const rainAreas = useMemo(() => rainCells(avas?.entries.filter(ava => ava.region === "us-ava").map(ava => ava.bbox)), [avas]);
  const { rain: falling, sky, ready: rainReady } = useRegionRain({ map: annotationMap, cells: rainAreas, date: sunView.date, instant: shownWeather?.rain || shownWeather?.clouds ? sunInstant : null, live, weather, center: sunCenter });
  const rain = shownWeather?.rain ? falling : NO_RAIN;
  const sun = solarPosition(sunCenter.lat, sunCenter.lng, sunView.date, sunView.minutes);
  const groundWind = useRef<GroundWind>(undefined);
  const [windStatus, setWindStatus] = useState<WindStatus>("loading");
  const waiting = (status: string) => status === "loading" || status === "error"; // errors are retried
  const weatherReady = useRef(true);
  weatherReady.current = sunInstant === null
    || !waiting(weather.status) && rainReady && !(shownWeather?.wind && waiting(windStatus));
  // Film time, not the wall clock: the sun must not run on while the recorder waits for tiles.
  const filmed = useRef(0);
  const playFilm = (seconds: number) => {
    if (!filmScene.sunlight?.play) return;
    filmed.current += seconds * 1000;
    const steps = Math.floor(filmed.current / SUN_TICK_MS);
    filmed.current -= steps * SUN_TICK_MS;
    if (steps) setSunlight(s => ({ ...s, minutes: playSun(s.minutes, steps) }));
  };
  const lastSunWrite = useRef(0);
  useEffect(() => {
    if (terrainMode === undefined || filming) return; // Wait for AVA coverage or film restoration.
    const enabled = sunlight.on;
    // Coalesce playback ticks so history writes stay below browser rate limits.
    const sync = () => {
      const url = new URL(location.href);
      if (enabled) {
        if (terrainMode) url.searchParams.set("terrain", "1");
        else url.searchParams.delete("terrain");
        url.searchParams.set("sun", writeSunlightParam(sunlight));
      } else {
        if (!url.searchParams.has("sun")) return;
        url.searchParams.delete("sun");
        if (!terrainMode) url.searchParams.delete("terrain");
      }
      if (url.href !== location.href) {
        window.history.replaceState(window.history.state, "", url);
        lastSunWrite.current = Date.now();
      }
    };
    const delay = lastSunWrite.current + 400 - Date.now();
    if (!enabled || delay <= 0) return sync();
    const timer = window.setTimeout(sync, delay);
    return () => window.clearTimeout(timer);
  }, [sunlight, terrainMode, filming]);
  useEffect(() => {
    if (terrainRequested && terrainMode === false) setTerrain(false);
  }, [terrainRequested, terrainMode]);
  const [feat, setFeat] = useState<{ kind: FeatureKind; id: string; flyTo?: boolean } | null>(null);
  const [appellationStack, setAppellationStack] = useState<string[] | null>(null);
  const cp = useChampagne(feat?.kind === "parcel" || feat?.kind === "champagne-lieu" ? feat.id.slice(0,5) : undefined);
  const cpMap = useMemo(() => ({
    parcels: cp.data ? {type: "FeatureCollection" as const, features: cp.data.features.map(f=>({...f,properties:{...f.properties,color:communeColor(f.properties.commune),display_name:f.properties.lieux.map(placeName).join(" · ") || translate("이름 미등록 밭")}}))} : EMPTY_FC, vegetation: cp.data?.vegetation ?? EMPTY_FC,
    communes: cp.index ? {...cp.index.boundaries,features:cp.index.boundaries.features.map(f=>({...f,properties:{...f.properties,color:communeColor(f.properties.id),label:communeName(f.properties.name)}}))} : EMPTY_FC,
    lieux: cp.data ? {...cp.data.lieux,features:cp.data.lieux.features.map(f=>({...f,properties:{...f.properties,name:placeName(String(f.properties?.name??""))}}))} : EMPTY_FC,
    lieuAreas: cp.data?.lieu_areas ?? EMPTY_FC,
    districts: districtFeatures(locale),
  }), [cp.data, cp.index, locale]);

  const rhPlaces = useMemo(() => [...(rh?.entries ?? []), ...(rh?.lieuxdits ?? [])], [rh]);
  const [france, setFrance] = useState<FranceIndex | null>(null);
  const franceByRegion = useMemo(() => new Map<RegionId, FranceEntry[]>(france?.regions.map(r => [r.id, r.entries])), [france]);
  const franceById = useMemo(() => new Map(france?.regions.flatMap(r => r.entries.map(e => [e.id, e] as const))), [france]);
  const activeLayers = useMemo(() => ({ ...layers, soil: layers.soil && cfg.overlays.includes("soil"), hydro: layers.hydro && cfg.overlays.includes("hydro"), lieuxdits: layers.lieuxdits && cfg.overlays.includes("lieuxdits") }), [layers, cfg]);
  const [bx, setBx] = useState<Bordeaux | null>(null);
  const [geology, setGeology] = useState<Geology | null>(null);
  const [chClasses, setChClasses] = useState<string[]>([]);
  const [extraName, setExtraName] = useState<string | null>(null);

  // Bottom cards share navigation, but a regional tour has its own stops.
  const [story, setStory] = useState<"tour" | "history" | null>(null);
  const tourRegion = cfg.chips.includes("expertTour") ? region : undefined;
  const [tour, setTour] = useState<TourStop[]>([]);
  const [tourIdx, setTourIdx] = useState(0);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [histIdx, setHistIdx] = useState(0);
  // a village opens its card; "AOC 상세" switches to the climat panel
  const [villageDetail, setVillageDetail] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [draftStart, setDraftStart] = useState<LngLat | null>(null);
  const [cursor, setCursor] = useState<LngLat | null>(null);
  const [line, setLine] = useState<[LngLat, LngLat] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileState, setProfileState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [hoverD, setHoverD] = useState<number | null>(null);
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  const fxLevel = narrow ? "lite" : "on";
  // Choose one introduction before the tour consumes ?guide or the map changes the URL.
  const searchInput = useRef<HTMLInputElement>(null);
  const [initialHint, setHint] = useState<"label" | "regions" | null>(() => {
    if (embed) return null;
    if (locale === "en") return showHomeOverlay(locale, location, !!incomingScene) ? "label" : null;
    return showFirstVisitHint({
      pathname: location.pathname,
      search: location.search,
      dismissed: firstVisitHintDismissed(),
      guideSeen: guideSeen(),
      incomingScene: !!incomingScene,
      webglFallback: !webgl2Available(),
    }) ? "regions" : null;
  });
  const hint = initialHint === (locale === "en" ? "label" : "regions") ? initialHint : null;
  const [coach, setCoach] = useState(() => !embed && autoStartGuide({
    pathname: location.pathname,
    search: location.search,
    showHint: !!hint,
    hasInitialScene: !!initialScene,
    hasShare: !!readShare(location.search),
    hasFocus: deepLink.focus !== undefined,
    guideSeen: guideSeen(),
  }));
  const [mapLoaded, setMapLoaded] = useState(false);
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.has("guide")) {
      u.searchParams.delete("guide");
      window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    }
  }, []);
  const closeHint = useCallback((reason: "dismiss" | "hide") => {
    setHint(null);
    if (hint === "label") dismissHomeOverlay();
    if (hint === "regions") {
      dismissFirstVisitHint();
      if (reason === "dismiss") trackHintDismiss();
    }
  }, [hint]);
  const hintTracked = useRef(false);
  useEffect(() => {
    if (hint !== "regions" || webglFallback || hintTracked.current) return;
    hintTracked.current = true;
    trackHintShown();
  }, [hint, webglFallback]);
  useEffect(() => {
    if (hint && (selectedId || feat || story)) closeHint("hide");
  }, [hint, selectedId, feat, story, closeHint]);
  const hintHomeRegion = useRef(region);
  useEffect(() => {
    if (region === hintHomeRegion.current || !hint) return;
    closeHint("hide");
  }, [region, hint, closeHint]);
  useEffect(() => {
    const map = annotationMap;
    if (!map) return;
    const interact = (event: { originalEvent?: Event }) => {
      if (!isUserMapGesture(event)) return;
      void loadProducers();
      if (hint) closeHint("hide");
    };
    const names = ["dragstart", "zoomstart", "rotatestart", "pitchstart", "click"] as const;
    for (const name of names) map.on(name, interact);
    return () => { for (const name of names) map.off(name, interact); };
  }, [annotationMap, hint, closeHint, loadProducers]);

  useEffect(() => {
    if (initialScene || shared || deepLink.region || deepLink.focus !== undefined || initialSun) void loadProducers();
    if (!deepLink.region && deepLink.focus !== undefined) void loadRhone();
  }, [initialScene, shared, deepLink, initialSun, loadProducers, loadRhone]);
  useEffect(() => {
    if (cfg.appellationKind === "rh" || pickHL.rhone.length) void loadRhone();
    if (cfg.appellationKind === "priorat" || pickHL.priorat?.length) void loadPriorat();
  }, [cfg.appellationKind, pickHL, loadRhone, loadPriorat]);
  useEffect(() => {
    if (feat || selectedId || overview || layers.domaines !== DEFAULT_LAYERS.domaines) void loadProducers();
  }, [feat, selectedId, overview, layers.domaines, loadProducers]);

  // Fetch the small tour chunk while the map is still loading, so the welcome card is not delayed by it.
  useEffect(() => { if (coach && index) void loadCoach(); }, [coach, index]);
  useEffect(() => {
    api.index().then(setIndex).catch((e: Error) => setError(e.message));
    // optional layers: the app works without them
    api.bordeaux().then(setBx).catch(() => {
      if (shared && ["bx", "chateau"].includes(shared.item.kind)) setOpenError(itemError);
    });
    api.avas().then(setAVAs).catch(() => { setAVAs(null); if(shared?.item.kind === "ava") setOpenError(itemError); });
    api.france().then(setFrance).catch(() => {
      if (shared?.item.kind === "fr") setOpenError(itemError);
    });
    api.history().then(setHistory).catch(() => {});
  }, []);
  useEffect(() => {
    let active = true;
    setStory(null);
    setTourIdx(0);
    setTour([]);
    api.tour(tourRegion).then(stops => { if (active) setTour(stops); }).catch(() => {});
    return () => { active = false; };
  }, [tourRegion]);
  useEffect(() => {
    if (layers.soil && !geology) api.geology().then(setGeology).catch(() => {});
  }, [layers.soil, geology]);

  const entryPoint = useRef("navigation");
  const firstMeasurement = useRef(true);
  const interactionSource = filming ? 'film' : sceneApplying ? 'saved_scene' : firstMeasurement.current ? (initialScene ? 'shared_link' : 'initial') : 'user';
  useEffect(() => { setAnalyticsRegion(region); }, [region]);
  // Selection events describe opening a panel, not proof that its content was read.
  // Unknown object regions stay unknown; selected_region is a separate UI state.
  // usage events (analytics.ts; no-op unless GA is on)
  useEffect(() => {
    if (selectedId) {
      track("select_climat", { climat_id: selectedId, region: CLIMAT_REGION, entry_point: entryPoint.current, interaction_source:entryPoint.current === "shared_link" ? "shared_link" : interactionSource });
      entryPoint.current = "navigation";
    }
  }, [selectedId]);
  useEffect(() => {
    if (feat) {
      const objectRegion = feat.kind === "producer" ? producers.find(p => p.id === feat.id)?.region
        : feat.kind === "ava" ? avas?.entries.find(a => a.id === feat.id)?.region
        : feat.kind === "fr" ? franceById.get(feat.id)?.region
        : feat.kind === "region" ? feat.id : feat.kind === "wine" || feat.kind === "vineyard" ? undefined : regionOf(feat.kind);
      track("select_feature", { feature_kind: feat.kind, feature_id: feat.id, region: objectRegion ?? "unknown", entry_point: entryPoint.current, interaction_source:entryPoint.current === "shared_link" ? "shared_link" : interactionSource });
      entryPoint.current = "navigation";
    }
  }, [feat]);
  const firstRegion = useRef(true);
  useEffect(() => {
    if (firstRegion.current) firstRegion.current = false;
    else track("region_change", { region, interaction_source:interactionSource });
  }, [region]);
  useEffect(() => {
    if (terrain) track("terrain_3d", {interaction_source:interactionSource});
  }, [terrain]);
  useEffect(() => {
    if (analysis !== "none") track("analysis_layer", { analysis, interaction_source:interactionSource });
  }, [analysis]);
  // entry_point tells the region chips apart from the detail-panel shortcut.
  const storyEntryPoint = useRef("region_chip");
  useEffect(() => {
    if (story) { track("story_open", { story, entry_point: storyEntryPoint.current }); track("content_section_open", { section: story }); }
  }, [story]);
  useEffect(() => {
    if (line) track("profile_draw");
  }, [line]);
  const prevLayers = useRef(layers);
  useEffect(() => {
    const prev = prevLayers.current;
    prevLayers.current = layers;
    for (const k of Object.keys(layers) as (keyof LayerToggles)[]) {
      if (typeof layers[k] === "boolean" && layers[k] !== prev[k]) track("layer_toggle", { layer: k, enabled: layers[k] as boolean, interaction_source:interactionSource });
    }
  }, [layers]);
  useEffect(()=>{firstMeasurement.current=false;},[]);

  const names = useMemo(() => new Map([...(bx?.entries ?? []), ...rhPlaces].map((e) => [e.id, e.name])), [bx, rhPlaces]);
  const chateauFC = useMemo(() => {
    if (!bx) return EMPTY_FC;
    const top = (c: Bordeaux["chateaux"][number]) => chateauColor(c.class, c.tier) === CHATEAU_TOP;
    return {
      type: "FeatureCollection" as const,
      features: bx.chateaux
        .filter((c) => c.lonlat && (chClasses.length === 0 || chClasses.includes(c.class)))
        .map((c) => ({
          type: "Feature" as const,
          properties: { id: c.id, name: c.name, short: c.name.replace(/^Château /, ""), c: chateauColor(c.class, c.tier), r: top(c) ? 7 : chateauColor(c.class, c.tier) === CHATEAU_MID ? 5.5 : 4.5 },
          geometry: { type: "Point" as const, coordinates: c.lonlat! },
        })),
    };
  }, [bx, chClasses]);
  const geolLegend = useMemo(() => geology?.legend ?? [], [geology]);
  const lowDensity = useMemo(() => lowDensityRegions(producers), [producers]);
  const domaineFC = useMemo(() => {
    return {
      type: "FeatureCollection" as const,
      features: producers
        .filter((p) => p.lonlat && !p.estate)
        .map((p) => ({
          type: "Feature" as const,
          properties: { id: p.id, name: p.name, region: p.region, low_density: lowDensity.has(p.region), registration: p.registration ?? "", min_display_zoom: p.registration ? 16 : REGIONS[p.region as RegionId]?.detailZoom ?? 0, short: p.name.replace(/^Domaine (du |de la |des |de )?/, "") },
          geometry: { type: "Point" as const, coordinates: p.lonlat! },
        })),
    };
  }, [producers, lowDensity]);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const byId = useMemo(() => new Map((index?.entries ?? []).map((e) => [e.id, e])), [index]);
  const tree = useMemo(() => (index ? buildTree(index.entries, index.regions) : []), [index]);
  const regions = useMemo(() => {
    const labels = regionLabels(index?.entries ?? [], Object.fromEntries(Object.entries(index?.regions ?? {}).map(([id, name]) => [id, translate(name)])));
    labels.features.push(...overviewPoints());
    return labels;
  }, [index, locale]);
  const appellations = useMemo(() => ({
    none: [],
    priorat:PRIORAT_LEVELS.map((label,i)=>({label,entries:(priorat?.entries??[]).filter(e=>e.level===i+1).map(e=>({id:e.id,label:e.name}))})),
    ava: [{label:"AVA",entries:(avas?.entries ?? []).filter(e => (e.region === region || e.regions?.includes(region))).map(e => ({id:e.id,label:e.name}))}],
    climat: tree.map(r => ({
      label: r.name,
      entries: [...r.regional, ...r.villages.flatMap(v => [...(v.entry ? [v.entry] : []), ...v.grands])]
        .map(e => ({ id: e.id, label: locale === "ko" ? e.ko ?? e.name : e.name })),
    })),
    bx: Object.entries(bx?.regions ?? {}).map(([id, label]) => ({
      label,
      entries: (bx?.entries ?? []).filter(e => e.region === id)
        .map(e => ({ id: e.id, name: e.name, ko: e.ko, label: (locale === "ko" ? e.ko || e.name : e.name) + (e.bbox ? "" : " · " + translate("경계 미제공")) })),
    })),
    rh: Object.entries(RHONE_CATEGORIES).map(([id, category]) => ({
      label: category.label,
      entries: (rh?.entries ?? []).filter(e => e.category === id)
        .map(e => ({ id: e.id, name: e.name, ko: e.ko, label: (locale === "ko" ? e.ko || e.name : e.name) + (e.bbox ? "" : " · " + translate("경계 미제공")) })),
    })),
    fr: [["appellation", "AOC"], ["geographical-denomination", "보완 지리 명칭"]].map(([kind, label]) => ({
      label,
      entries: (franceByRegion.get(region) ?? [])
        .filter(e => e.kind === kind).map(e => ({ id: e.id, label: e.name + (e.bbox ? "" : " · " + translate("경계 미제공")) })),
    })),
  }), [tree, bx, rh, avas, priorat, region, locale, franceByRegion]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;
  const near = useMemo(() => (selected ? neighbours(selected, byId.values()) : []), [selected, byId]);
  const compared = compareIds.map((id) => byId.get(id)).filter((e): e is Entry => !!e);
  const catalogOnlyAOC = (feat?.kind === "bx" && bx?.entries.some(e => e.id === feat.id && !e.bbox))
    || (feat?.kind === "rh" && rhPlaces.some(e => e.id === feat.id && !e.bbox))
    || (feat?.kind === "fr" && franceById.has(feat.id) && !franceById.get(feat.id)?.bbox);

  const activePick = useMemo(() => {
    if(feat?.kind==="commune")return {...pickHL,communes:[feat.id]};
    if(feat?.kind!=="producer" && feat?.kind!=="chateau")return pickHL;
    const producer=feat.kind==="producer"?producers.find(p=>p.id===feat.id):bx?.chateaux.find(p=>p.id===feat.id);
    return {...pickHL,point:{type:"FeatureCollection" as const,features:producer?.lonlat?[{
      type:"Feature" as const,properties:{name:producer.name},geometry:{type:"Point" as const,coordinates:producer.lonlat},
    }]:[]}};
  },[pickHL,feat,producers,bx]);
  const currentHighlight = useMemo(()=>{
    if (catalogOnlyAOC) return null;
    const key=selectedId ? 'climat:'+selectedId : feat ? feat.kind+':'+feat.id : '';
    const pick=selectedId ? mergeHighlights([activePick,{...EMPTY_PICK,climats:[selectedId]}]) : activePick;
    return key && hasHighlight(pick) ? {key,name:selected?.name ?? extraName ?? feat?.id ?? '',pick} : null;
  },[catalogOnlyAOC,selectedId,selected,feat,activePick,extraName]);
  useEffect(()=>{
    if(!currentHighlight || currentHighlight.key.startsWith("champagne-lieu:") || filming)return;
    setKeptHighlights(items=>[...items.filter(item=>item.key!==currentHighlight.key),currentHighlight]);
  },[currentHighlight,filming]);
  const expertTourOpen = !!tourRegion && story === "tour" && !selected && !feat;
  const hideKept = filming || expertTourOpen;
  // With no new boundary, a previously kept outline could look like this AOC.
  const portfolioPins = portfolio?.pins;
  const mapPick = useMemo(() => {
    const pick = catalogOnlyAOC ? EMPTY_PICK : mergeHighlights([activePick, ...(hideKept ? [] : keptHighlights.map(h => h.pick))]);
    return portfolioPins ? {...pick, point: portfolioPins} : pick;
  }, [catalogOnlyAOC, activePick, keptHighlights, hideKept, portfolioPins]);
  const removeHighlight=(key:string)=>{
    setKeptHighlights(items=>items.filter(item=>item.key!==key));
    if(currentHighlight?.key===key){setSelectedId(null);setPickHL(EMPTY_PICK);setFeat(null);setExtraName(null);}
  };
  const highlightControl=currentHighlight ? {remove:()=>removeHighlight(currentHighlight.key)} : null;
  const featPanel = !selected && !!feat;
  const chipStoryKinds: StoryKind[] = [...((tourRegion || cfg.chips.includes("tour")) && tour.length > 0 ? ["tour" as const] : []), ...(cfg.chips.includes("history") && history.length > 0 ? ["history" as const] : [])];
  const panelStoryKinds: StoryKind[] = [...(tour.length > 0 ? ["tour" as const] : []), ...(history.length > 0 ? ["history" as const] : [])];
  const panelStoryEntry = <StoryEntry variant="panel" kinds={panelStoryKinds} onOpen={(k) => openStory(k, "detail_panel")} />;
  const selectedRhone = feat?.kind === "rh" ? rhPlaces.find(e => e.id === feat.id) : undefined;
  const selectedFrance = feat?.kind === "fr" ? franceById.get(feat.id) : undefined;
  const selectedParcel = feat?.kind === "parcel" ? cp.data?.features.find(f => f.properties.id === feat.id) : undefined;
  const selectedLieu = feat?.kind === "champagne-lieu" ? cp.data?.lieu_areas?.features.find(f => f.properties.id === feat.id)?.properties : undefined;
  const panelOpen = (!!selected || featPanel) && !collapsed;
  // the panel covers the left of the map on wide screens, the bottom on narrow ones
  const profileShown = drawing || !!line;
  const inset = {
    ...(panelOpen ? (narrow ? { bottom: Math.round(window.innerHeight * SHEET_RATIO) } : { left: PANEL_WIDTH }) : {}),
    // the profile card covers the bottom of the map
    ...(profileShown && !narrow ? { bottom: 250 } : {}),
    // the tour / history card covers the bottom centre
    ...(story && !selected && !feat ? { bottom: narrow ? Math.round(window.innerHeight * 0.4) : 260 } : {}),
  };

  const fly = useCallback((bbox: BBox, view3d = false) => setFocus({ bbox, key: Date.now(), view3d }), []);
  const pick = useCallback(
    (e: Entry | null, flyTo: boolean) => {
      setSelectedId(e?.id ?? null);
      if (e) setCollapsed(false);
      if (e && flyTo) fly(e.bbox);
    },
    [fly],
  );
  const clearExtra = useCallback(() => {
    setPickHL(EMPTY_PICK);
    setExtraName(null);
    setFeat(null);
    setAppellationStack(null);
  }, []);
  const pickId = useCallback(
    (id: string) => {
      setStats(false);
      clearExtra();
      setRegion(CLIMAT_REGION);
      pick(byId.get(id) ?? null, true);
    },
    [byId, pick, clearExtra],
  );
  // a lieu-dit, Bordeaux appellation or château from search / label reading
  const pickExtra = useCallback(
    (p: ExtraPick) => {
      setStats(false);
      setPickHL({
        lieuxdits: p.lieuxdits ?? [],
        bordeaux: p.bordeaux ?? [],
        rhone: p.rhone ?? [],
        france: p.france ?? [],
        priorat:p.priorat ?? [],
        ava: p.ava ?? [],
        vineyard: p.vineyard ?? [],
        geography: p.open ? geographyPick(p.open.kind, p.open.id) : [],
        climats: [],
        point: { type: "FeatureCollection", features: p.point ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p.point } }] : [] },
      });
      const e = p.selectId ? byId.get(p.selectId) : undefined;
      if (e) {
        setExtraName(null);
        setFeat(null);
        setRegion(CLIMAT_REGION);
        pick(e, true);
      } else {
        setExtraName(p.name);
        setSelectedId(null);
        setFeat(p.open ?? null);
        setCollapsed(false);
        const r = (p.region && p.region in REGIONS ? (p.region as RegionId) : null) ?? (p.open && regionOf(p.open.kind));
        // Name-only objects must not change the region at an unrelated map location.
        if (r && ((p.open?.kind !== "vineyard" && p.open?.kind !== "producer" && p.open?.kind !== "fr" && p.open?.kind !== "origin") || p.bbox)) setRegion(r);
        if (p.bbox) fly(p.bbox);
      }
    },
    [byId, pick, fly],
  );

  // a click on the map, or a link in a panel, to a non-climat feature
  const openFeature = useCallback(
    async (kind: FeatureKind, id: string, flyTo = false, exact = false, stack?: string[]): Promise<void> => {
      const point: LngLat[] = [];
      let name = kind === "vineyard" ? translate("포도밭 구역") : id;
      let bbox: BBox | null = null;
      if (kind === "terroir") {
        const owner = REGION_LIST.find(r => r.terroir?.places[id]);
        if (!owner?.terroir) return;
        name = owner.terroir.places[id].name;
        setRegion(owner.id);
      } else if (kind === "origin") {
        const o=ORIGINS[id];if(!o)return;name=o.name;bbox=originFrame(o);setRegion(o.region_id as RegionId);
      } else if (kind === "origin-unit") {
        const u=originUnit(id) ?? await loadOriginUnit(id).catch(()=>undefined); if(!u){setOpenError(itemError);return;}
        name=u.name; bbox=unitFrame(u); setRegion(ORIGINS[u.origin_id].region_id as RegionId);
      } else if (kind === "municipality") {
        const [regionId,municipality]=JSON.parse(id) as [RegionId,string];
        name=municipality;
        setRegion(regionId);
      } else if (kind === "region" && id in REGIONS) {
        const entry=REGIONS[id as RegionId];
        if (entry.id !== region) setKeptHighlights([]);
        name=entry.name;bbox=entry.box;setRegion(entry.id);
      } else if (kind === "chateau") {
        const c = bx?.chateaux.find((x) => x.id === id);
        if (c?.lonlat) point.push(c.lonlat);
        name = c?.name ?? id;
        bbox = c?.lonlat ? ptBox(c.lonlat) : null;
      } else if (kind === "bx") {
        const e = bx?.entries.find((x) => x.id === id);
        name = e?.name ?? id;
        bbox = e?.bbox ?? null;
      } else if (kind === "commune") {
        const c=cp.index?.communes.find(c=>c.id===id);
        if(!c) return;
        name=communeName(c.name);
        bbox=c.bbox??null;
      } else if (kind === "champagne-cru") {
        const v=cruVillage(id);
        if(!v) return;
        name=v.cdc_name;
        bbox=cruBBox(id)??null;
      } else if (kind === "parcel") {
        const p = cp.data?.features.find(f => f.properties.id === id);
        if (!p) return;
        name = p.properties.lieux.map(placeName).join(" · ") || translate("이름 미등록 밭");
      } else if (kind === "champagne-lieu") {
        const p = cp.data?.lieu_areas?.features.find(f=>f.properties.id===id)?.properties;
        if (p) { name=placeName(p.name); bbox=p.bbox; }
      } else if (kind === "priorat") {
        const e = (priorat ?? await loadPriorat())?.entries.find(x => x.id === id);
        if (!e) { setOpenError(itemError); return; }
        name = e.name;
        bbox = e.bbox ?? null;
      } else if (kind === "ava") {
        const e = avas?.entries.find(x => x.id === id);
        name = e?.name ?? id; bbox = e?.bbox ?? null;
        if (e && e.region !== region && !e.regions?.includes(region)) setRegion(e.region);
      } else if (kind === "rh") {
        const data = rh ?? await loadRhone();
        const e = data?.entries.find(x => x.id === id) ?? data?.lieuxdits?.find(x => x.id === id);
        if (!e) { setOpenError(itemError); return; }
        name = e.name;
        bbox = e?.bbox ?? null;
      } else if (kind === "fr") {
        const e = franceById.get(id);
        if (!e) { setOpenError(itemError); return; }
        name = e.name;
        bbox = e.bbox ?? null;
        if (bbox) setRegion(e.region);
      } else if (kind === "producer") {
        const d = (producerIndex ?? await loadProducers())?.find(x => x.id === id);
        if (!d) { setOpenError(itemError); return; }
        // a producer that is a place (a classified château) opens as that place
        if (!exact && d.estate && d.estate.kind !== "climat" && d.estate.kind !== "origin") return openFeature(d.estate.kind, d.estate.id, flyTo);
        if (d.lonlat) point.push(d.lonlat);
        name = d.name;
        bbox = d.lonlat ? ptBox(d.lonlat) : null;
        if (d.lonlat && d.region in REGIONS) setRegion(d.region as RegionId);
      }
      setSelectedId(null);
      setStats(false);
      setCollapsed(false);
      setAppellationStack(prev => {
        if (kind !== "bx") return null;
        if (stack?.length) return stack;
        return prev?.includes(id) ? prev : null;
      });
      setFeat({ kind, id, flyTo });
      setExtraName(kind === "lieudit" ? null : name);
      setPickHL({
        lieuxdits: kind === "lieudit" ? [id] : [],
        bordeaux: kind === "bx" && bbox ? [id] : [],
        rhone: kind === "rh" && bbox ? [id] : [],
        france: kind === "fr" && bbox ? [id] : [],
        champagne: kind === "parcel" || kind === "champagne-lieu" ? [id] : [],
        crus: kind === "champagne-cru" ? [id] : [],
        priorat:kind === "priorat" ? [id] : [],
        ava: kind === "ava" ? [id] : [],
        vineyard: kind === "vineyard" ? [id] : [],
        geography: geographyPick(kind, id),
        climats: [],
        point: { type: "FeatureCollection", features: point.map((c) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } })) },
      });
      const r = regionOf(kind);
      if (r) setRegion(r);
      if (flyTo && bbox) fly(bbox);
    },
    [bx, rh, franceById, avas, priorat, producerIndex, loadRhone, loadPriorat, loadProducers, fly, cp.data, cp.index, locale, region],
  );
  const pickProducer = useCallback((id: string) => openFeature("producer", id, true), [openFeature]);
  const pickWine = useCallback((id: string) => openFeature("wine", id), [openFeature]);
  // a place a wine or producer names
  const openPlace = useCallback((p: Place) => {
    if (p.kind === "origin") { openFeature("origin", p.id, true); return; }
    if (p.kind === "climat") { pickId(p.id); return; }
    openFeature(p.kind, p.id, p.kind !== "champagne-lieu");
    if (p.kind === "vineyard") { setExtraName(p.name); if(p.bbox) fly(p.bbox); }
    if (p.kind === "champagne-lieu") { setExtraName(placeName(p.name)); if(p.bbox) fly(p.bbox); }
  }, [pickId, openFeature, fly]);
  // places outlined together: climats, lieux-dits, Bordeaux AOCs, château points
  const highlightPlaces = useCallback(
    (places: Place[], at: LngLat[] = [], move = true) => {
      const ids = (k: Place["kind"]) => places.filter((p) => p.kind === k).map((p) => p.id);
      const points = [...places.flatMap((p) => (p.point ? [p.point] : [])), ...at];
      setPickHL({
        climats: ids("climat"),
        lieuxdits: ids("lieudit"),
        bordeaux: ids("bx"),
        rhone: ids("rh"),
        france: places.filter(p => p.kind === "fr" && p.bbox).map(p => p.id),
        priorat:ids("priorat"),
        vineyard:ids("vineyard"),
        ava: ids("ava"),
        point: { type: "FeatureCollection", features: points.map((c) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } })) },
      });
      const boxes = [...places.flatMap((p) => (p.bbox ? [p.bbox] : [])), ...points.map(ptBox)];
      if (move && boxes.length) fly([Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))]);
    },
    [fly],
  );
  // a wine panel loaded: its region, name, and its fields on the map (or
  // the appellation, when no field is named; a regional AOC is too wide)
  const onWineLoaded = useCallback(
    (d: WineDetail) => {
      if (d.producer.region in REGIONS && winePlaces(d.wine).some(p => p.bbox || p.point)) setRegion(d.producer.region as RegionId);
      setExtraName(d.wine.name);
      const all = winePlaces(d.wine);
      const fields = fieldPlaces(all);
      const shown = fields.length ? fields : all.filter((p) => p.grade !== "regional");
      if (d.producer.estate) shown.push(d.producer.estate);
      // the cellar is not where the wine comes from: frame the places only
      highlightPlaces(shown, [], !filming && sharedWine.current !== d.wine.id);
      sharedWine.current = null;
    },
    [highlightPlaces, filming],
  );
  const onLieuDitLoaded = useCallback((d: LieuDitDetail) => setExtraName(d.name), []);

  const openItem = useCallback(async (item: { kind: LibraryItem["kind"]; id: string }, move = true, signal?: AbortSignal) => {
    if(signal?.aborted)return false;
    setOpenError("");
    try {
      if (item.kind === "climat") {
        const entry = byId.get(item.id);
        if (!entry) throw new Error("missing");
        clearExtra(); setRegion(CLIMAT_REGION); pick(entry, move);
      } else {
        // Validate stored/shared IDs before opening an asynchronous panel.
        if (item.kind === "vineyard") {
          const vineyard = await api.vineyard(item.id, signal);
          if (signal?.aborted) return false;
          openFeature("vineyard",item.id,false,true);
          setExtraName(vineyard.name);
          if (vineyard.bbox && move) fly(vineyard.bbox);
          setStory(null); setDrawer(null);
          return true;
        }
        if (item.kind === "wine") await api.wine(item.id);
        else if (item.kind === "producer") {
          const [list] = await Promise.all([loadProducers(), api.producer(item.id)]);
          if (!list?.some(p => p.id === item.id)) throw new Error("missing");
        }
        else if (item.kind === "lieudit") {
          const detail = await api.lieudit(item.id);
          if (move) fly(detail.bbox);
        }
        else if (item.kind === "priorat") {
          if (!(await loadPriorat())?.entries.some(x => x.id === item.id)) throw new Error("missing");
        } else if (item.kind === "rh") {
          const data = await loadRhone();
          if (!data?.entries.some(x => x.id === item.id) && !data?.lieuxdits?.some(x => x.id === item.id)) throw new Error("missing");
        }
        else if (item.kind === "ava") { if (!avas?.entries.some(x => x.id === item.id)) throw new Error("missing"); }
        else if (item.kind === "fr") { if (!franceById.has(item.id)) throw new Error("missing"); }
        else if (item.kind === "chateau" ? !bx?.chateaux.some(x => x.id === item.id) : !bx?.entries.some(x => x.id === item.id)) throw new Error("missing");
        if(signal?.aborted)return false;
        await openFeature(item.kind, item.id, move, true);
      }
      setStory(null); setDrawer(null);
      return true;
    } catch { setOpenError(itemError); return false; }
  }, [byId, bx, avas, loadPriorat, loadRhone, loadProducers, franceById, clearExtra, pick, openFeature, fly]);
  useEffect(() => {
    if (!shared || sharedOpened.current) return;
    if (shared.item.kind === "climat" && !index) return;
    if (["bx", "chateau"].includes(shared.item.kind) && !bx) return;
    if (shared.item.kind === "ava" && !avas) return;
    if (shared.item.kind === "fr" && !france) return;
    sharedOpened.current = true;
    entryPoint.current = "shared_link";
    void openItem(shared.item, !shared.camera).then(() => { if (initialScene) setRegion(initialScene.region); });
  }, [shared, initialScene, index, bx, avas, france, openItem]);

  useEffect(() => setVillageDetail(false), [selectedId]);

  // Deep link ?focus=<slug>: select and frame the named unit once its catalog and the map are ready.
  // Unknown or ambiguous names fall back to the region (or the place of a village guide page).
  // Named extents are already applied as initialBounds and need no detail panel.
  const focusOpened = useRef(!!deepLink.focusBox);
  const deepLinkUnits = useMemo(() => [...BUNDLED_FOCUS_UNITS, ...loadedFocusUnits({
    climats: index?.entries, bordeaux: bx ?? undefined, rhone: rh?.entries, france: france?.regions, avas: avas?.entries,
  })], [index, bx, rh, france, avas]);
  useEffect(() => {
    if (focusOpened.current || deepLink.focus === undefined || initialScene || shared || !mapLoaded) return;
    const region = deepLink.region;
    if (deepLink.focus && isLazyUnit(deepLink.focus)) {
      focusOpened.current = true;
      entryPoint.current = "shared_link";
      void openFeature("origin-unit", deepLink.focus, true);
      return;
    }
    const pending = !region
      ? !index || !bx || !rh || !france || !avas
      : region === "burgundy" ? !index
      : region === "bordeaux" ? !bx
      : region === "rhone" ? !rh
      : REGIONS[region].appellationKind === "ava" ? !avas
      : ["alsace", "beaujolais", "loire", "jura", "languedoc", "roussillon", "provence", "sud-ouest", "savoie", "corse"].includes(region) ? !france
      : false;
    const found = deepLink.focus ? resolveFocus(deepLink.focus, region, deepLinkUnits) : null;
    if ((!found || found.status !== "found") && pending) return;
    focusOpened.current = true;
    entryPoint.current = "shared_link";
    if (found?.status === "found") {
      const unit = found.unit;
      if (unit.kind === "climat") void openItem({ kind: "climat", id: unit.id });
      else openFeature(unit.kind, unit.id, true);
      return;
    }
    const page = deepLink.pageItem;
    if (page && (page.kind === "climat" || ITEM_KINDS.includes(page.kind as LibraryItem["kind"]))) {
      void openItem(page as { kind: LibraryItem["kind"]; id: string });
    } else if (region) {
      fly(REGIONS[region].box);
    }
  }, [deepLink, deepLinkUnits, initialScene, shared, mapLoaded, index, bx, rh, france, avas, openItem, openFeature, fly]);

  // several climats outlined together (a domaine's vineyards, a tour stop, an event)
  const highlight = useCallback(
    (ids: string[], point: LngLat[] = []) => {
      setPickHL({
        lieuxdits: [],
        bordeaux: [],
        rhone: [],
        ava: [],
        climats: ids,
        point: { type: "FeatureCollection", features: point.map((c) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: c } })) },
      });
      const box = unionBox(ids.map((id) => byId.get(id)).filter((e): e is Entry => !!e));
      if (box) fly(box);
    },
    [byId, fly],
  );
  const stepTour = useCallback(
    (i: number) => {
      const s = tour[i];
      if (!s) return;
      setTourIdx(i);
      if ("look_at" in s) {
        setPickHL(EMPTY_PICK);
        if (mapHandle.current) moveTourCamera(mapHandle.current, s.look_at);
      } else highlight([s.climat_id]);
    },
    [tour, highlight],
  );
  const stepHistory = useCallback(
    (i: number) => {
      const ev = history[i];
      if (!ev) return;
      setHistIdx(i);
      if (ev.climat_ids.length) highlight(ev.climat_ids);
      else {
        setPickHL(EMPTY_PICK);
        fly(REGIONS[CLIMAT_REGION].box);
      }
    },
    [history, highlight, fly],
  );
  const openStory = (k: StoryKind, entryPoint = "region_chip") => {
    storyEntryPoint.current = entryPoint;
    setSelectedId(null);
    setFeat(null);
    setExtraName(null);
    setStory(k);
    if (k === "tour") stepTour(tourIdx);
    else stepHistory(histIdx);
  };
  const closeStory = () => {
    setStory(null);
    setPickHL(EMPTY_PICK);
  };

  const selectCommune = (id: string) => {
    clearExtra();
    setRegion(regionOf("commune")!);
    cp.setCommune(id);
    const c = cp.index?.communes.find(c => c.id === id);
    if (c?.bbox) fly(c.bbox);
    if(c) { setFeat({kind:"commune",id});setCollapsed(false); }
  };
  // Municipal labels live in the map source, not in the regulatory place list.
  useEffect(() => {
    if (feat?.kind !== "municipality" || !feat.flyTo) return;
    const [regionId, name] = JSON.parse(feat.id) as [RegionId, string];
    const source = annotationMap?.getSource<GeoJSONSource>(`${regionId}-municipal-boundary`);
    if (!source) return;
    let active = true;
    source.getData().then(data => {
      if (!active || data.type !== "FeatureCollection") return;
      const label = data.features.find(f => f.properties?.name === name && f.geometry.type === "Point");
      if (label?.geometry.type === "Point") fly(ptBox(label.geometry.coordinates as LngLat));
    }).catch(() => {}); // Keep the information panel available if the boundary failed to load.
    return () => { active = false; };
  }, [annotationMap, feat, fly]);

  const selectDistrict = (id: string) => {
    const box = districtBox(id);
    if (!box) return;
    clearExtra();
    setFeat({kind: "district", id});
    setCollapsed(false);
    fly(box);
  };
  const pickAppellation = (id: string) => {
    if (!id) return;
    if (cfg.appellationKind === "climat") pickId(id);
    else if (cfg.appellationKind !== "none") openFeature(cfg.appellationKind, id, true);
  };

  const activateRegion = (r: RegionId) => {
    const next = REGIONS[r];
    setRegion(r);
    if (!next.terrain.analysis) setAnalysis("none");
    if (!next.terrain.profile) closeProfile();
  };
  useEffect(() => {
    if (!destination || !annotationMap) return;
    setRegion(destination.region);
    setTerrain(true);
    setAnalysis("none");
    if (!destination.lonlat) return fly(REGIONS[destination.region].box, true);
    // Show the area around the producer, not a claimed parcel boundary.
    const [x, y] = destination.lonlat;
    fly([x - 0.024, y - 0.016, x + 0.024, y + 0.016], true);
  }, [destination, annotationMap, setRegion, fly]);

  const switchRegion = (r: RegionId) => {
    if (r !== region) setKeptHighlights([]);
    activateRegion(r);
    setSelectedId(null);
    clearExtra();
    setStory(null);
    fly(REGIONS[r].box);
  };
  const showCountry = (country: Country) => {
    setSelectedId(null);
    clearExtra();
    setStory(null);
    setOverview(country);
    setFocus({ bbox: country.box, key: Date.now(), overview: true });
  };
  const openQuickPick = (id: RegionId) => {
    const next = REGIONS[id];
    setAnalyticsRegion(id);
    trackQuickPick(id);
    closeHint("hide");
    entryPoint.current = "navigation";
    if (id !== region) setKeptHighlights([]);
    setStory(null);
    if (!next.terrain.analysis) setAnalysis("none");
    if (!next.terrain.profile) closeProfile();
    if (next.terrain.view3d) setTerrain(true);
    openFeature("region", id, false);
    fly(next.box, next.terrain.view3d);
  };
  const closeDrawer = useCallback(() => setDrawer(null), []);

  // Fetch the profile for a finished line.
  useEffect(() => {
    if (!line) {
      setProfile(null);
      return;
    }
    setProfile(null);
    if (!cfg.terrain.profile) {
      const map = mapHandle.current;
      const sample = () => {
        const p = terrain && map && cfg.elevation ? terrainProfile(map, line, cfg.elevation.bounds) : null;
        setProfile(p);
        setProfileState({ loading: false, error: p?.points.length ? null : "이 선 아래에는 고도 데이터가 없습니다." });
      };
      if (terrain && map && !map.areTilesLoaded()) {
        setProfileState({ loading: true, error: null });
        map.once("idle", sample);
        return () => { map.off("idle", sample); };
      }
      sample();
      return;
    }
    const ctl = new AbortController();
    setProfileState({ loading: true, error: null });
    api
      .profile(line[0], line[1], ctl.signal)
      .then((p) => {
        setProfile(p);
        setProfileState({ loading: false, error: p.points.length < 2 ? "이 선 아래에는 고도 데이터가 없습니다." : null });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setProfileState({ loading: false, error: `단면도를 불러오지 못했습니다 (${e.message})` });
      });
    return () => ctl.abort();
  }, [line, cfg.terrain.profile, cfg.elevation, terrain]);

  const showLine = (l: [LngLat, LngLat]) => {
    setDrawing(false);
    setDraftStart(null);
    setLine(l);
    const lons = [l[0][0], l[1][0]],
      lats = [l[0][1], l[1][1]];
    fly([Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)]);
  };
  const closeProfile = () => {
    setDrawing(false);
    setDraftStart(null);
    setLine(null);
    setHoverD(null);
  };
  const toggleDraw = () => {
    if (drawing) {
      setDrawing(false);
      setDraftStart(null);
      return;
    }
    setLine(null);
    setDrawing(true);
  };

  // what the map shows of the profile
  const profileFC = useMemo((): FeatureCollection => {
    const f: Feature[] = [];
    const pt = (c: LngLat, props: Record<string, unknown> = {}): Feature => ({ type: "Feature", properties: props, geometry: { type: "Point", coordinates: c } });
    if (drawing && draftStart) {
      f.push(pt(draftStart));
      if (cursor) f.push({ type: "Feature", properties: { draft: true }, geometry: { type: "LineString", coordinates: [draftStart, cursor] } });
    } else if (line) {
      f.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } }, pt(line[0]), pt(line[1]));
      if (profile && hoverD != null) {
        const p = profile.points.reduce((a, b) => (Math.abs(b.d - hoverD) < Math.abs(a.d - hoverD) ? b : a));
        f.push(pt([p.lon, p.lat], { hover: true }));
      }
    }
    return { type: "FeatureCollection", features: f };
  }, [drawing, draftStart, cursor, line, profile, hoverD]);

  // Escape: stop drawing, else close the place panel (the drawer handles its own).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // the layer card closes itself on Escape
      if (filming || e.key !== "Escape" || drawer || document.activeElement?.tagName === "INPUT" || document.querySelector(".layer-card, dialog[open]")) return;
      if (drawing) {
        setDrawing(false);
        setDraftStart(null);
      } else if (compareOpen) setCompareOpen(false);
      else if (stats) setStats(false);
      else if (story && !selectedId) {
        setStory(null);
        setPickHL(EMPTY_PICK);
      } else setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filming, drawer, drawing, compareOpen, stats, story, selectedId]);

  const toggleCompare = (id: string) =>
    setCompareIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < MAX_COMPARE ? [...ids, id] : ids));

  const appellationGroups = appellations[cfg.appellationKind].filter(g => g.entries.length);
  // Reset only on navigation, not when a scene supplies filters for its own region.
  const [viewOptions, setViewOptions] = useState<{region: RegionId; legend?: LegendFilterState}>({
    region, legend:initialScene?.legend,
  });
  if (viewOptions.region !== region) setViewOptions({region});
  const legendFilters = viewOptions.legend ?? DEFAULT_LEGEND_FILTERS;
  const setLegendFilters = (legend: LegendFilterState) => setViewOptions({...viewOptions, legend});
  const [visibleLegend, setVisibleLegend] = useState(EMPTY_LEGEND);
  const updateLegend=useCallback((value:VisibleLegend)=>setVisibleLegend(old=>JSON.stringify(old)===JSON.stringify(value)?old:value),[]);
  const legendProps = {filters: legendFilters, onFilters: setLegendFilters, controls: legendControls(visibleLegend.layers)};
  const legendRows=visibleLegendRows(visibleLegend,basemap,{slope:SLOPE_LEGEND,aspect:ASPECT_LEGEND});
  const syncRegion = (id: RegionId) => {
    if (id === region && !overview) return;
    setViewOptions(previous => ({ ...previous, region: id }));
    activateRegion(id);
  };

  const captureScene = (): Scene => {
    const m=mapHandle.current!;
    const item=selectedId ? {kind:'climat' as const,id:selectedId} : feat && ITEM_KINDS.includes(feat.kind as LibraryItem['kind']) ? {kind:feat.kind as LibraryItem['kind'],id:feat.id} : undefined;
    const {hidden, boundary, parents} = legendFilters;
    return {
      camera:{center:m.getCenter().toArray() as [number,number],zoom:m.getZoom(),bearing:m.getBearing(),pitch:m.getPitch()},
      region, basemap, analysis, layers:{...layers}, terrain, lang:locale, item, annotations:pins,
      legend: hidden.length || boundary !== 'fill' || !parents ? legendFilters : undefined,
      ...(filming ? filmScene : {
        sunlight: sunlight.on ? { date: sunView.date, minutes: sunView.minutes } : undefined,
        weather: sunInstant !== null ? ALL_WEATHER : undefined,
      }),
    };
  };
  const settleStyle = async (signal:AbortSignal) => {
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    if(signal.aborted)throw new Error('aborted');
  };
  const applyFilmScene = async (scene:Scene,signal:AbortSignal,reload=false) => {
    if(reload)setSceneReload(v=>v+1);
    setPins(scene.annotations ?? []);setViewingSnapshot(true);
    setBasemap(scene.basemap);setAnalysis(scene.analysis);setLayers({...scene.layers});setTerrain(scene.terrain);
    await setLocale(scene.lang, false);
    if (signal.aborted) return;
    setSelectedId(null);clearExtra();
    if(scene.item) {
      if(scene.item.kind==='wine')sharedWine.current=scene.item.id;
      if(!await openItem(scene.item,false,signal))throw new Error("selection");
      if(signal.aborted)return;
    }
    setRegion(scene.region);
    setViewOptions({region:scene.region, legend:scene.legend});
    setFilmScene({sunlight:scene.sunlight, weather:scene.weather});filmed.current=0;
    setSunlight(sceneSun(scene) ?? DEFAULT_SUNLIGHT);
    await settleStyle(signal);
  };
  const openSavedScene=async(scene:Scene)=>{
    sceneNavigation.current?.abort();
    const controller=new AbortController();sceneNavigation.current=controller;
    setSceneApplying(true);setDrawer(null);setFocus(null);
    track('scene_action',{action:'load',result:'requested',interaction_source:'saved_scene'});
    try{
      await applyFilmScene(scene,controller.signal);
      if(controller.signal.aborted)throw new Error('aborted');
      const map=mapHandle.current!;
      map.stop();map.easeTo({...scene.camera,duration:900,essential:true});
      await waitForFilmMap(map,controller.signal);
      track('scene_action',{action:'load',result:'success',interaction_source:'saved_scene'});
    }catch{track('scene_action',{action:'load',result:controller.signal.aborted?'cancelled':'error',interaction_source:'saved_scene',...(controller.signal.aborted?{}:{error_code:'scene_restore_failed'})});if(!controller.signal.aborted)setOpenError(translate('지도를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'));}
    finally{if(sceneNavigation.current===controller)setSceneApplying(false);}
  };
  const beginFilm = (folderId = 'current') => {
    const m=mapHandle.current;
    if(!m)return;
    const {camera, sunlight:sun, weather:sky}=captureScene();
    const originalURL=location.href;
    const padding=m.getPadding();
    filmRestore.current=async()=>{
      setViewOptions(viewOptions);
      setSunlight(sunlight);
      setRegion(region);setBasemap(basemap);setAnalysis(analysis);setLayers(layers);setTerrain(terrain);await setLocale(locale,false);
      setSelectedId(selectedId);setFeat(feat);setExtraName(extraName);setPickHL(pickHL);setCollapsed(collapsed);setStory(story);
      setFocus(null);setDrawing(drawing);setPins(pins);setViewingSnapshot(viewingSnapshot);
      const signal=new AbortController().signal;
      try {await settleStyle(signal);m.stop();m.setPadding(padding);m.jumpTo(camera);await waitForFilmMap(m,signal);}
      catch {setOpenError(translate('지도를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'));}
      window.history.replaceState(null,'',originalURL);
      setFilming(null);setDrawer(drawer);
    };
    setFocus(null);setDrawing(false);m.stop();m.setPadding({top:0,bottom:0,left:0,right:0});
    setDrawer(null);setFilmScene({sunlight:sun, weather:sky});setFilming(folderId);
  };
  const selectedPlace = selected?.name || extraName || undefined;
  const openScene = () => {
    if (!mapHandle.current) return;
    const scene = captureScene();
    setSceneDraft({scene, name:selectedPlace || translate(cfg.name), unsupported:!!feat && !scene.item});
  };
  const storyChips = (
    <StoryEntry variant="chips" expert={!!tourRegion} kinds={chipStoryKinds} active={story}
      onOpen={kind => { closeDrawer(); openStory(kind); }}
      onClose={() => { closeDrawer(); closeStory(); }} />
  );
  const terroirChip = cfg.chips.includes("terroir") && cfg.terroir && (
    <button className={`chip terroir-chip${layers.terroir ? " on" : ""}`} aria-pressed={layers.terroir}
      onClick={() => {
        if (feat?.kind === "terroir") clearExtra();
        if (narrow) closeDrawer();
        setLayers(l => ({ ...l, terroir: !l.terroir }));
      }}>{translate("테루아 · 강과 전망 지점")}</button>
  );
  const classChips = cfg.chips.includes("chateauClasses") ? CHATEAU_CLASSES.map(([k, label]) => (
    <button
      key={k}
      className={`chip${chClasses.includes(k) ? " on" : ""}`}
      aria-pressed={chClasses.includes(k)}
      onClick={() => setChClasses((cs) => (cs.includes(k) ? cs.filter((x) => x !== k) : [...cs, k]))}
    >
      {text(label)}
    </button>
  )) : [];
  const parcelStatus = <>
    {cp.status === "loading" && <span className="champagne-load-status" role="status">{translate("필지 불러오는 중…")}</span>}
    {cp.status === "error" && <span className="champagne-load-status" role="alert">{translate("일부 필지를 불러오지 못했습니다.")} <button onClick={cp.retry}>{translate("다시 시도")}</button></span>}
  </>;
  /** On phones the region button shares its row with the weather and winery pills. */
  const topRow = (navigation: React.ReactNode) => narrow ? (
    <div className="mobile-row">
      <div className="region-slot">{navigation}</div>
      {weatherPill}
      {!filming && <BusinessPill />}
    </div>
  ) : navigation;
  const helpMenu = (
    <HelpMenu inDrawer={narrow}
      onTour={() => {
        setSelectedId(null);
        clearExtra();
        setStory(null);
        setDrawer(null);
        setCoach(true);
        if (hint) closeHint("hide");
      }}
    />
  );
  return (
    <LibraryContext.Provider value={{ ...library, link }}>
    <HighlightContext.Provider value={highlightControl}>
    <div className={`app${embed ? " is-embed" : ""}${filming ? " is-filming" : ""}${cfg.parcelExplorer ? " parcel-explorer" : ""}${panelOpen ? " with-panel" : ""}${profileShown ? " with-profile" : ""}${cfg.terrain.profile || (terrain && cfg.terrain.dem && cfg.elevation) ? "" : " no-profile"}`}>
      {/* The map (maplibre, ~1 MB) loads as its own chunk so the shell and
          data requests start while it downloads. */}
      <Suspense fallback={<div className="map" aria-busy="true" aria-label={translate("지도 불러오는 중")} />}>
      <MapView
        embed={embed}
        pickingAnnotation={pickingPin}
        sceneReload={sceneReload}
        filming={filming !== null || sceneApplying}
        onReady={mapReady}
        onWebglFallback={setWebglFallback}
        onMapLoaded={setMapLoaded}
        onExport={() => setExportOpen(true)}
        onFilm={() => beginFilm()}
        onScene={openScene}
        initialBounds={destination && !destination.lonlat ? REGIONS[destination.region].box
          : landingRegion ? deepLink.focusBox ?? REGIONS[landingRegion].box : undefined}
        initialCamera={initialScene?.camera ?? shared?.camera}
        initialTerrain={initialScene?.terrain ?? shared?.terrain}
        basemap={basemap}
        config={cfg}
        onManualRegion={selectedId || feat || story || expertTourOpen ? undefined : syncRegion}
        terrain={terrain}
        sunlight={sunView} cloud={weather.status === "ready" && shownWeather?.clouds ? weather.sample.cloud_cover : null} onSunCamera={setSunCamera}
        terrainAvailable={cfg.terrain.view3d}
        flatTilt={!cfg.terrain.dem}
        canopy={cfg.canopy}
        selected={selectedId}
        focus={focus}
        inset={inset}
        entries={byId}
        regions={regions}
        champagne={cpMap}
        rhoneOutlines={rh?.outlines}
        franceAvailable={franceByRegion.size > 0}
        onViewport={cp.setViewport}
        onLegend={filming ? undefined : updateLegend /* hidden in a film */}
        legendFilters={legendFilters}
        analysis={analysis}
        compare={compareIds}
        pick={mapPick}
        layers={activeLayers}
        chateaux={portfolio ? EMPTY_FC : chateauFC}
        domaines={portfolio ? EMPTY_FC : domaineFC}
        overviewDotRegion={!portfolio && !overview && lowDensity.has(region) ? region : undefined}
        names={names}
        geolLegend={geolLegend}
        onPickFeature={(k, id, stack) => {
          const estate=k==="producer" ? producers.find(p=>p.id===id)?.estate : undefined;
          const key=estate && estate.kind!=="climat" && estate.kind!=="origin" ? estate.kind+':'+estate.id : k+':'+id;
          if(!hideKept && keptHighlights.some(item=>item.key===key)){removeHighlight(key);return;}
          entryPoint.current = "map";
          if(k==="commune") selectCommune(id);
          else if(k==="district") {setRegion(regionOf(k)!);clearExtra();setFeat({kind:k,id});setCollapsed(false);const box=districtBox(id);if(box)fly(box);}
          else if(k==="region" && REGIONS[id as RegionId]?.france) switchRegion(id as RegionId);
          else openFeature(k,id,false,false,stack);
        }}
        profile={profileFC}
        drawing={drawing}
        onSelect={(id) => {
          if(id && keptHighlights.some(item=>item.key==='climat:'+id)){removeHighlight('climat:'+id);return;}
          entryPoint.current = "map";
          if (id) {
            clearExtra();
            setRegion(CLIMAT_REGION);
          }
          pick(id ? (byId.get(id) ?? null) : null, false);
        }}
        onTerrainChange={setTerrain}
        onToggleDraw={toggleDraw}
        onDrawClick={(p) => {
          if (!draftStart) setDraftStart(p);
          else showLine([draftStart, p]);
        }}
        onDrawMove={setCursor}
      />
      </Suspense>

      {!embed && <div className="top-left">
        <SearchBox
          inputRef={searchInput}
          onSearchStart={() => {
            if (hint === "label") closeHint("hide");
            void loadProducers();
            void loadRhone();
            void loadPriorat();
          }}
          narrow={narrow}
          current={feat?.kind === "region" ? translate(cfg.name) : selected?.name ?? extraName}
          onPickId={(id) => { entryPoint.current = "search"; pickId(id); }}
          onPickExtra={(p) => { entryPoint.current = "search"; if (p.open?.kind === "origin-unit") void openFeature("origin-unit", p.open.id, true); else pickExtra(p); }}
          onMenu={() => setDrawer("menu")}
          onClear={() => {
            setSelectedId(null);
            clearExtra();
          }}
        />
        {topRow(text((narrow || !panelOpen || feat?.kind === "region") && index && (
          <RegionNavigation narrow={narrow} drawerOpen={!!drawer} onExplore={() => setDrawer("regions")} name={cfg.name} lead={!overview && storyChips}>
          <nav ref={regionChipsRef} className="region-chips" aria-label={translate("지역 바로가기")}>
            <RegionPicker region={region} overview={overview} onCountry={showCountry} onRegion={switchRegion} />
            {!overview && <>
            {terroirChip}
            {cfg.parcelExplorer && <div className="champagne-controls">
              <select className="chip appellation-select" aria-label={translate("상파뉴 지역 선택")} value="" onChange={e => selectDistrict(e.target.value)}>
                <option value="">{translate("주요 지역으로 이동")}</option>
                {districts.map(d=><option key={d.id} value={d.id}>{locale==="ko"?d.ko:d.name}</option>)}
              </select>
              <select className="chip appellation-select" aria-label={translate("상파뉴 코뮌 선택")} value={cp.commune} onChange={e => selectCommune(e.target.value)}>
                <option value="">{translate("코뮌으로 이동")}</option>
                {cp.index?.communes.filter(c=>!mergedCommune(c.id)).map(c => <option key={c.id} value={c.id} disabled={c.status !== "ready"}>{communeName(c.name)}{c.status !== "ready" ? ` · ${translate(communeUnavailableLabel(c.id))}` : ""}</option>)}
              </select>
              {parcelStatus}
            </div>}
            {text(cfg.chips.flatMap((c) => {
              if (c === "origin") return [<button key="origin" className="chip" onClick={() => openFeature("region", cfg.id)}>{translate("산지 정보")}</button>];
              if (c === "appellations") return [
                <select key="appellations" className="chip appellation-select" aria-label={translate(`${cfg.name} ${cfg.appellationLabel ?? "AOC"} 선택`)} value="" onChange={e => pickAppellation(e.target.value)}>
                  <option value="">{translate(`${cfg.name} 전체 ${cfg.appellationLabel ?? "AOC"} · ${appellationGroups.reduce((n, g) => n + g.entries.length, 0)}개 항목`)}</option>
                  {appellationGroups.map(g => <optgroup key={g.label} label={translate(g.label)}>
                    {g.entries.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
                  </optgroup>)}
                </select>,
              ];
              // tour and history live in the `lead` slot above, outside the scrolling strip
              if (c === "terroir" || c === "expertTour" || c === "tour" || c === "history") return [];
              return classChips;
            }))}
            </>}
          </nav>
          </RegionNavigation>
        )))}
      </div>}

      {hint === "label" && !webglFallback && !coach && !filming && !drawer && !panelOpen && (
        <HomeOverlay onDismiss={() => closeHint("dismiss")} onSearch={() => searchInput.current?.focus()} />
      )}
      {hint === "regions" && !webglFallback && !coach && !filming && (
        <FirstVisitHint onDismiss={() => closeHint("dismiss")} onPick={openQuickPick} />
      )}

      {text(selected && isVillage(selected) && !villageDetail && (
        <VillagePanel
          entry={selected}
          collapsed={collapsed}
          onClose={() => setSelectedId(null)}
          onToggle={() => setCollapsed((c) => !c)}
          onPickId={(id) => (id === selected.id ? setVillageDetail(true) : pickId(id))}
          onPickProducer={pickProducer}
          onZoom={() => fly(selected.bbox)}
          storyEntry={panelStoryEntry}
        />
      ))}

      {text(selected && (!isVillage(selected) || villageDetail) && (
        <PlacePanel
          narrow={narrow}
          entry={selected}
          neighbours={near}
          collapsed={collapsed}
          regionName={(id) => index?.regions[id] ?? id}
          onPickId={pickId}
          onPickLieuDit={(id) => openFeature("lieudit", id)}
          onPickProducer={pickProducer}
          onPickWine={pickWine}
          onClose={() => setSelectedId(null)}
          onToggle={() => setCollapsed((c) => !c)}
          onZoom={() => fly(selected.bbox)}
          onView3D={() => {
            setTerrain(true);
            fly(selected.bbox, true);
          }}
          onProfile={() => showLine(crossSection(selected))}
          comparing={compareIds.includes(selected.id)}
          compareFull={compareIds.length >= MAX_COMPARE}
          onCompare={() => toggleCompare(selected.id)}
          storyEntry={panelStoryEntry}
        />
      ))}

      {text(featPanel && feat.kind === "lieudit" && (
        <LieuDitPanel
          id={feat.id}
          byId={byId}
          collapsed={collapsed}
          onClose={clearExtra}
          onToggle={() => setCollapsed((c) => !c)}
          onPickId={pickId}
          onLoaded={onLieuDitLoaded}
          onZoom={(b) => fly(b)}
          wines={<PlaceWinesSection place={`lieudit:${feat.id}`} title={translate("이 리외디의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} />}
          onProfile={(d) => {
            const [w, , ea] = d.bbox;
            const [lon, lat] = d.center;
            const half = Math.max((ea - w) / 2 + 0.008, 0.012);
            showLine([
              [lon - half, lat],
              [lon + half, lat],
            ]);
          }}
        />
      ))}
      {text(featPanel && bx && feat.kind === "chateau" && bx.chateaux.find((c) => c.id === feat.id) && (
        <ChateauPanel
          ch={bx.chateaux.find((c) => c.id === feat.id)!}
          bx={bx}
          collapsed={collapsed}
          onClose={clearExtra}
          onToggle={() => setCollapsed((c) => !c)}
          onPick={(k, id) => openFeature(k, id, true)}
          onZoom={(c) => fly(ptBox(c))}
          wines={<PlaceWinesSection place={`chateau:${feat.id}`} title={translate("뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} />}
        />
      ))}
      {text(featPanel && bx && feat.kind === "bx" && bx.entries.find((x) => x.id === feat.id) && (
        <BxPanel
          e={bx.entries.find((x) => x.id === feat.id)!}
          bx={bx}
          stack={appellationStack ?? undefined}
          collapsed={collapsed}
          onClose={clearExtra}
          onToggle={() => setCollapsed((c) => !c)}
          onPick={(k, id) => openFeature(k, id, true)}
          onZoom={() => { const box = bx.entries.find((x) => x.id === feat.id)?.bbox; if (box) fly(box); }}
          wines={<PlaceWinesSection place={`bx:${feat.id}`} title={translate("이 AOC의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} />}
        />
      ))}

      {featPanel && (feat.kind==="district" || feat.kind==="commune" || feat.kind==="champagne-cru") && <ChampagneGuidePanel kind={feat.kind} id={feat.id} index={cp.index} onCommune={selectCommune} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)} onPickWine={pickWine} onPickProducer={pickProducer}/>}
      {featPanel && selectedParcel && cp.data && <ChampagnePanel onCommune={selectCommune} parcel={selectedParcel.properties} data={cp.details[selectedParcel.properties.commune]} collapsed={collapsed} onClose={clearExtra} onToggle={() => setCollapsed(c => !c)} onZoom={() => {
        const coords = selectedParcel.geometry.type === "Polygon" ? selectedParcel.geometry.coordinates.flat() : selectedParcel.geometry.coordinates.flat(2);
        fly([Math.min(...coords.map(p=>p[0])), Math.min(...coords.map(p=>p[1])), Math.max(...coords.map(p=>p[0])), Math.max(...coords.map(p=>p[1]))]);
      }}/>}
      {featPanel && selectedLieu && <ChampagneLieuPanel key={selectedLieu.id} lieu={selectedLieu}
        commune={cp.index?.communes.find(c=>c.id===selectedLieu.commune)?.name}
        cadastreDate={cp.details[selectedLieu.commune].cadastre_date}
        collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}
        onZoom={()=>fly(selectedLieu.bbox)}
        wines={<PlaceWinesSection place={`champagne-lieu:${selectedLieu.id}`} title={translate("이 밭의 포도를 쓴 와인")} onPickWine={pickWine} onPickProducer={pickProducer}/>}/>}
      {feat?.kind === "terroir" && cfg.terroir && <TerroirPanel data={cfg.terroir} id={feat.id} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>}
      {feat?.kind === "origin" && ORIGINS[feat.id] && <OriginPanel origin={ORIGINS[feat.id]} onPickUnit={id=>openFeature("origin-unit",id,true)} wines={<PlaceWinesSection place={`origin:${feat.id}`} title={translate("이 산지의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer}/>} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>}
      {feat?.kind === "origin-unit" && (()=>{const unit=originUnit(feat.id);return unit&&<OriginUnitPanel unit={unit} onOrigin={()=>openFeature("origin",unit.origin_id)} wines={<PlaceWinesSection place={`origin-unit:${unit.id}`} title={translate("이 지리 구역의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer}/>} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>;})()}
      {feat?.kind === "municipality" && (() => {
        const [regionId,municipality]=JSON.parse(feat.id) as [RegionId,string];
        return <RegionInfoPanel key={feat.id} config={REGIONS[regionId]} municipality={municipality} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>;
      })()}
      {feat?.kind === "region" && feat.id in REGIONS && <RegionInfoPanel config={REGIONS[feat.id as RegionId]} onPickUnit={id=>openFeature("origin-unit",id,true)} wines={REGIONS[feat.id as RegionId].originClassification ? <PlaceWinesSection place={`origin:${REGIONS[feat.id as RegionId].originClassification!.id}`} title={translate("이 산지의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} /> : undefined} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>}
      {feat?.kind === "priorat" && priorat?.entries.filter(e=>e.id===feat.id).map(e=><PrioratPanel wines={<PlaceWinesSection place={`priorat:${e.id}`} title={translate("이 산지의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer}/>} key={e.id} entry={e} data={priorat} onPick={id=>openFeature("priorat",id)} onZoom={()=>fly(e.bbox)} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)}/>)}
      {feat?.kind === "ava" && avas?.entries.filter(e => e.id === feat.id).map(e =>
        <AVAPanel wines={<PlaceWinesSection place={`ava:${e.id}`} title={translate("이 산지의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer}/>} key={e.id} entry={e} entries={avas.entries} nationalAccessed={avas.national_accessed} accessed={avas.accessed} onPick={id => openFeature("ava",id,true)}
          onZoom={() => fly(e.bbox)} collapsed={collapsed} onClose={clearExtra} onToggle={() => setCollapsed(c => !c)} />)}

      {featPanel && feat.kind === "vineyard" && <USVineyardPanel onName={setExtraName} onPickProducer={pickProducer} onPickLocality={id=>openFeature("priorat",id)} wines={<PlaceWinesSection place={`vineyard:${feat.id}`} title={translate("이 밭의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer}/>} key={feat.id} id={feat.id} collapsed={collapsed} onClose={clearExtra} onToggle={()=>setCollapsed(c=>!c)} onZoom={fly}/>}
      {featPanel && selectedRhone && (
        <RhonePanel places={rhPlaces.filter(p => p.parent === selectedRhone.id)} e={selectedRhone} collapsed={collapsed} onClose={clearExtra} onToggle={() => setCollapsed(c => !c)}
          parent={rhPlaces.find(e => e.id === selectedRhone.parent)} onPick={(id) => openFeature("rh",id,true)}
          onZoom={() => { if(selectedRhone.bbox) fly(selectedRhone.bbox); }}
          wines={<PlaceWinesSection place={`rh:${selectedRhone.id}`} title={translate(selectedRhone.category === "lieudit" ? "이 리외디의 뀌베" : "이 AOC의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} />} />
      )}
      {featPanel && selectedFrance && france && (
        <FrancePanel key={selectedFrance.id} entry={selectedFrance} index={france} collapsed={collapsed} onClose={clearExtra}
          onToggle={() => setCollapsed(c => !c)} onZoom={() => { if (selectedFrance.bbox) fly(selectedFrance.bbox); }}
          wines={<PlaceWinesSection place={`fr:${selectedFrance.id}`} title={translate("이 산지의 뀌베")} onPickWine={pickWine} onPickProducer={pickProducer} />} />
      )}

      {text(featPanel && feat.kind === "producer" && (
        <ProducerPanel
          id={feat.id}
          collapsed={collapsed}
          onClose={clearExtra}
          onToggle={() => setCollapsed((c) => !c)}
          onPickWine={pickWine}
          onPickProducer={pickProducer}
          onPickPlace={openPlace}
          onHighlight={(places, at) => highlightPlaces(places, at ? [at] : [])}
          onZoom={(c) => fly(ptBox(c))}
        />
      ))}
      {text(featPanel && feat.kind === "wine" && (
        <WinePanel
          id={feat.id}
          collapsed={collapsed}
          onClose={clearExtra}
          onToggle={() => setCollapsed((c) => !c)}
          onPickWine={pickWine}
          onPickProducer={pickProducer}
          onPickPlace={openPlace}
          onLoaded={onWineLoaded}
        />
      ))}

      {text(story === "tour" && !selected && !feat && (
        <TourCard stops={tour} index={tourIdx} onStep={stepTour} onOpen={pickId} onClose={closeStory} />
      ))}
      {text(story === "history" && !selected && !feat && (
        <HistoryBar events={history} index={histIdx} onStep={stepHistory} onClose={closeStory} />
      ))}

      {openError && <div className="library-error" role="alert">{translate(openError)} <button onClick={() => setOpenError("")}>{translate("닫기")}</button></div>}
      {!embed && <Drawer open={!!drawer} onClose={closeDrawer} built={index?.built}>
        {narrow && (
          <>
            <div className="drawer-shortcuts"><LanguageSwitcher />{storyChips}{drawer && helpMenu}</div>
            {(terroirChip || classChips.length > 0 || cfg.parcelExplorer) && (
              <div className="drawer-shortcuts">{terroirChip}{text(classChips)}{cfg.parcelExplorer && parcelStatus}</div>
            )}
          </>
        )}
        <LibrarySection initiallyCollapsed={drawer === "regions"} onSceneOpen={scene=>{void openSavedScene(scene);}} onFilm={beginFilm} scenes={scenes} tab={libraryTab} onTab={setLibraryTab} onOpen={item => { void openItem(item); }} />
        <DrawerRegions key={cfg.id} entries={index?.entries ?? []} cfg={cfg} groups={appellationGroups} communes={cp.index?.communes ?? []}
          onRegion={switchRegion}
          onStats={() => { setStats(true); closeDrawer(); }}
          onPick={id => { pickAppellation(id); closeDrawer(); }}
          onDistrict={id => { selectDistrict(id); closeDrawer(); }}
          onCommune={id => { selectCommune(id); closeDrawer(); }}
          onFeature={(kind, id) => { openFeature(kind, id, true); closeDrawer(); }}>
          {text(index ? (
            <Sidebar
              tree={tree}
              selected={selected}
              onPick={(e) => {
                pick(e, true);
                setDrawer(null);
              }}
            />
          ) : (
            <p className="muted">{translate("불러오는 중…")}</p>
          ))}
        </DrawerRegions>
      </Drawer>}

      <div className="bottom-left">
        <LayerSwitcher
          value={basemap}
          onChange={value => { setBasemap(value); try { localStorage.setItem("winegis.basemap",value); } catch { /* Explicit choice still works without storage. */ } }}
          analysis={analysis}
          onAnalysis={setAnalysis}
          layers={activeLayers}
          onLayers={setLayers}
          region={cfg}
        />
        {!narrow && <MapLegend {...legendProps} rows={legendRows} narrow={false} />}
      </div>

      {narrow && !filming && <MapLegend {...legendProps} rows={legendRows} narrow />}
      <div className="weather-overlay">
      {weather.status === "ready" && shownWeather?.clouds && !webglFallback && (
        <WeatherHaze basemap={basemap} effect={weatherEffect(weather.sample)} pitch={sunCamera.pitch}
          night={sun.elevation <= 0} />
      )}
      {sunInstant !== null && annotationMap && !webglFallback && <>
        {shownWeather?.clouds && <CloudFx map={annotationMap} sky={sky} wind={groundWind} azimuth={sun.azimuth} elevation={sun.elevation} basemap={basemap} level={fxLevel} />}
        <RainFx map={annotationMap} rain={rain} wind={groundWind} level={fxLevel} />
        {shownWeather?.wind && <WindFlow map={annotationMap} instant={windInstant(sunView.date, sunInstant)} level={fxLevel} rain={rain} wind={groundWind} onStatus={setWindStatus} />}
      </>}
      </div>
      {weatherShown && (
        <SunlightControl state={sunlight} view={sunView} onChange={setSunlight} weather={weather} now={now}
          map={annotationMap} narrow={narrow} bearing={sunCamera.bearing} lat={sunCenter.lat} lng={sunCenter.lng} windStatus={windStatus} />
      )}

      {text(profileShown && (
        <ProfilePanel
          profile={line ? profile : null}
          loading={profileState.loading}
          error={line ? profileState.error : null}
          hint={drawing ? (draftStart ? "끝점을 누르세요. Esc로 취소" : "지도에서 시작점을 누르세요. 동서 방향으로 그으면 경사면 단면이 보입니다.") : null}
          onClose={closeProfile}
          onHover={setHoverD}
          onPickId={(id, kind) => kind ? openFeature(kind,id,true) : pickId(id)}
        />
      ))}

      {text(!profileShown && (
        <ComparePanel
          entries={compared}
          open={compareOpen && compared.length > 0}
          onOpen={() => setCompareOpen(true)}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareIds((ids) => ids.filter((x) => x !== id))}
          onPickId={pickId}
        />
      ))}

      {text(stats && <StatsPanel tree={tree} onClose={() => setStats(false)} onPickId={pickId} />)}

      {!embed && !narrow && <div className="top-right"><BusinessPill /><LanguageMenu />{helpMenu}</div>}
      {(embed || !narrow) && weatherPill}
      {text(showCoach({ requested: coach, catalogReady: !!index, hasSelection: !!(selected || feat), webglFallback, mapLoaded }) && <Suspense fallback={null}><Coach narrow={narrow} onClose={() => setCoach(false)} /></Suspense>)}

      {!embed && annotationMap && !filming && <ShareActions map={annotationMap} captureScene={captureScene}
        place={selectedPlace} onSharePins={openScene} />}
      {sceneDraft && <SceneDialog scene={sceneDraft.scene} initialName={sceneDraft.name} unsupportedSelection={sceneDraft.unsupported} scenes={scenes} onClose={() => setSceneDraft(null)} onLibrary={() => {setSceneDraft(null);setLibraryTab("scenes");setDrawer("menu");}} />}
      {!embed && !filming && <Suspense fallback={null}><Annotations map={annotationMap} pins={pins} setPins={setPins} shared={viewingSnapshot} onPersonal={()=>{setPins(personalAnnotations());setViewingSnapshot(false);}} setPicking={setPickingPin} onOpen={()=>{setSelectedId(null);clearExtra();setDrawer(null);}} onShare={openScene} otherSelection={selectedId ?? feat?.id ?? ""}/></Suspense>}
      {new URLSearchParams(location.search).has("scene") && !initialScene && <div className="library-error" role="alert">{translate("장면 링크가 올바르지 않습니다. 기본 지도로 열었습니다.")}</div>}
      {filming && mapHandle.current && <Filming map={mapHandle.current} scenes={scenes} folderId={filming} capture={captureScene} apply={applyFilmScene} ready={()=>weatherReady.current} onFilmed={playFilm} mapSettings={<>
        <div className="film-segment" role="group" aria-label={translate('지도 시점')}>
          <button aria-pressed={!terrain} onClick={()=>{setTerrain(false);mapHandle.current?.jumpTo({pitch:0});}}>2D</button>
          <button aria-pressed={terrain} disabled={!cfg.terrain.view3d} onClick={()=>{setTerrain(true);mapHandle.current?.jumpTo({pitch:60});}}>3D</button>
        </div>
        <LayerSwitcher inline value={basemap} onChange={setBasemap} analysis={analysis} onAnalysis={setAnalysis} layers={activeLayers} onLayers={setLayers} region={cfg}/>
      </>} onClose={async()=>{await filmRestore.current?.();}} />}
      {!narrow && !hideKept && <HighlightList items={keptHighlights} remove={removeHighlight} clear={()=>{setKeptHighlights([]);setSelectedId(null);clearExtra();}}/>}
      {exportOpen && mapHandle.current && <MapExport map={mapHandle.current}
        title={selectedPlace || translate(cfg.name)} basemap={translate(BASEMAP_LABEL[basemap])}
        rows={legendRows} hidden={legendFilters.hidden} onClose={() => setExportOpen(false)} />}
      {text(error && <div className="error">{translate("데이터를 불러오지 못했습니다: ")}{text(error)}</div>)}
    </div>
    </HighlightContext.Provider>
    </LibraryContext.Provider>
  );
}
