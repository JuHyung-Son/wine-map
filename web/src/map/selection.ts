import type {Feature, FeatureCollection} from 'geojson';
import type {GeoJSONSource, Map as MLMap} from 'maplibre-gl';
import {REGION_LIST,regionGeographies} from '../regions';
import type {Pick} from './style';

export interface SelectionGeometry {area:FeatureCollection; line:FeatureCollection}
export interface SelectionCache {areas:Map<string,Feature[]>; lines:Map<string,Feature[]>}
export interface SelectionSource {source:string; ids:string[]; areaLayer?:string; lineLayer?:string}
export function selectionSources(selected:string|null, pick:Pick):SelectionSource[] {
 return [
  {source:'climats',ids:[...(selected?[selected]:[]),...pick.climats],areaLayer:'aoc',lineLayer:'outline'},
  {source:'lieuxdits',ids:pick.lieuxdits,areaLayer:'ld',lineLayer:'ld_line'},
  {source:'bordeaux',ids:pick.bordeaux,areaLayer:'bx',lineLayer:'bx_line'},
  {source:'rhone-outlines',ids:pick.rhone},
  {source:'rhone-lieuxdits',ids:pick.rhone,areaLayer:'rh_ld',lineLayer:'rh_ld_line'},
  ...['ava','priorat','priorat-paratges','priorat-classified'].map(source=>({source,ids:source==='ava'?pick.ava:pick.priorat??[]})),
  {source:'cp-parcels',ids:pick.champagne??[]},
  {source:'cp-communes',ids:pick.communes??[]},
  // The layers are used once the source has tiles; a GeoJSON source is read whole.
  ...REGION_LIST.flatMap(regionGeographies).map(g=>({source:g.id,ids:pick.geography??[],areaLayer:'areas',lineLayer:'outlines'})),
 ].filter(s=>s.ids.length);
}

/** Keep selected geometry independent of viewport tile eviction and detail zoom cutoffs. */
export function bindSelection(map:MLMap, selected:string|null, pick:Pick, onError:(failed:boolean)=>void, retain?:(data:SelectionGeometry)=>void, cache:SelectionCache={areas:new Map(),lines:new Map()}) {
 const controller=new AbortController();
 const {areas,lines}=cache;
 const pending=new Set<string>(), completed=new Set<string>();
 const requests=selectionSources(selected,pick);
 // Preserve still-selected offscreen geometry when another selection is added or removed.
 for(const entries of [areas,lines])for(const [key,features] of entries){
  if(key.startsWith('vineyard:')){if(!pick.vineyard?.includes(key.slice(9)))entries.delete(key);continue;}
  const ids=requests.find(request=>request.source===key)?.ids??[];
  const kept=features.filter(f=>ids.includes(String(f.properties?.id)));
  if(kept.length)entries.set(key,kept);else entries.delete(key);
 }
 const merge=(entries:Map<string,Feature[]>,key:string,features:Feature[])=>{
  const ids=new Set(features.map(f=>String(f.properties?.id)));
  entries.set(key,[...(entries.get(key)??[]).filter(f=>!ids.has(String(f.properties?.id))),...features]);
 };
 const written=new Map<string,{source:GeoJSONSource;json:string}>();
 const apply=()=>{
  if(controller.signal.aborted)return;
  const data:SelectionGeometry={
   area:{type:'FeatureCollection',features:[...areas.values()].flat()},
   line:{type:'FeatureCollection',features:[...lines.values()].flat()},
  };
  retain?.(data);
  for(const [id,features] of [['selection-area',data.area],['selection-line',data.line]] as const) {
   const source=map.getSource(id) as GeoJSONSource|undefined;
   const json=JSON.stringify(features), previous=written.get(id);
   if(source && (source!==previous?.source || json!==previous.json)) {
    written.set(id,{source,json});
    void source.setData(features);
   }
  }
 };
 const store=(key:string,features:Feature[])=>{
  merge(areas,key,features.filter(f=>f.geometry.type!=='LineString'&&f.geometry.type!=='MultiLineString'));
  merge(lines,key,features.flatMap(f=>{
   if(f.geometry.type==='Point'||f.geometry.type==='MultiPoint')return [];
   if(f.geometry.type==='Polygon')return [{...f,geometry:{type:'MultiLineString' as const,coordinates:[f.geometry.coordinates[0]]}}];
   if(f.geometry.type==='MultiPolygon')return [{...f,geometry:{type:'MultiLineString' as const,coordinates:f.geometry.coordinates.map(p=>p[0])}}];
   return [f];
  }));
 };
 const update=()=>{
  if(controller.signal.aborted)return;
  for(const request of requests) {
   const {source,ids,areaLayer,lineLayer}=request;
   const input=map.getSource(source);
   if(!input)continue;
   if(input.type==='geojson') {
    if(pending.has(source)||completed.has(source))continue;
    pending.add(source);
    (input as GeoJSONSource).getData().then(data=>{
     if(controller.signal.aborted)return;
     if(data.type!=='FeatureCollection')return;
     const features=data.features.filter(f=>ids.includes(String(f.properties?.id)));
     if(features.length){store(source,features);if(ids.every(id=>features.some(f=>String(f.properties?.id)===id)))completed.add(source);apply();}
    }).catch(()=>{if(!controller.signal.aborted)onError(true);}).finally(()=>pending.delete(source));
   } else if(input.type==='vector' && map.isSourceLoaded(source)) {
    // Cache actual outline pieces, not polygon tile edges. Empty/offscreen tiles never clear a selection.
    const filter:['in',['get','id'],['literal',string[]]]=['in',['get','id'],['literal',ids]];
    const polygons=map.querySourceFeatures(source,{sourceLayer:areaLayer,filter}).map(f=>({type:'Feature' as const,properties:{...f.properties},geometry:f.geometry}));
    const outlines=(lineLayer?map.querySourceFeatures(source,{sourceLayer:lineLayer,filter}):[]).map(f=>({type:'Feature' as const,properties:{...f.properties},geometry:f.geometry}));
    if(polygons.length)merge(areas,source,polygons.filter(f=>f.geometry.type==='Polygon'||f.geometry.type==='MultiPolygon'));
    if(outlines.length)merge(lines,source,outlines);
   }
  }
  apply();
 };
 onError(false);
 for(const id of pick.vineyard??[]) {
  fetch('/api/us-vineyard/'+encodeURIComponent(id)+'/geometry',{signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error(String(response.status));return response.json() as Promise<FeatureCollection>;})
   .then(data=>{if(!controller.signal.aborted){store('vineyard:'+id,data.features);apply();}})
   .catch(()=>{if(!controller.signal.aborted)onError(true);});
 }
 // Source events retry selections opened before their GeoJSON/tiles finish loading.
 const loaded=(event:{sourceId?:string})=>{if(requests.some(r=>r.source===event.sourceId))update();};
 map.on('sourcedata',loaded);
 map.on('moveend',update);
 map.on('style.load',update);
 map.on('styledata',update);
 update();
 return ()=>{controller.abort();map.off('sourcedata',loaded);map.off('moveend',update);map.off('style.load',update);map.off('styledata',update);};
}
