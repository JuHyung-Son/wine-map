import { fitCrop } from './mapExport';
export type FilmRatio = 'free' | 'screen' | '16:9' | '9:16' | '1:1';
export interface ShotSettings { move: number; duration: number; unlimited: boolean; rotate: boolean; speed: number; direction: 1 | -1 }
export interface FilmSettings { ratio: FilmRatio; shots: Record<string, ShotSettings> }
export const DEFAULT_SHOT: ShotSettings = {move:3,duration:5,unlimited:false,rotate:false,speed:6,direction:1};
export const DEFAULT_FILM: FilmSettings = {ratio:'16:9',shots:{}};
const number = (v: unknown, fallback: number, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(min,Math.min(max,v)) : fallback;
export function readFilm(value: unknown): FilmSettings {
  const s=value as Partial<FilmSettings> | null;
  const shots: Record<string,ShotSettings> = {};
  if(s?.shots && typeof s.shots === 'object') for(const [id,v] of Object.entries(s.shots)) {
    if(!v || typeof v !== 'object') continue;
    shots[id]={move:number(v.move,3,0,60),duration:number(v.duration,5,1,600),unlimited:v.unlimited===true,rotate:v.rotate===true,speed:number(v.speed,6,1,30),direction:v.direction===-1?-1:1};
  }
  return {ratio:['free','screen','16:9','9:16','1:1'].includes(s?.ratio ?? '') ? s!.ratio! : '16:9',shots};
}
export function filmCrop(width: number,height: number,ratio: FilmRatio) {
  if(ratio==='screen')return {x:0,y:0,w:width,h:height};
  const left=width>900?340:16, top=80;
  const w=Math.max(120,width-left-16), h=Math.max(120,width>900?height-200:height*.36-24);
  const r=ratio==='free'?w/h:ratio==='16:9'?16/9:ratio==='9:16'?9/16:1;
  const c=fitCrop(w,h,r);
  return {...c,x:c.x+left,y:c.y+top};
}
export function turnBearing(bearing: number,seconds: number,shot: ShotSettings) {
  return bearing + (shot.rotate ? shot.direction * shot.speed * seconds : 0);
}
