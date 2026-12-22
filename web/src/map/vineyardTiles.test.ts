import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import type {LayerSpecification,Map as MLMap,SourceSpecification} from 'maplibre-gl';
import {DEFAULT_LAYERS} from './extraLayers';

const TILE_JSON='/tiles/vineyards/tile.json';
const tileJSON={tilejson:'3.0.0',tiles:['/tiles/vineyards/{z}/{x}/{y}.mvt'],minzoom:9,maxzoom:14,bounds:[-123.6,37.7,15.2,45.6],attribution:'server'};
const VINEYARD_LAYERS=['vineyard-fill','vineyard-line','vineyard-dot','vineyard-label'];
let viewport:typeof import('./vineyardViewport'),style:typeof import('./style');
beforeEach(async()=>{vi.resetModules();viewport=await import('./vineyardViewport');style=await import('./style');});
afterEach(()=>vi.unstubAllGlobals());

const composed=()=>{
 const {EMPTY_FC,EMPTY_PICK}=style;
 return style.compose({version:8,sources:{},layers:[]},'satellite',{origin:'https://x.test',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC});
};
/** Style-level fake of the map calls the switch uses; throws where MapLibre would. */
function fixture(zoom=14) {
 const {sources,layers}=composed();
 const events=new Map<string,(event?:unknown)=>void>(),setData=vi.fn();
 const map={
  getZoom:()=>zoom,getBounds:()=>({getWest:()=>-122.5,getSouth:()=>38.4,getEast:()=>-122.3,getNorth:()=>38.5}),
  getSource:(id:string)=>sources[id] && {type:sources[id].type,setData},
  getStyle:()=>({version:8,sources:{...sources},layers:[...layers]}),
  getLayersOrder:()=>layers.map(l=>l.id),
  removeLayer:(id:string)=>{layers.splice(layers.findIndex(l=>l.id===id),1);},
  removeSource:(id:string)=>{if(layers.some(l=>'source' in l && l.source===id))throw new Error('source in use');delete sources[id];},
  addSource:(id:string,source:SourceSpecification)=>{if(sources[id])throw new Error('duplicate source');sources[id]=source;},
  addLayer:(layer:LayerSpecification,before?:string)=>{
   const at=before ? layers.findIndex(l=>l.id===before) : layers.length;
   if(at<0)throw new Error('no layer '+before);
   layers.splice(at,0,layer);
  },
  on:(event:string,listener:()=>void)=>events.set(event,listener),off:(event:string)=>events.delete(event),
 } as unknown as MLMap;
 return {map,events,setData,sources,layers};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve));
const respond=(tile:()=>unknown)=>{
 const fetcher=vi.fn(async(url:string)=>url===TILE_JSON ? tile() : {ok:true,json:async()=>({type:'FeatureCollection',features:[]})});
 vi.stubGlobal('fetch',fetcher);
 return fetcher;
};
const urls=(fetcher:ReturnType<typeof respond>)=>fetcher.mock.calls.map(([url])=>url);

it('draws from vector tiles and never requests the bbox API when tiles exist',async()=>{
 const fetcher=respond(()=>({ok:true,status:200,json:async()=>tileJSON}));
 const {map,events,setData,sources,layers}=fixture();
 const before=structuredClone(layers),attribution=(sources['us-vineyards'] as {attribution:string}).attribution;
 const error=vi.fn(),dispose=viewport.bindVineyardViewport(map,true,error);
 await vi.waitFor(()=>expect(sources['us-vineyards'].type).toBe('vector'));
 expect(sources['us-vineyards']).toMatchObject({minzoom:9,maxzoom:14,bounds:tileJSON.bounds,attribution});
 // Same layers in the same order; only the source layer is new.
 expect(layers).toEqual(before.map(l=>VINEYARD_LAYERS.includes(l.id) ? {...l,'source-layer':'vineyards'} : l));
 for(const event of ['moveend','resize','style.load'])events.get(event)!();
 await settle();
 expect(urls(fetcher)).toEqual([TILE_JSON]);
 expect(setData).not.toHaveBeenCalled();
 expect(error).not.toHaveBeenCalledWith(true);
 dispose();expect(events.size).toBe(0);
});
it('composes later styles with the tiles, through the retrying protocol',async()=>{
 const inert=composed();
 expect(inert.sources['us-vineyards'].type).toBe('geojson');
 expect(inert.layers.filter(l=>VINEYARD_LAYERS.includes(l.id)).some(l=>'source-layer' in l)).toBe(false);
 respond(()=>({ok:true,status:200,json:async()=>tileJSON}));
 const {map,sources}=fixture();const dispose=viewport.bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(sources['us-vineyards'].type).toBe('vector'));
 const next=composed();
 expect(next.sources['us-vineyards']).toMatchObject({type:'vector',tiles:['ignretry://x.test/tiles/vineyards/{z}/{x}/{y}.mvt']});
 expect(next.layers.filter(l=>'source-layer' in l && l['source-layer']==='vineyards').map(l=>l.id).sort()).toEqual([...VINEYARD_LAYERS].sort());
 dispose();
});
it('replaces a GeoJSON style that was composed before the answer and loaded after it',async()=>{
 respond(()=>({ok:true,status:200,json:async()=>tileJSON}));
 const late=fixture(),first=fixture();
 const stop=viewport.bindVineyardViewport(first.map,true,vi.fn());
 await vi.waitFor(()=>expect(first.sources['us-vineyards'].type).toBe('vector'));
 const dispose=viewport.bindVineyardViewport(late.map,true,vi.fn());
 late.events.get('style.load')!();
 expect(late.sources['us-vineyards'].type).toBe('vector');
 stop();dispose();
});
it('is ready before the camera reaches zoom 9, and asks nothing while hidden',async()=>{
 const fetcher=respond(()=>({ok:true,status:200,json:async()=>tileJSON}));
 const hidden=fixture();viewport.bindVineyardViewport(hidden.map,false,vi.fn())();
 await settle();expect(fetcher).not.toHaveBeenCalled();
 const {map,sources}=fixture(5);const dispose=viewport.bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(sources['us-vineyards'].type).toBe('vector'));
 expect(urls(fetcher)).toEqual([TILE_JSON]);dispose();
});
it('reports a failed vineyard tile, not failures of other sources',async()=>{
 respond(()=>({ok:true,status:200,json:async()=>tileJSON}));
 const {map,events,sources}=fixture();const error=vi.fn(),dispose=viewport.bindVineyardViewport(map,true,error);
 await vi.waitFor(()=>expect(sources['us-vineyards'].type).toBe('vector'));
 events.get('error')!({sourceId:'climats'});expect(error).not.toHaveBeenCalledWith(true);
 events.get('error')!({sourceId:'us-vineyards'});expect(error).toHaveBeenLastCalledWith(true);dispose();
});
it('falls back to the bbox API on 404 and remembers it',async()=>{
 const fetcher=respond(()=>({ok:false,status:404}));
 const {map,events,sources,layers,setData}=fixture();const before=structuredClone(layers);
 const dispose=viewport.bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(setData).toHaveBeenCalledTimes(1));
 events.get('moveend')!();await vi.waitFor(()=>expect(setData).toHaveBeenCalledTimes(2));
 const api=viewport.vineyardViewportUrl([-122.5,38.4,-122.3,38.5],14);
 expect(urls(fetcher)).toEqual([TILE_JSON,api,api]);
 expect(sources['us-vineyards'].type).toBe('geojson');expect(layers).toEqual(before);dispose();
});
it.each([
 ['a server error',()=>({ok:false,status:503})],
 ['a network error',()=>{throw new TypeError('offline');}],
 ['a page instead of JSON',()=>({ok:true,status:200,json:async()=>{throw new SyntaxError('<');}})],
])('falls back on %s and asks again on the next move',async(_name,failure)=>{
 let answer:()=>unknown=failure;
 const fetcher=respond(()=>answer());
 const {map,events,sources,setData}=fixture();const dispose=viewport.bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(setData).toHaveBeenCalled());
 expect(sources['us-vineyards'].type).toBe('geojson');
 expect(urls(fetcher)[1]).toMatch(/^\/api\/us-vineyards\?bbox=/);
 answer=()=>({ok:true,status:200,json:async()=>tileJSON});
 events.get('moveend')!();
 await vi.waitFor(()=>expect(sources['us-vineyards'].type).toBe('vector'));
 expect(urls(fetcher)).toHaveLength(3);dispose();
});
