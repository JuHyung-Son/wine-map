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

it('stamps the full capture with wrapped visible and terrain credits before place, sunlight and note', async () => {
  const {vi} = await import('vitest');
  const {quickExport} = await import('./mapExport');
  const lines: string[] = [];
  const ctx = {
    drawImage:vi.fn(), getImageData:vi.fn(), fillRect:vi.fn(),
    measureText:(text:string) => ({width:text.length * 8}),
    fillText:(text:string) => lines.push(text),
  };
  const canvas = {
    width:260, height:400, clientWidth:130, clientHeight:200, getContext:() => ctx, getBoundingClientRect:() => ({}),
    toBlob:(done:BlobCallback, type:string) => done(new Blob(['png'], {type})),
  };
  const handlers = new Map<string, () => void>();
  const on = (event:string, callback:()=>void) => handlers.set(event, callback);
  const setPixelRatio = vi.fn();
  const map = {
    getPixelRatio:()=>1.5, setPixelRatio, // 3D on a Retina screen
    on, once:on, off:(event:string) => handlers.delete(event),
    triggerRepaint:() => queueMicrotask(() => { handlers.get('idle')?.(); handlers.delete('idle'); handlers.get('render')?.(); }),
    loaded:()=>true, areTilesLoaded:()=>true, isMoving:()=>false, getCanvas:()=>canvas,
    getContainer:()=>({querySelectorAll:()=>[]}), getTerrain:()=>({source:'dem'}), getZoom:()=>13,
    queryRenderedFeatures:()=>[{source:'parcels'}],
    getStyle:()=>({layers:[{source:'base'}, {source:'parcels'}, {source:'abroad'}, {source:'off',layout:{visibility:'none'}}],
      sources:{base:{type:'raster',attribution:'OSM'}, parcels:{type:'vector',attribution:'INAO'},
        abroad:{type:'geojson',attribution:'out of view'}, dem:{attribution:'DEM'}, off:{attribution:'hidden'}}}),
  } as unknown as import('maplibre-gl').Map;
  vi.stubGlobal('devicePixelRatio', 2);
  vi.stubGlobal('document',{createElement:(tag:string) => tag === 'canvas' ? canvas : {
    set innerHTML(value:string) {this.textContent = value;}, textContent:'',
  }});
  try {
    const blob = await quickExport(map, new AbortController().signal, ['Napa', 'Jun 21 · 15:00', 'Note']);
    expect(blob.type).toBe('image/png');
    expect(setPixelRatio.mock.calls).toEqual([[2],[1.5]]);
    expect(ctx.drawImage).toHaveBeenCalledWith(canvas, 0, 0);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every(line => line.length <= 30)).toBe(true);
    expect(lines.join('')).toBe('winegis.com · Data: OSM · INAO · DEM · openstreetmap.org/copyright · Napa · Jun 21 · 15:00 · Note');
    const height = lines.length * 16 + 12;
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 400-height, 260, height);
    await expect(quickExport(map, AbortSignal.abort(), [])).rejects.toMatchObject({name:'AbortError'});
  } finally { vi.unstubAllGlobals(); }
});

it('composes a cropped PNG with only enabled swatches, title, attribution and partner', async () => {
  const { vi } = await import('vitest');
  const { activeSwatches, composePNG } = await import('./mapExport');
  const ctx = { drawImage: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), measureText: (s:string) => ({width:s.length * 6}) };
  const canvas = {width:0, height:0, getContext:()=>ctx};
  vi.stubGlobal('document', {createElement:()=>canvas});
  try {
    const swatches = activeSwatches([{name:'Area', title:'Area', items:[['#eee','Village'],['#ddd','Cru']], toggleKeys:{'#ddd':'cru'}}], ['cru']);
    expect(composePNG({} as HTMLCanvasElement, {x:2,y:3,w:1200,h:800}, 'IGN', {
      title:'Bourgogne', basemap:'Atlas', partnerLabel:'Partner', swatches,
    })).toBe(canvas);
    expect(ctx.drawImage).toHaveBeenCalledWith({}, 2, 3, 1200, 800, 0, 0, 1200, 800);
    expect(ctx.fillText.mock.calls.map(([text])=>text)).toEqual(['winegis.com · Partner · Atlas · IGN', 'Village', 'Bourgogne']);
    expect(ctx.fillRect).toHaveBeenCalledTimes(3);
  } finally { vi.unstubAllGlobals(); }
});

it('restores the display resolution after a tainted high-resolution frame', async () => {
  const { vi } = await import('vitest');
  const { capturePNG } = await import('./mapExport');
  const listeners = new Map<string,()=>void>();
  const setPixelRatio = vi.fn();
  const map = {
    getPixelRatio:()=>1, setPixelRatio, getTerrain:()=>null, getCanvas:()=>({width:2000,height:1200,clientWidth:1000,clientHeight:600,getBoundingClientRect:()=>({})}),
    getContainer:()=>({querySelectorAll:()=>[]}),
    once:(event:string, fn:()=>void)=>listeners.set(event,fn), on:vi.fn(), off:vi.fn(),
    triggerRepaint:vi.fn(), loaded:()=>true, areTilesLoaded:()=>true, isMoving:()=>false,
  } as unknown as import('maplibre-gl').Map;
  const read = vi.fn(()=>{throw new DOMException('Tainted','SecurityError');});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>({drawImage:vi.fn(),getImageData:read})})});
  try {
    const result = capturePNG(map,new AbortController().signal);
    listeners.get('idle')!();
    listeners.get('render')!();
    await expect(result).rejects.toThrow('capture');
    expect(read).toHaveBeenCalledOnce();
    expect(setPixelRatio.mock.calls).toEqual([[2],[1]]);
  } finally { vi.unstubAllGlobals(); }
});

// A map whose style changes all the time, as while the sun plays: it renders every 16 ms and never fires "idle".
async function restlessMap() {
  const { vi } = await import('vitest');
  const handlers = new Map<string, Set<() => void>>();
  const on = (event:string, fn:() => void) => { handlers.set(event, (handlers.get(event) ?? new Set()).add(fn)); };
  const off = (event:string, fn:() => void) => { handlers.get(event)?.delete(fn); };
  const calls: unknown[][] = [];
  const log = (name:string) => (...args:unknown[]) => { calls.push([name, ...args]); };
  const ctx = {
    drawImage:log('drawImage'), scale:log('scale'), fillRect:log('fillRect'), save:vi.fn(), restore:vi.fn(), getImageData:vi.fn(),
    createLinearGradient:() => ({ addColorStop:log('stop') }), createRadialGradient:() => ({ addColorStop:log('stop') }),
  };
  const source = { width:1600, height:1200, clientWidth:800, clientHeight:600, getBoundingClientRect:() => ({ width:800, height:600 }) };
  const wind = { width:1200, height:900 };
  const haze = { firstElementChild:{ getBoundingClientRect:() => ({ left:-300 }) }, getBoundingClientRect:() => ({ left:0 }) };
  const colors: Record<string, string> = { '--cloud':'rgba(1,1,1,0.1)', '--top':'rgba(2,2,2,0.2)', '--bottom':'rgba(2,2,2,0.1)', '--puff':'rgba(2,2,2,0.07)' };
  const state = { tiles:true, moving:false };
  const map = {
    on, off, once:on, triggerRepaint:vi.fn(), loaded:() => true, areTilesLoaded:() => state.tiles, isMoving:() => state.moving,
    getCanvas:() => source,
    getContainer:() => ({ querySelectorAll:() => [], parentElement:{ closest:() => ({ querySelector:(s:string) => s === '.wind-flow' ? wind : haze }) } }),
  } as unknown as import('maplibre-gl').Map;
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement:() => ({ width:0, height:0, getContext:() => ctx }) });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue:(name:string) => colors[name] }));
  const play = async (ms:number) => {
    for (let t = 0; t < ms; t += 16) { await vi.advanceTimersByTimeAsync(16); for (const fn of [...handlers.get('render') ?? []]) fn(); }
  };
  const restore = () => { vi.useRealTimers(); vi.unstubAllGlobals(); };
  return { map, state, play, restore, calls, ctx, wind, source, listeners:() => [...handlers.values()].reduce((n, set) => n + set.size, 0) };
}

it('exports while playback keeps the map from ever becoming idle, with haze and then wind over the map', async () => {
  const { captureMap } = await import('./mapExport');
  const { map, play, restore, calls, wind, source, listeners } = await restlessMap();
  try {
    let copy: HTMLCanvasElement | undefined;
    void captureMap(map, new AbortController().signal, true).then(canvas => { copy = canvas; });
    await play(500);
    expect(copy, 'labels may still be fading in').toBeUndefined();
    await play(800);
    expect(copy).toMatchObject({ width:1600, height:1200 });
    expect(calls[0]).toEqual(['drawImage', source, 0, 0]);
    expect(calls).toContainEqual(['scale', 2, 2]);
    expect(calls.filter(([name]) => name === 'fillRect').map(([, ...box]) => box))
      .toEqual([[0, 0, 800, 600], [0, 0, 800, 600], [-300, 0, 900, 600], [600, 0, 900, 600]]);
    expect(calls).toContainEqual(['stop', 1, 'rgba(2,2,2,0)']);
    expect(calls.at(-1)).toEqual(['drawImage', wind, 0, 0, 800, 600]);
    expect(listeners()).toBe(0);
  } finally { restore(); }
});

it('leaves the weather out of a plain capture, and still waits for tiles and the camera', async () => {
  const { captureMap } = await import('./mapExport');
  const { map, state, play, restore, calls } = await restlessMap();
  try {
    state.tiles = false;
    const captured = captureMap(map, new AbortController().signal);
    await play(3000);
    state.tiles = true; state.moving = true;
    await play(3000);
    expect(calls).toHaveLength(0);
    state.moving = false;
    await play(1200);
    await captured;
    expect(calls).toHaveLength(1);
    state.tiles = false;
    const failed = captureMap(map, new AbortController().signal).catch((error:Error) => error.message);
    await play(21000);
    expect(await failed).toBe('capture');
  } finally { restore(); }
});

it('draws the overlay of a film frame over the map and under the credits', async () => {
  const { drawExport } = await import('./mapExport');
  const { restore, calls, ctx, source } = await restlessMap();
  Object.assign(ctx, { measureText:() => ({ width:1 }), fillText:() => { calls.push(['credits']); } });
  try {
    const crop = { x:0, y:0, w:800, h:450 };
    drawExport(source as unknown as HTMLCanvasElement, crop, 'Source', 'Note', true, undefined, () => { calls.push(['overlay']); });
    expect(calls.map(([name]) => name)).toEqual(['drawImage', 'overlay', 'fillRect', 'credits']);
  } finally { restore(); }
});
