import {expect,it} from 'vitest';
import {DEFAULT_SHOT,readFilm,filmCrop,turnBearing,shotStartTime} from './filming';
it('normalizes saved playback settings',()=>{
 expect(readFilm(null).ratio).toBe('16:9');
 const s=readFilm({ratio:'bad',shots:{a:{speed:100,duration:0,move:-3,direction:-1,rotate:true}}});
 expect(s.shots.a).toMatchObject({speed:30,duration:0.1,move:0,direction:-1,rotate:true});
});
it('fits the crop in the available workspace of the editor map',()=>{
 for(const [w,h] of [[1400,900],[390,844]]) for(const ratio of ['free','16:9','9:16','1:1'] as const){
  const c=filmCrop(w,h,ratio);
  expect(c.x).toBeGreaterThanOrEqual(0);expect(c.x+c.w).toBeLessThanOrEqual(w);expect(c.y).toBeGreaterThanOrEqual(0);expect(c.y+c.h).toBeLessThanOrEqual(h);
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

it('only selects explicit AVC codecs in an MP4 container',async()=>{
 const {filmMimeType}=await import('./filmRecording');
 expect(filmMimeType(t=>t==='video/mp4'||t.includes('vp9'))).toBeUndefined();
 expect(filmMimeType(t=>t==='video/mp4;codecs=avc1.420028')).toBe('video/mp4;codecs=avc1.420028');
 expect(filmMimeType(()=>false)).toBeUndefined();
});

it('counts incoming transitions when preview starts from a selected shot',()=>{
 const settings={ratio:'16:9' as const,shots:{}};
 expect(shotStartTime(['a','b','c'],settings,0)).toBe(0);
 expect(shotStartTime(['a','b','c'],settings,1)).toBe(8);
 expect(shotStartTime(['a','b','c'],settings,2)).toBe(16);
});

it('exports full-HD independent of preview size while keeping aspect ratio',async()=>{
 const {filmOutputSize}=await import('./filmRecording');
 expect(filmOutputSize({w:480,h:270})).toEqual({w:1920,h:1080});
 expect(filmOutputSize({w:270,h:480})).toEqual({w:1080,h:1920});
 expect(filmOutputSize({w:240,h:240})).toEqual({w:1080,h:1080});
 expect(filmOutputSize({w:700,h:410})).toEqual({w:1844,h:1080});
});

it('preserves fractional seconds through storage and timeline calculations',()=>{
 const film=readFilm({ratio:'16:9',shots:{a:{...DEFAULT_SHOT,duration:0.5},b:{...DEFAULT_SHOT,move:1.25,duration:0.25}}});
 expect(film.shots.a.duration).toBe(0.5);
 expect(film.shots.b.move).toBe(1.25);
 expect(film.shots.b.duration).toBe(0.25);
 expect(readFilm(JSON.parse(JSON.stringify(film)))).toEqual(film);
 expect(shotStartTime(['a','b'],film,1)).toBe(1.75);
});

 it('preserves native display detail up to 4K instead of reducing Retina exports to HD',async()=>{
 const {filmOutputSize}=await import('./filmRecording');
 expect(filmOutputSize({w:1352,h:760.5},2)).toEqual({w:2704,h:1522});
 expect(filmOutputSize({w:760.5,h:1352},2)).toEqual({w:1522,h:2704});
 expect(filmOutputSize({w:1920,h:1080},2)).toEqual({w:3840,h:2160});
 expect(filmOutputSize({w:1920,h:1080},3)).toEqual({w:3840,h:2160});
});
