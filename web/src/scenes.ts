import { LANGUAGES, type Locale } from './locale';
import {readAnnotations, type Annotation} from './annotations';
import { readFilm, type FilmSettings } from './filming';
import { readCamera, readShare, shareURL, type Camera, type LibraryItem } from './library';
import { legendToggleTargets, type LegendFilterState } from './map/legendFilters';
import { REGIONS, REGION_LIST, type RegionId } from './regions';
import { DEFAULT_LAYERS, type LayerToggles } from './map/extraLayers';
import { isIsoDate, isSeasonDate, type SunlightState, type SunView } from './map/sunlight';
import type { Basemap, Analysis } from './map/style';

const legendKeys = new Set(REGION_LIST.flatMap(legendToggleTargets).map(target => target.key));
/** The weather layers a film shows. */
export interface SceneWeather { wind: boolean; rain: boolean; clouds: boolean }
export const ALL_WEATHER: SceneWeather = {wind:true, rain:true, clouds:true};
export interface Scene {
  /** `play` runs the clock from `minutes` on while the scene is filmed. */
  sunlight?: Pick<SunView, 'date' | 'minutes'> & {play?: boolean};
  /** Films without it show no weather. It is the weather of the sunlight's date, or the live one without `sunlight`. */
  weather?: SceneWeather;
  legend?: LegendFilterState;
  camera: Camera; region: RegionId; basemap: Basemap; analysis: Analysis;
  layers: LayerToggles; terrain: boolean; lang: Locale;
  annotations?: Annotation[];
  item?: Pick<LibraryItem, 'kind' | 'id'>;
}
export function sceneSun({sunlight, weather}: Pick<Scene, 'sunlight' | 'weather'>): SunlightState | null {
  if (sunlight) return {on:true, date:sunlight.date, minutes:sunlight.minutes};
  return weather ? {on:true, date:'live', minutes:720} : null;
}
export interface SavedScene { id: string; name: string; scene: Scene; folderId?: string }
export const SCENES_KEY = 'winegis.scenes.v1';
export function sceneURL(origin: string, scene: Scene): string {
  const url = new URL(shareURL(origin, scene.item ? {...scene.item, name: ''} : null, scene.lang, scene.camera, scene.terrain));
  const {region, basemap, analysis, layers, sunlight, weather, legend, annotations} = scene;
  url.searchParams.set('scene', JSON.stringify({
    v:1, region, basemap, analysis, layers, sunlight, weather, legend,
    annotations: annotations?.length ? annotations : undefined,
  }));
  return url.href;
}
export async function createShortURL(raw: string): Promise<string> {
  const { origin, search } = new URL(raw);
  const response = await fetch('/api/shares', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: search }),
  });
  if (!response.ok) throw new Error('share');
  const { id } = await response.json();
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{16}$/.test(id)) throw new Error('id');
  return origin + '/s/' + id;
}

export function readScene(search: string): Scene | null {
  try {
    const q = new URLSearchParams(search), raw = q.get('scene');
    if (!raw || raw.length > 700000) return null;
    const s = JSON.parse(raw), camera = readCamera(q.get('view')), lang = q.get('lang');
    // "plan" is the former general map in older links, now part of Atlas.
    if (!s || s.v !== 1 || !Object.hasOwn(REGIONS,s.region) || !camera || !Object.hasOwn(LANGUAGES, lang ?? '') || !['satellite','atlas','plan'].includes(s.basemap) || !['none','slope','aspect'].includes(s.analysis)) return null;
    if (s.layers && !Object.hasOwn(s.layers, "fillOpacity")) s.layers.fillOpacity = DEFAULT_LAYERS.fillOpacity;
    if (!(s.layers?.fillOpacity >= 0 && s.layers.fillOpacity <= 1)) return null;
    // Preserve saved scenes when an overlay is added.
    for (const key of ["terroir", "vineyards", "parcels", "crus", "buildings3d"] as const) {
      if (s.layers && !Object.hasOwn(s.layers, key)) s.layers[key] = DEFAULT_LAYERS[key];
    }
    if (!s.layers || Object.entries(DEFAULT_LAYERS).some(([k,v]) => typeof s.layers[k] !== typeof v) || !Number.isFinite(s.layers.soilOpacity) || s.layers.soilOpacity < 0 || s.layers.soilOpacity > 1) return null;
    if (q.has('terrain') && q.get('terrain') !== '1') return null;
    const item = readShare(search)?.item;
    if ((q.has('kind') || q.has('id')) && !item) return null;
    const annotations = readAnnotations(s.annotations ?? []);
    if (!annotations) return null;
    const layers = Object.fromEntries(Object.keys(DEFAULT_LAYERS).map(k => [k,s.layers[k]])) as unknown as LayerToggles;
    const options: Pick<Scene, 'sunlight' | 'weather' | 'legend'> = {};
    const {sunlight, weather, legend} = s;
    if (sunlight && (isSeasonDate(sunlight.date) || isIsoDate(sunlight.date)) && Number.isInteger(sunlight.minutes)
        && sunlight.minutes >= 0 && sunlight.minutes < 1440) {
      options.sunlight = {date:sunlight.date, minutes:sunlight.minutes, ...(sunlight.play === true ? {play:true} : {})};
    }
    if (weather && typeof weather === 'object') {
      const {wind, rain, clouds} = {...ALL_WEATHER, ...weather};
      if ([wind, rain, clouds].every(on => typeof on === 'boolean')) options.weather = {wind, rain, clouds};
    }
    if (legend && Array.isArray(legend.hidden)
        && legend.hidden.every((key: unknown) => typeof key === 'string' && legendKeys.has(key))
        && ['fill','outline'].includes(legend.boundary) && typeof legend.parents === 'boolean') {
      options.legend = {hidden:legend.hidden, boundary:legend.boundary, parents:legend.parents};
    }
    return {...options, ...(s.annotations ? {annotations} : {}), camera, region:s.region, basemap:s.basemap === "satellite" ? "satellite" : "atlas", analysis:s.analysis, layers, lang:lang as Scene['lang'], terrain:q.get('terrain') === '1', ...(item ? {item} : {})};
  } catch { return null; }
}
export function readScenes(raw: string | null): SavedScene[] {
  try {
    const data = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.flatMap(x => {
      if (!x || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string' || !x.name.trim() || x.name.length > 80 || typeof x.query !== 'string') return [];
      const scene = readScene(x.query);
      return scene ? [{id:x.id, name:x.name, scene, ...(typeof x.folderId === 'string' ? {folderId:x.folderId} : {})}] : [];
    }).filter((x,i,a) => a.findIndex(y => y.id === x.id) === i);
  } catch { return []; }
}
export function writeScenes(scenes: SavedScene[]): string {
  return JSON.stringify(scenes.map(({id,name,scene,folderId}) => ({id,name,...(folderId ? {folderId} : {}),query:new URL(sceneURL('https://winegis.com',scene)).search})));
}


export interface SceneFolder { id: string; name: string; film?: FilmSettings }
export interface SceneLibrary { folders: SceneFolder[]; saved: SavedScene[]; lastFolder: string }
export function readSceneLibrary(raw: string | null): SceneLibrary {
  const empty: SceneLibrary = {folders:[], saved:[], lastFolder:''};
  try {
    const data = JSON.parse(raw ?? '[]');
    // Existing v1 arrays migrate in place on the next successful write.
    if (Array.isArray(data)) return {...empty, saved:readScenes(raw)};
    if (data?.v !== 2 || !Array.isArray(data.folders) || !Array.isArray(data.saved)) return empty;
    const folders: SceneFolder[] = data.folders.filter((f: SceneFolder) => f && typeof f.id === 'string' && f.id && typeof f.name === 'string' && f.name.trim() && f.name.length <= 80)
      .filter((f: SceneFolder,i: number,a: SceneFolder[]) => a.findIndex(x => x.id === f.id) === i)
      .map((f: SceneFolder) => ({id:f.id,name:f.name,...(f.film ? {film:readFilm(f.film)} : {})}));
    const valid = (id: string) => folders.some(f => f.id === id);
    const saved = readScenes(JSON.stringify(data.saved)).map(s => valid(s.folderId ?? '') ? s : {...s,folderId:undefined});
    return {folders,saved,lastFolder:valid(data.lastFolder) ? data.lastFolder : ''};
  } catch { return empty; }
}
export function writeSceneLibrary(data: SceneLibrary): string {
  return JSON.stringify({v:2,folders:data.folders,saved:JSON.parse(writeScenes(data.saved)),lastFolder:data.lastFolder});
}
export function deleteSceneFolder(data: SceneLibrary, id: string): SceneLibrary {
  if (!id || !data.folders.some(f => f.id === id)) return data;
  return {...data,folders:data.folders.filter(f => f.id !== id),saved:data.saved.filter(s => s.folderId !== id),lastFolder:data.lastFolder === id ? '' : data.lastFolder};
}
export function moveScene(data: SceneLibrary, id: string, folderId: string): SceneLibrary {
  if (folderId && !data.folders.some(f => f.id === folderId)) return data;
  return {...data,saved:data.saved.map(s => s.id === id ? {...s,folderId:folderId || undefined} : s)};
}
