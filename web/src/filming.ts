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
    shots[id]={move:number(v.move,3,0,60),duration:number(v.duration,5,0,600),unlimited:v.unlimited===true,rotate:v.rotate===true,speed:number(v.speed,6,1,30),direction:v.direction===-1?-1:1};
  }
  return {ratio:['free','screen','16:9','9:16','1:1'].includes(s?.ratio ?? '') ? s!.ratio! : '16:9',shots};
}
export function filmCrop(width: number,height: number,ratio: FilmRatio) {
  if(ratio==='screen')return {x:0,y:0,w:width,h:height};
  const inset=Math.min(24,width*.05,height*.05);
  const w=width-inset*2, h=height-inset*2;
  const r=ratio==='free'?w/h:ratio==='16:9'?16/9:ratio==='9:16'?9/16:1;
  const c=fitCrop(w,h,r);
  return {...c,x:c.x+inset,y:c.y+inset};
}

export function filmEasing(
  seconds: number,
  shot: ShotSettings,
  fromChain = false,
  toChain = !shot.unlimited && shot.duration === 0,
): (t: number) => number {
  if (seconds <= 0 || shot.rotate || (fromChain && toChain)) return t => t;

  // Cubic Hermite curves: zero slope at rest, unit slope through a shared waypoint.
  if (fromChain) return t => t * (1 + t * (1 - t));
  if (toChain) return t => t * t * (2 - t);
  return t => t * t * (3 - 2 * t);
}

export function turnBearing(bearing: number,seconds: number,shot: ShotSettings) {
  return bearing + (shot.rotate ? shot.direction * shot.speed * seconds : 0);
}

export function shotStartTime(ids: string[], settings: FilmSettings, index: number) {
  return ids.slice(0,index+1).reduce((sum,id,i)=>{
    const shot=settings.shots[id]??DEFAULT_SHOT;
    return sum+(i?shot.move:0)+(i<index?shot.duration:0);
  },0);
}
