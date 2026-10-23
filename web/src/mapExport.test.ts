import { expect, it } from 'vitest';
import { fitCrop, moveCrop, resizeCrop } from './mapExport';
it('fits all output ratios inside the source without distortion', () => {
  for (const ratio of [1, 16/9, 9/16, 1440/900]) {
    const c = fitCrop(1440, 900, ratio);
    expect(c.w/c.h).toBeCloseTo(ratio); expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0);
    expect(c.x+c.w).toBeLessThanOrEqual(1440); expect(c.y+c.h).toBeLessThanOrEqual(900);
  }
});
it('clamps movement and resizes from every corner without losing the ratio', () => {
  const c = { x: 100, y: 100, w: 320, h: 180 };
  expect(moveCrop(c,-999,999,800,600)).toEqual({ ...c, x:0,y:420 });
  for (const corner of ['nw','ne','sw','se'] as const) for (const d of [-1000,-20,20,1000]) {
    const r=resizeCrop(c,corner,d,d,800,600,16/9);
    expect(r.w/r.h).toBeCloseTo(16/9); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x+r.w).toBeLessThanOrEqual(800); expect(r.y+r.h).toBeLessThanOrEqual(600);
  }
});
it('allows independent width and height in free mode', () => {
  expect(resizeCrop({x:0,y:0,w:400,h:300},'se',100,-50,800,600,0)).toEqual({x:0,y:0,w:500,h:250});
});
it('keeps every export UI message in both language catalogs', async () => {
  const en = (await import('./locales/en.json')).default as Record<string, string>;
  const ko = (await import('./locales/ko.json')).default as Record<string, string>;
  const sources = import.meta.glob('./components/MapExport.tsx', { eager: true, query: '?raw', import: 'default' });
  let count = 0;
  for (const source of Object.values(sources)) for (const match of String(source).matchAll(/translate\('([^']*)'\)/g)) {
    expect(en[match[1]], match[1]).toBeTruthy(); expect(en[match[1]], match[1]).not.toMatch(/[가-힣]/);
    expect(ko[match[1]], match[1]).toBeTruthy(); count++;
  }
  expect(count).toBeGreaterThan(10);
});

it('omits credits by default and when disabled, and draws them only when enabled', async () => {
  const { vi } = await import('vitest');
  const { drawExport } = await import('./mapExport');
  const ctx = { drawImage:vi.fn(), measureText:()=>({width:10}), fillRect:vi.fn(), fillText:vi.fn(), font:'', fillStyle:'' };
  const canvas = {width:0,height:0,getContext:()=>ctx};
  vi.stubGlobal('document',{createElement:()=>canvas});
  try {
    const source = {} as HTMLCanvasElement, crop = {x:0,y:0,w:800,h:450};
    expect(drawExport(source,crop,'Source','Note',false)).toBe(canvas);
    expect(ctx.drawImage).toHaveBeenCalledOnce();
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    drawExport(source,crop,'Source','Note');
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    drawExport(source,crop,'Source','Note',true);
    expect(ctx.fillRect).toHaveBeenCalledOnce();
    expect(ctx.fillText).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});

it('reuses recording canvas without allocation or clearing its backing buffer', async () => {
  const {vi}=await import('vitest'); const {drawExport}=await import('./mapExport');
  const create=vi.fn(()=>{throw Error('unexpected allocation');});
  const drawImage=vi.fn();
  const out={get width(){return 800;},set width(_n:number){throw Error('buffer reset');},get height(){return 450;},set height(_n:number){throw Error('buffer reset');},getContext:()=>({drawImage})} as unknown as HTMLCanvasElement;
  vi.stubGlobal('document',{createElement:create});
  try{for(let i=0;i<120;i++)expect(drawExport({} as HTMLCanvasElement,{x:0,y:0,w:800,h:450},'','',false,out)).toBe(out);expect(drawImage).toHaveBeenCalledTimes(120);expect(create).not.toHaveBeenCalled();}finally{vi.unstubAllGlobals();}
});

it('blocks an active map error but permits capture after a successfully rebuilt style',async()=>{
 const {vi}=await import('vitest');
 const {captureMap,watchExportErrors}=await import('./mapExport');
 const handlers=new Map<string,Set<()=>void>>();
 const on=(event:string,fn:()=>void)=>{const set=handlers.get(event)??new Set();set.add(fn);handlers.set(event,set);};
 const off=(event:string,fn:()=>void)=>{handlers.get(event)?.delete(fn);};
 const emit=(event:string)=>{for(const fn of [...(handlers.get(event)??[])])fn();};
 const canvas={width:800,height:600,getContext:()=>({drawImage:vi.fn(),getImageData:()=>({data:[]})})};
 const map={on,off,once:(event:string,fn:()=>void)=>{const once=()=>{off(event,once);fn();};on(event,once);},
  loaded:()=>true,areTilesLoaded:()=>true,isMoving:()=>false,getCanvas:()=>canvas,
  triggerRepaint:()=>queueMicrotask(()=>{emit('render');emit('idle');}),
 } as unknown as import('maplibre-gl').Map;
 vi.stubGlobal('document',{createElement:()=>canvas});
 try {
  watchExportErrors(map);emit('error');
  await expect(captureMap(map,new AbortController().signal)).rejects.toThrow('capture');
  emit('style.load');
  await expect(captureMap(map,new AbortController().signal)).resolves.toBe(canvas);
 }finally{vi.unstubAllGlobals();}
});
