import { readCamera, readShare, shareURL, type Camera, type LibraryItem } from './library';
import { REGIONS, type RegionId } from './regions';
import { DEFAULT_LAYERS, type LayerToggles } from './map/extraLayers';
import type { Basemap, Analysis } from './map/style';
export interface Scene {
  camera: Camera; region: RegionId; basemap: Basemap; analysis: Analysis;
  layers: LayerToggles; terrain: boolean; lang: 'ko' | 'en';
  item?: Pick<LibraryItem, 'kind' | 'id'>;
}
export interface SavedScene { id: string; name: string; scene: Scene }
export const SCENES_KEY = 'winegis.scenes.v1';
export function sceneURL(origin: string, scene: Scene): string {
  const url = new URL(shareURL(origin, scene.item ? {...scene.item, name: ''} : null, scene.lang, scene.camera, scene.terrain));
  url.searchParams.set('scene', JSON.stringify({v:1, region:scene.region, basemap:scene.basemap, analysis:scene.analysis, layers:scene.layers}));
  return url.href;
}
export function readScene(search: string): Scene | null {
  try {
    const q = new URLSearchParams(search), raw = q.get('scene');
    if (!raw || raw.length > 3000) return null;
    const s = JSON.parse(raw), camera = readCamera(q.get('view')), lang = q.get('lang');
    if (!s || s.v !== 1 || !Object.hasOwn(REGIONS,s.region) || !camera || !['ko','en'].includes(lang ?? '') || !['satellite','plan'].includes(s.basemap) || !['none','slope','aspect'].includes(s.analysis)) return null;
    if (!s.layers || Object.entries(DEFAULT_LAYERS).some(([k,v]) => typeof s.layers[k] !== typeof v) || !Number.isFinite(s.layers.soilOpacity) || s.layers.soilOpacity < 0 || s.layers.soilOpacity > 1) return null;
    if (q.has('terrain') && q.get('terrain') !== '1') return null;
    const item = readShare(search)?.item;
    if ((q.has('kind') || q.has('id')) && !item) return null;
    const layers = Object.fromEntries(Object.keys(DEFAULT_LAYERS).map(k => [k,s.layers[k]])) as unknown as LayerToggles;
    return {camera, region:s.region, basemap:s.basemap, analysis:s.analysis, layers, lang:lang as Scene['lang'], terrain:q.get('terrain') === '1', ...(item ? {item} : {})};
  } catch { return null; }
}
export function readScenes(raw: string | null): SavedScene[] {
  try {
    const data = JSON.parse(raw ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.flatMap(x => {
      if (!x || typeof x.id !== 'string' || !x.id || typeof x.name !== 'string' || !x.name.trim() || x.name.length > 80 || typeof x.query !== 'string') return [];
      const scene = readScene(x.query);
      return scene ? [{id:x.id, name:x.name, scene}] : [];
    }).filter((x,i,a) => a.findIndex(y => y.id === x.id) === i);
  } catch { return []; }
}
export function writeScenes(scenes: SavedScene[]): string {
  return JSON.stringify(scenes.map(({id,name,scene}) => ({id,name,query:new URL(sceneURL('https://winegis.com',scene)).search})));
}
