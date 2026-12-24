import { SOURCE_COLORS } from "./cartography";
import {expect,it,afterEach,beforeEach,describe,vi} from 'vitest';
import {EMPTY_LEGEND,visibleLegendRows} from './legend';
import {setLocale,translate} from '../locale';
afterEach(()=>setLocale('ko'));
it('does not use the navigation region or show empty legends',()=>{
 expect(visibleLegendRows(EMPTY_LEGEND,'satellite',{})).toEqual([]);
 const rows=visibleLegendRows({layers:['ava-outline'],avaRegions:['napa','sonoma']},"atlas",{});
 expect(rows.map(r=>r.name)).toEqual(['AVA']);
 expect(rows[0].items).toEqual([['#b46149','나파 밸리'],['#c99850','소노마']]);
});
it('shows visible French overlays together but no unrelated or hidden legend',()=>{
 const rows=visibleLegendRows({layers:['cp-commune-outline','aoc-outline'],avaRegions:[]},'satellite',{});
 expect(rows.map(r=>r.name)).toEqual(['등급','경계 종류']);
 expect(rows.some(r=>r.name==='샤토 등급')).toBe(false);
});
it('shows only the visible point/soil/vineyard legends with localized wording',()=>{
 const rows=visibleLegendRows({layers:['chateau-dot','geol-fill','vineyard-line'],avaRegions:[]},'satellite',{});
 expect(rows.map(r=>r.name)).toEqual(['샤토 등급','포도밭','토양']);
 setLocale('en');
 for(const row of rows){for(const t of [row.name,row.title,...row.items.map(x=>x[1]),...(row.note?[row.note]:[])])expect(translate(t)).not.toMatch(/[가-힣]/);}
});
it('only shows active raster analysis and suppresses its grade legend',()=>{
 const rows=visibleLegendRows({layers:['aoc-fill','analysis-slope'],avaRegions:[]},'satellite',{slope:[['red','2–5°']]});
 expect(rows.map(r=>r.name)).toEqual(['경사']);
});

it('only includes regions present in visible AVA features',()=>{
 expect(visibleLegendRows({layers:['ava-fill'],avaRegions:['willamette']},'satellite',{})[0].items).toEqual([['#a35e71','오리건 · 윌래밋 밸리']]);
 setLocale('en');
 const rows=visibleLegendRows({layers:['ava-fill'],avaRegions:['napa','sonoma','willamette']},'satellite',{});
 for(const row of rows)for(const message of [...row.items.map(i=>i[1]),row.note!])expect(translate(message)).not.toMatch(/[가-힣]/);
});

import { bindLegend, readVisibleLegend } from './legend';
import type { Map as MLMap } from 'maplibre-gl';
it('reads region colours from visible features rather than broad/local AVA status',()=>{
 const map={
  getZoom:()=>11,
  getLayer:(id:string)=>id==='ava-fill'?{isHidden:()=>false}:undefined,
  queryRenderedFeatures:()=>['sonoma','napa','sonoma'].map(region=>({layer:{id:'ava-fill'},properties:{region,broad:false}})),
 } as unknown as MLMap;
 expect(readVisibleLegend(map)).toEqual({overview:false,layers:['ava-fill'],avaRegions:['napa','sonoma']});
});

it('shows a shared municipal legend once when both Piemonte regions are visible',()=>{
 const layers=['barolo-municipal-boundary-outline','barbaresco-municipal-boundary-outline'];
 for(const visible of [layers,[layers[0]],[layers[1]]]){
  const rows=visibleLegendRows({layers:[...visible,'vineyard-line'],avaRegions:[]},'satellite',{});
  expect(rows.map(r=>r.title)).toEqual(['코뮌 행정 경계','포도밭']);
  expect(rows[0].note).toContain('일부만 포함되는 코뮌은 생략');
  expect(rows[0].note).not.toContain('3개');
  setLocale('en');expect(translate(rows[0].note!)).not.toMatch(/[가-힣]/);setLocale('ko');
 }
});

it('combines visible DOCG colours without merging them into administrative boundaries',()=>{
 const rows=visibleLegendRows({layers:['barolo-boundary-fill','barbaresco-boundary-fill','barolo-municipal-boundary-outline','barbaresco-municipal-boundary-outline'],avaRegions:[]},'satellite',{});
 expect(rows).toHaveLength(2);
 expect(rows.find(r=>r.title==='DOCG 생산구역')?.items).toEqual([['#c47b62','Barolo DOCG'],['#537b70','Barbaresco DOCG']]);
 expect(rows.find(r=>r.title==='코뮌 행정 경계')?.items).toEqual([['#9bb2ba','Comune']]);
 const single=visibleLegendRows({layers:['barolo-boundary-fill'],avaRegions:[]},'satellite',{});
 expect(single[0].items).toEqual([['#c47b62','Barolo DOCG']]);
});
it('uses the same Etna reference colour in map and legend, not a DOC classification colour',()=>{
 for(const base of ['satellite',"atlas"] as const){
  const rows=visibleLegendRows({layers:['etna-contrada-geography-fill'],avaRegions:[]},base,{});
  expect(rows).toHaveLength(1);
  expect(rows[0].items).toEqual([['#c99850','≈ 재구성 참고 구역']]);
  expect(rows[0].note).toContain('일부');
 }
});

it('queries only active layers and counts only groups rendered inside the viewport',()=>{
 const map={
  getZoom:()=>7,
  getLayer:(id:string)=>{
   if(id==='aoc-fill')return {isHidden:()=>true};
   if(id==='rioja-municipal-boundary-outline')return {isHidden:(zoom:number)=>zoom<11};
   if(['ribera-boundary-fill','rioja-boundary-outline'].includes(id))return {isHidden:()=>false};
  },
  queryRenderedFeatures:({layers}:{layers:string[]})=>{
   expect(layers.sort()).toEqual(['ribera-boundary-fill','rioja-boundary-outline']);
   return layers.filter(id=>!id.startsWith('ribera')).map(id=>({layer:{id}}));
  },
 } as unknown as MLMap;
 const rows=visibleLegendRows(readVisibleLegend(map),"atlas",{});
 expect(rows.map(r=>r.name).sort()).toEqual(['DOCa·지역 경계']);
 expect(rows.every(r=>r.overview)).toBe(true);
});

import greatSouthern from '../../public/data/great-southern-subregions.geojson?raw';
import {ORIGIN_CATALOG, euOriginScheme} from '../origins';

it('matches the five Great Southern fills, labels and story links to the GI catalog',()=>{
 const features = JSON.parse(greatSouthern).features as {
   geometry:{type:string}; properties:{id:string;name:string;color:string;story_url:string};
 }[];
 const areas = features.filter(f=>f.geometry.type==='Polygon').map(f=>f.properties);
 const labels = features.filter(f=>f.geometry.type==='Point').map(f=>f.properties.id);
 expect(areas).toHaveLength(5);
 expect(labels.sort()).toEqual(areas.map(a=>a.id).sort());
 expect(euOriginScheme({country:'AU',designation:'GI'})).toBeNull();
 for(const area of areas) {
  const unit = ORIGIN_CATALOG.units.find(u=>u.id===area.id);
  expect(unit).toMatchObject({origin_id:'great-southern',name:area.name,boundary:{approx:false,license:'CC-BY-4.0'}});
  expect(unit?.sources).toContainEqual(expect.objectContaining({url:area.story_url,type:'secondary'}));
 }
 for(const base of ["atlas",'satellite'] as const) {
  const rows=visibleLegendRows({layers:['great-southern-subregions-geography-fill'],avaRegions:[]},base,{});
  expect(rows[0].items).toEqual(areas.map(a=>[SOURCE_COLORS[a.color],a.name]));
 }
});

it('names only the denominations whose subzones the map shows, and close up only those in the middle',async()=>{
 // No region lists several denominations in one file today, so give one the setting.
 vi.resetModules();
 const {REGIONS}=await import('../regions');
 REGIONS['chianti-classico'].geographicalBoundaries!.legendOrigins={chianti:'Chianti','val-d-arno-di-sopra':'Valdarno di Sopra','barbera-d-asti':"Barbera d'Asti"};
 const {readVisibleLegend,visibleLegendRows}=await import('./legend');
 const layers=['italy-units-geography-fill'];
 const labels=(visible:ReturnType<typeof readVisibleLegend>)=>visibleLegendRows(visible,'satellite',{}).flatMap(r=>r.items.map(([,label])=>label));
 const read=(zoom:number,screen:string[],middle:string[])=>readVisibleLegend({
  getZoom:()=>zoom, getLayer:(id:string)=>layers.includes(id)?{isHidden:()=>false}:undefined,
  getContainer:()=>({clientWidth:900,clientHeight:600}),
  queryRenderedFeatures:(box:unknown)=>(Array.isArray(box)?middle:screen).map(origin_id=>({layer:{id:layers[0]},properties:{origin_id}})),
 } as unknown as MLMap);
 expect(labels(read(10,['chianti','val-d-arno-di-sopra','chianti'],[]))).toEqual(['Chianti · Valdarno di Sopra']);
 expect(labels(read(13,['chianti'],['chianti']))).toEqual(['Chianti']);
 expect(labels(read(13.8,['barbera-d-asti'],[]))).toEqual([]); // Barbaresco with Tinella on the horizon
});

describe('bindLegend',()=>{
 beforeEach(()=>{vi.useFakeTimers();});
 afterEach(()=>{vi.useRealTimers();});
 function bound() {
  const events=new Map<string,Set<(event:object)=>void>>(), camera={moving:false}, layers=new Set(['aoc-fill']), report=vi.fn();
  const map={
   on:(type:string,run:()=>void)=>{events.set(type,(events.get(type)??new Set()).add(run));},
   off:(type:string,run:()=>void)=>{events.get(type)?.delete(run);},
   isMoving:()=>camera.moving, getZoom:()=>11, getLayer:(id:string)=>layers.has(id)?{isHidden:()=>true}:undefined,
  } as unknown as MLMap;
  const detach=bindLegend(map,report);
  report.mockClear(); // the first read
  return {camera,layers,report,detach,held:()=>[...events.values()].reduce((sum,set)=>sum+set.size,0),
   fire:(type:string,event={})=>{for(const run of [...events.get(type)??[]])run(event);}};
 }
 const tile=(type:string)=>({tile:{},source:{type}});

 it('waits for the camera, then reads once',()=>{
  const {camera,report,fire}=bound();
  camera.moving=true;
  for(let i=0;i<20;i++){fire('move');fire('sourcedata',tile('vector'));vi.advanceTimersByTime(100);}
  expect(report).not.toHaveBeenCalled();
  camera.moving=false;fire('moveend');vi.advanceTimersByTime(1000);
  expect(report).toHaveBeenCalledTimes(1);
 });
 it('reads after a gesture that ends without "moveend"',()=>{
  const {camera,report,fire}=bound();
  camera.moving=true;fire('sourcedata',tile('vector'));vi.advanceTimersByTime(500);
  camera.moving=false;vi.advanceTimersByTime(100);
  expect(report).toHaveBeenCalledTimes(1);
 });
 it('waits for the last of the jumps of a compass drag',()=>{
  const {report,fire}=bound();
  for(let i=0;i<60;i++){fire('move');fire('moveend');vi.advanceTimersByTime(16);}
  expect(report).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  expect(report).toHaveBeenCalledTimes(1);
 });
 it('reads at once on idle, instead of a pending read',()=>{
  const {report,fire}=bound();
  fire('move');fire('moveend');fire('idle');
  expect(report).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1000);
  expect(report).toHaveBeenCalledTimes(1);
 });
 it('follows tiles and switched layers while a hanging tile keeps the map from idling, but not imagery',()=>{
  const {report,fire}=bound();
  for(const type of ['raster','raster-dem'])fire('sourcedata',tile(type));
  vi.advanceTimersByTime(1000);
  expect(report).not.toHaveBeenCalled();
  for(const event of [tile('vector'),tile('geojson'),{source:{type:'raster'},sourceDataType:'visibility'}]){
   report.mockClear();fire('sourcedata',event);vi.advanceTimersByTime(100);
   expect(report).toHaveBeenCalledTimes(1);
  }
 });
 it('keeps the last legend while there is no style, and stops for good',()=>{
  const {camera,layers,report,detach,fire,held}=bound();
  layers.clear();camera.moving=true;
  fire('moveend');fire('idle');vi.advanceTimersByTime(1000);
  expect([report.mock.calls.length,vi.getTimerCount()]).toEqual([0,0]);
  layers.add('aoc-fill');fire('moveend');detach();vi.advanceTimersByTime(1000);
  expect([report.mock.calls.length,vi.getTimerCount(),held()]).toEqual([0,0,0]);
 });
});

it('shows the slope legend where the raster lies, from z10',()=>{
 const read=(west:number,zoom:number,visibility='visible')=>readVisibleLegend({
  getZoom:()=>zoom, getLayer:(id:string)=>id==='analysis-slope'?{isHidden:()=>false}:undefined, getLayoutProperty:()=>visibility,
  getBounds:()=>({getWest:()=>west,getEast:()=>west+.2,getSouth:()=>47,getNorth:()=>47.2}),
 } as unknown as MLMap).layers;
 expect(read(4.8,10)).toEqual(['analysis-slope']);
 expect([read(4.8,9.9),read(4.8,12,'none'),read(12,12)]).toEqual([[],[],[]]);
});
