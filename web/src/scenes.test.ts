import { expect, it } from 'vitest';
import { ALL_WEATHER, readScene, sceneSun, sceneURL, readScenes, writeScenes, type Scene } from './scenes';
import { DEFAULT_LAYERS } from './map/extraLayers';
const scene: Scene = {camera:{center:[4.95,47.18],zoom:13.5,bearing:17,pitch:40},region:'burgundy',basemap:"atlas",analysis:'slope',layers:{...DEFAULT_LAYERS,soil:true,soilOpacity:.4},terrain:true,lang:'en'};
it('round trips scenes with and without selection, excluding private names and unrelated query parameters', () => {
 for (const s of [scene,{...scene,item:{kind:'climat' as const,id:'romanee-conti'}}]) {
  const url=new URL(sceneURL('https://winegis.com/?secret=value&debug',s));
  expect(readScene(url.search)).toEqual(s);expect(url.searchParams.has('secret')).toBe(false);expect(url.searchParams.has('debug')).toBe(false);
 }
});
it('rejects corrupt, unsupported and unsafe scene links', () => {
 const url=new URL(sceneURL('https://winegis.com',scene));
 for(const value of ['null','broken',JSON.stringify({v:2}),JSON.stringify({v:1,region:'__proto__'})]){url.searchParams.set('scene',value);expect(readScene(url.search)).toBeNull();}
 for(const [key,value] of [['view','NaN,1,12,0,0'],['lang','xx'],['kind','bad'],['terrain','0']]){const u=new URL(sceneURL('https://winegis.com',scene));u.searchParams.set(key,value);expect(readScene(u.search)).toBeNull();}
 const s={...scene,layers:{...scene.layers,soilOpacity:2}};expect(readScene(new URL(sceneURL('https://winegis.com',s)).search)).toBeNull();
});
it('preserves saved scenes while rejecting malformed local entries',()=>{
 const list=[{id:'one',name:'Personal name',scene}];expect(readScenes(writeScenes(list))).toEqual(list);
 expect(readScenes('null')).toEqual([]);expect(readScenes('bad')).toEqual([]);
 const raw=JSON.parse(writeScenes(list));expect(readScenes(JSON.stringify([null,{},...raw,...raw]))).toEqual(list);
});
it('has both language catalogs for scene messages',async()=>{
 const en=(await import('./locales/en.json')).default as Record<string,string>, ko=(await import('./locales/ko.json')).default as Record<string,string>;
 const files=import.meta.glob('./components/Scenes.tsx',{eager:true,query:'?raw',import:'default'});
 for(const file of Object.values(files)) for(const m of String(file).matchAll(/translate\('([^']*)'\)/g)){expect(en[m[1]],m[1]).toBeTruthy();expect(ko[m[1]],m[1]).toBeTruthy();}
});

import { readSceneLibrary, writeSceneLibrary, deleteSceneFolder, moveScene } from './scenes';
it('migrates old scenes to unfiled without changing camera or name',()=>{
 const saved=[{id:'one',name:'Keep me',scene}];
 const data=readSceneLibrary(writeScenes(saved));
 expect(data).toEqual({folders:[],saved,lastFolder:''});
 expect(readSceneLibrary(writeSceneLibrary(data))).toEqual(data);
});
it('moves a scene without copying or altering it, and persists the folder',()=>{
 const data={folders:[{id:'a',name:'Video'},{id:'b',name:'Later'}],saved:[{id:'one',name:'View',scene,folderId:'a'}],lastFolder:'a'};
 const moved=moveScene(data,'one','b');
 expect(moved.saved).toEqual([{...data.saved[0],folderId:'b'}]);
 expect(readSceneLibrary(writeSceneLibrary(moved))).toEqual(moved);
 expect(moveScene(data,'one','missing')).toBe(data);
 expect(moveScene(data,'one','').saved[0].folderId).toBeUndefined();
});
it('deletes only the folder and its scenes, never unfiled or other folders',()=>{
 const data={folders:[{id:'a',name:'Video'},{id:'b',name:'Later'}],saved:[{id:'one',name:'A',scene,folderId:'a'},{id:'two',name:'B',scene,folderId:'b'},{id:'three',name:'C',scene}],lastFolder:'a'};
 const deleted=deleteSceneFolder(data,'a');
 expect(deleted.folders).toEqual([{id:'b',name:'Later'}]);expect(deleted.saved.map(s=>s.id)).toEqual(['two','three']);expect(deleted.lastFolder).toBe('');
 expect(deleteSceneFolder(data,'')).toBe(data);
 expect(readSceneLibrary(writeSceneLibrary(deleted))).toEqual(deleted);
});
it('keeps orphaned scenes in unfiled when loading storage',()=>{
 const raw=JSON.stringify({v:2,folders:[],saved:JSON.parse(writeScenes([{id:'one',name:'A',scene,folderId:'missing'}])),lastFolder:'missing'});
 expect(readSceneLibrary(raw).saved[0].folderId).toBeUndefined();
 expect(readSceneLibrary(raw).lastFolder).toBe('');
});

it('preserves older scenes missing the new vineyard switch without accepting malformed values',()=>{
 const url=new URL(sceneURL('https://winegis.com',scene));
 const state=JSON.parse(url.searchParams.get('scene')!);delete state.layers.vineyards;delete state.layers.parcels;
 url.searchParams.set('scene',JSON.stringify(state));
 expect(readScene(url.search)?.layers).toMatchObject({vineyards:true,parcels:false});
 state.layers.vineyards='false';url.searchParams.set('scene',JSON.stringify(state));
 expect(readScene(url.search)).toBeNull();
});

it('preserves Japanese in shared and saved scenes', () => {
 const japanese:Scene={...scene,lang:'ja'};
 expect(readScene(new URL(sceneURL('https://winegis.com',japanese)).search)).toEqual(japanese);
 const saved=[{id:'ja',name:'日本語の地図',scene:japanese}];
 expect(readScenes(writeScenes(saved))).toEqual(saved);
});

it('restores the terroir choice and keeps older scenes off by default',()=>{
 const url=new URL(sceneURL('https://winegis.com',{...scene,layers:{...scene.layers,terroir:true}}));
 expect(readScene(url.search)?.layers.terroir).toBe(true);
 const old=JSON.parse(url.searchParams.get('scene')!);
 delete old.layers.terroir;
 url.searchParams.set('scene',JSON.stringify(old));
 expect(readScene(url.search)).toEqual(scene);
});

it('round-trips optional view settings without leaking an empty pin collection', () => {
  const current: Scene = {...scene, annotations:[], lang:'ja',
    sunlight:{date:'0621', minutes:900},
    legend:{hidden:['등급:grand','등급:premier'], boundary:'outline', parents:false},
    layers:{...scene.layers, grades:false, crus:false},
  };
  const url = new URL(sceneURL('https://winegis.com', current));
  expect(url.searchParams.get('view')).toBe('4.95,47.18,13.5,17,40');
  expect(url.searchParams.get('terrain')).toBe('1');
  expect(JSON.parse(url.searchParams.get('scene')!)).not.toHaveProperty('annotations');
  expect(readScene(url.search)).toEqual({...current, annotations:undefined});
});

it('round-trips a dated 2D scene and drops the effect settings of older links', () => {
  const dated: Scene = {...scene, terrain:false, sunlight:{date:'2021-04-08', minutes:1437}};
  const url = new URL(sceneURL('https://winegis.com', dated));
  expect(readScene(url.search)).toEqual(dated);
  const raw = JSON.parse(url.searchParams.get('scene')!);
  Object.assign(raw.sunlight, {fx:'off', wind:true, cyclones:true}); // options that no longer exist
  url.searchParams.set('scene', JSON.stringify(raw));
  expect(readScene(url.search)?.sunlight).toEqual({date:'2021-04-08', minutes:1437});
});

it('reads pre-overlay v1 links and ignores invalid extensions independently', () => {
  const query = new URLSearchParams('lang=en&view=4.95,47.18,13.5,17,40&terrain=1');
  const legacy = {v:1, region:'burgundy', basemap:"atlas", analysis:'slope',
    layers:{grades:true, lieuxdits:true, soil:true, soilOpacity:.4, hydro:false, domaines:true}};
  query.set('scene', JSON.stringify(legacy));
  expect(readScene(query.toString())).toEqual(scene);
  const sunlight = {date:'1221', minutes:360};
  for (const legend of [{hidden:[1]}, {hidden:['unknown:key'],boundary:'fill',parents:false},
    {hidden:[],boundary:'invalid',parents:true}, {hidden:[],boundary:'fill',parents:0}]) {
    query.set('scene', JSON.stringify({...legacy, sunlight, legend}));
    expect(readScene(query.toString())).toEqual({...scene, sunlight});
  }
  const legend = {hidden:[], boundary:'outline', parents:true};
  for (const invalid of [{date:'0229', minutes:480}, {date:'2023-02-29', minutes:480}, {date:'live', minutes:480}, ...[-1,1440,500.5,'600'].map(minutes => ({date:'0321', minutes}))]) {
    query.set('scene', JSON.stringify({...legacy, sunlight:invalid, legend}));
    expect(readScene(query.toString())).toEqual({...scene, legend});
  }
});

it('round trips Atlas fill strength, defaults old scenes to full strength and rejects invalid scales', () => {
 for (const fillOpacity of [0, 0.37, 1]) {
  const s: Scene = {...scene, basemap:'atlas', layers:{...scene.layers,fillOpacity}};
  const url = new URL(sceneURL('https://winegis.com',s));
  expect(readScene(url.search)).toEqual(s);
  const raw = JSON.parse(url.searchParams.get('scene')!);
  delete raw.layers.fillOpacity;
  url.searchParams.set('scene',JSON.stringify(raw));
  expect(readScene(url.search)?.layers.fillOpacity).toBe(1);
  for (const invalid of [-1,1.01,null,'0']) {
   raw.layers.fillOpacity=invalid;
   url.searchParams.set('scene',JSON.stringify(raw));
   expect(readScene(url.search)).toBeNull();
  }
 }
});

it('ignores legacy forest state and preserves the building switch', () => {
 const url = new URL(sceneURL('https://winegis.com',{...scene,layers:{...scene.layers,buildings3d:false}}));
 expect(readScene(url.search)?.layers).toMatchObject({buildings3d:false});
 const legacy = JSON.parse(url.searchParams.get('scene')!);
 delete legacy.layers.buildings3d;
 legacy.layers.forest3d = false;
 url.searchParams.set('scene', JSON.stringify(legacy));
 expect(readScene(url.search)?.layers).toMatchObject({buildings3d:true});
 expect(readScene(url.search)?.layers).not.toHaveProperty("forest3d");
});

it('round-trips film weather and sun playback, and films older scenes without either', () => {
  const read = (s: Scene) => readScene(new URL(sceneURL('https://winegis.com', s)).search);
  expect(read(scene)).not.toHaveProperty('weather');
  const rain: Scene = {...scene, sunlight:{date:'2023-11-04', minutes:600}, weather:{wind:true, rain:true, clouds:false}};
  expect(read(rain)).toEqual(rain);
  const play: Scene = {...scene, sunlight:{date:'0621', minutes:360, play:true}};
  expect(read(play)).toEqual(play);
  expect(read({...scene, weather:{} as Scene['weather']})?.weather).toEqual(ALL_WEATHER);
  for (const invalid of [true, {wind:'yes'}, {rain:1}]) {
    expect(read({...scene, weather:invalid as unknown as Scene['weather']})).toEqual(scene);
  }
});

it('takes the moment from the sunlight, and the live one for weather alone', () => {
  expect(sceneSun(scene)).toBeNull();
  expect(sceneSun({sunlight:{date:'2023-11-04', minutes:600, play:true}, weather:ALL_WEATHER})).toEqual({on:true, date:'2023-11-04', minutes:600});
  expect(sceneSun({weather:ALL_WEATHER})).toMatchObject({on:true, date:'live'});
});
