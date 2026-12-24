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
