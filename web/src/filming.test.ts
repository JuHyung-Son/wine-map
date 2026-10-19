import {expect,it} from 'vitest';
import {DEFAULT_SHOT,readFilm,filmCrop,turnBearing} from './filming';
it('normalizes saved playback settings',()=>{
 expect(readFilm(null).ratio).toBe('16:9');
 const s=readFilm({ratio:'bad',shots:{a:{speed:100,duration:0,move:-3,direction:-1,rotate:true}}});
 expect(s.shots.a).toMatchObject({speed:30,duration:1,move:0,direction:-1,rotate:true});
});
it('fits the crop in the available workspace without resizing the map',()=>{
 for(const [w,h] of [[1400,900],[390,844]]) for(const ratio of ['free','16:9','9:16','1:1'] as const){
  const c=filmCrop(w,h,ratio);
  expect(c.x).toBeGreaterThanOrEqual(w>900?332:0);expect(c.x+c.w).toBeLessThanOrEqual(w);expect(c.y).toBeGreaterThanOrEqual(80);expect(c.y+c.h).toBeLessThanOrEqual(h);
  expect(c.w).toBeLessThanOrEqual(w);expect(c.h).toBeLessThanOrEqual(h);
  if(ratio==='9:16')expect(c.w/c.h).toBeCloseTo(9/16);
 }
});
it('rotates beyond one turn at elapsed-time speed in either direction',()=>{
 const s={...DEFAULT_SHOT,rotate:true,speed:6};
 expect(turnBearing(350,70,s)).toBe(770);
 expect(turnBearing(350,70,{...s,direction:-1})).toBe(-70);
 expect(turnBearing(350,70,DEFAULT_SHOT)).toBe(350);
});
it('retains per-folder filming settings in scene storage',async()=>{
 const {readSceneLibrary,writeSceneLibrary}=await import('./scenes');
 const film=readFilm({ratio:'9:16',countdown:false,shots:{a:{...DEFAULT_SHOT,rotate:true,unlimited:true}}});
 const data={folders:[{id:'f',name:'Film',film}],saved:[],lastFolder:'f'};
 expect(readSceneLibrary(writeSceneLibrary(data))).toEqual(data);
});
it('has translations for filming controls',async()=>{
 const en=(await import('./locales/en.json')).default as Record<string,string>,ko=(await import('./locales/ko.json')).default as Record<string,string>;
 const files=import.meta.glob('./components/Filming.tsx',{eager:true,query:'?raw',import:'default'});
 for(const file of Object.values(files))for(const m of String(file).matchAll(/translate\('([^']*)'\)/g)){expect(en[m[1]],m[1]).toBeTruthy();expect(ko[m[1]],m[1]).toBeTruthy();}
});

it('uses full map for current screen and preserves free ratio settings',()=>{
 expect(filmCrop(1400,900,'screen')).toEqual({x:0,y:0,w:1400,h:900});
 expect(readFilm({ratio:'free'}).ratio).toBe('free');
});
