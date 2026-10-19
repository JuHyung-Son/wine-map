import { expect, it } from 'vitest';
import { readScene, sceneURL, readScenes, writeScenes, type Scene } from './scenes';
import { DEFAULT_LAYERS } from './map/extraLayers';
const scene: Scene = {camera:{center:[4.95,47.18],zoom:13.5,bearing:17,pitch:40},region:'burgundy',basemap:'plan',analysis:'slope',layers:{...DEFAULT_LAYERS,soil:true,soilOpacity:.4},terrain:true,lang:'en'};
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
