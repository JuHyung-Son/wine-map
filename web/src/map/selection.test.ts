import {afterEach,expect,it,vi} from 'vitest';
import type {Map as MLMap} from 'maplibre-gl';
import {bindSelection,selectionSources} from './selection';
import {EMPTY_PICK} from './style';
const polygon={type:'Feature' as const,properties:{id:'field'},geometry:{type:'Polygon' as const,coordinates:[[[0,0],[1,0],[1,1],[0,0]]]}};
const fc={type:'FeatureCollection' as const,features:[polygon]};
const exterior={type:'FeatureCollection' as const,features:[{...polygon,geometry:{type:'MultiLineString' as const,coordinates:[polygon.geometry.coordinates[0]]}}]};
afterEach(()=>vi.unstubAllGlobals());
function fixture(input:Record<string,unknown>){
 const area={setData:vi.fn()},line={setData:vi.fn()};
 const events=new Map<string,(e?:unknown)=>void>();
 const map={getSource:(id:string)=>id==='selection-area'?area:id==='selection-line'?line:input[id],
  on:(event:string,fn:()=>void)=>events.set(event,fn),off:(event:string)=>events.delete(event),
  isSourceLoaded:()=>true,querySourceFeatures:vi.fn(()=>[]),
 } as unknown as MLMap;
 return {map,area,line,events};
}
it('retains full selected GeoJSON across source eviction and style reload, and removes listeners on close',async()=>{
 const source={type:'geojson',getData:vi.fn().mockResolvedValue(fc)};
 const {map,area,line,events}=fixture({ava:source});
 const dispose=bindSelection(map,null,{...EMPTY_PICK,ava:['field']},vi.fn());
 await vi.waitFor(()=>expect(line.setData).toHaveBeenLastCalledWith(exterior));
 source.getData.mockResolvedValue({type:'FeatureCollection',features:[]});
 events.get('moveend')!();events.get('style.load')!();
 expect(area.setData).toHaveBeenLastCalledWith(fc);expect(line.setData).toHaveBeenLastCalledWith(exterior);
 dispose();expect(events.size).toBe(0);
});
it('fetches only the selected vineyard, bypassing viewport zoom cutoffs',async()=>{
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>fc});vi.stubGlobal('fetch',fetcher);
 const {map,line,events}=fixture({});
 const dispose=bindSelection(map,null,{...EMPTY_PICK,vineyard:['field']},vi.fn());
 await vi.waitFor(()=>expect(line.setData).toHaveBeenLastCalledWith(exterior));
 expect(fetcher.mock.calls[0][0]).toBe('/api/us-vineyard/field/geometry');
 events.get('moveend')!();expect(line.setData).toHaveBeenLastCalledWith(exterior);
 dispose();expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
});
it('retains vector outlines after zooming out of their source and rejects stale responses',async()=>{
 const {map,line,events}=fixture({climats:{type:'vector'}});
 const outline={...polygon,geometry:{type:'LineString' as const,coordinates:[[0,0],[1,0],[1,1]]}};
 vi.mocked(map.querySourceFeatures).mockReturnValue([outline] as never);
 const dispose=bindSelection(map,'field',EMPTY_PICK,vi.fn());
 expect(line.setData).toHaveBeenLastCalledWith({type:'FeatureCollection',features:[outline]});
 vi.mocked(map.querySourceFeatures).mockReturnValue([]);
 events.get('moveend')!();expect(line.setData).toHaveBeenLastCalledWith({type:'FeatureCollection',features:[outline]});
 dispose();
 let resolve!:(value:unknown)=>void;
 vi.stubGlobal('fetch',vi.fn(()=>new Promise(r=>{resolve=r;})));
 const close=bindSelection(map,null,{...EMPTY_PICK,vineyard:['field']},vi.fn());close();
 const calls=line.setData.mock.calls.length;
 resolve({ok:true,json:async()=>fc});await new Promise(r=>setTimeout(r,0));
 expect(line.setData).toHaveBeenCalledTimes(calls);
});
it('covers French, American, Italian and Spanish selection sources',()=>{
 const picks={...EMPTY_PICK,climats:['c'],lieuxdits:['l'],bordeaux:['b'],rhone:['r'],ava:['a'],priorat:['p'],champagne:['cp'],communes:['cc'],geography:['g']};
 const sources=selectionSources(null,picks).map(r=>r.source);
 for(const source of ['climats','lieuxdits','bordeaux','rhone-outlines','rhone-lieuxdits','ava','priorat','priorat-paratges','priorat-classified','cp-parcels','cp-communes','piemonte-mga'])expect(sources).toContain(source);
});

it('copies null-prototype vector properties before sending retained geometry to the map worker',()=>{
 const {map,line}=fixture({climats:{type:'vector'}});
 const properties=Object.assign(Object.create(null),{id:'field'});
 const vector={...polygon,properties,geometry:{type:'LineString' as const,coordinates:[[0,0],[1,1]]}};
 vi.mocked(map.querySourceFeatures).mockReturnValue([vector] as never);
 const retained=vi.fn(),dispose=bindSelection(map,'field',EMPTY_PICK,vi.fn(),retained);
 const data=line.setData.mock.lastCall![0];
 expect(Object.getPrototypeOf(data.features[0].properties)).toBe(Object.prototype);
 expect(retained.mock.lastCall![0].line.features).toHaveLength(1);
 dispose();
});

it('retains real fill holes but highlights only the exterior ring',async()=>{
 const hole={...polygon,geometry:{...polygon.geometry,coordinates:[...polygon.geometry.coordinates,[[.2,.2],[.2,.3],[.3,.3],[.2,.2]]]}};
 const {map,area,line}=fixture({ava:{type:'geojson',getData:async()=>({type:'FeatureCollection',features:[hole]})}});
 const dispose=bindSelection(map,null,{...EMPTY_PICK,ava:['field']},vi.fn());
 await vi.waitFor(()=>expect(line.setData).toHaveBeenLastCalledWith(exterior));
 expect(area.setData.mock.lastCall![0].features[0].geometry.coordinates).toHaveLength(2);
 dispose();
});
it('keeps offscreen vector selections across additions and removes only unselected geometry',()=>{
 const cache={areas:new Map(),lines:new Map()};
 const {map,line}=fixture({climats:{type:'vector'}});
 vi.mocked(map.querySourceFeatures).mockReturnValue([polygon] as never);
 const first=bindSelection(map,'field',EMPTY_PICK,vi.fn(),undefined,cache);first();
 const second={...polygon,properties:{id:'second'}};
 vi.mocked(map.querySourceFeatures).mockReturnValue([second] as never);
 const next=bindSelection(map,'second',{...EMPTY_PICK,climats:['field']},vi.fn(),undefined,cache);
 expect(line.setData.mock.lastCall![0].features.map((f:any)=>f.properties.id)).toEqual(['field','second']);next();
 vi.mocked(map.querySourceFeatures).mockReturnValue([]);
 const last=bindSelection(map,null,{...EMPTY_PICK,climats:['field']},vi.fn(),undefined,cache);
 expect(line.setData.mock.lastCall![0].features.map((f:any)=>f.properties.id)).toEqual(['field']);last();
 bindSelection(map,null,EMPTY_PICK,vi.fn(),undefined,cache)();
 expect(line.setData.mock.lastCall![0].features).toHaveLength(0);
});
