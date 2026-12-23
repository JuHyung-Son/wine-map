import {expect,it} from 'vitest';
import {prioratBasemap,prioratLayers,prioratSources} from './prioratLayers';
import {REGIONS} from '../regions';
import {readShare,shareURL} from '../library';
import {setLocale,translate} from '../locale';
it('keeps regional layers independent from navigation and honours the grade toggle',()=>{
 const layers=prioratLayers(true,[]);
 const fill=layers.find(l=>l.id==='priorat-fill');
 if(fill?.type!=='fill')throw Error('missing fill');
 expect(fill.filter).toBeUndefined();
 expect(fill.minzoom).toBe(10);
 expect(layers.find(l=>l.id==='priorat-outline')?.minzoom).toBe(10);
 expect(layers.find(l=>l.id==='priorat-label')?.minzoom).toBe(10);
 expect(prioratLayers(false,[]).every(l=>l.layout?.visibility==='none')).toBe(true);
 expect(prioratSources().priorat.type).toBe('geojson');
 expect(REGIONS.priorat.terrain.dem).toBe(true);
});
it('provides geographically bounded plan and satellite without changing preference',()=>{
 for(const base of ['plan','satellite'] as const){
  const source=prioratBasemap(base).sources['priorat-base'];
  if(source.type!=='raster')throw Error('not raster');
  expect(source.bounds).toEqual([0.15,40.4,3.4,42.9]);
  expect(source.tiles?.[0]).toContain(base==='plan'?'/ign/maps/cat-plan/':'/ign/maps/cat-imagery/');
 }
});
it('round trips village shares and translates new UI',()=>{
 const item={kind:'priorat' as const,id:'priorat-village-4',name:'Gratallops'};
 expect(readShare(new URL(shareURL('https://winegis.com',item,'en')).search)?.item).toEqual({kind:item.kind,id:item.id});
 setLocale('en');expect(translate('프리오랏')).toBe('Priorat');expect(translate('와인 마을 구역')).toBe('Wine village areas');setLocale('ko');
});

it('preserves local DEM placeholders, encoding, and source attribution',async()=>{
 const {overlaySources,EMPTY_FC,EMPTY_PICK}=await import('./style');
 const {DEFAULT_LAYERS}=await import('./extraLayers');
 const sources=overlaySources({config:REGIONS.priorat,origin:'http://localhost',selected:null,terrain:true,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC});
 expect(sources.terrain).toMatchObject({type:'raster-dem',encoding:'terrarium',maxzoom:16,tileSize:512,bounds:[0.5,40.98,1.13,41.44]});
 if(sources.terrain.type!=='raster-dem')throw Error('DEM');
 expect(sources.terrain.tiles?.[0]).toBe('http://localhost/tiles/priorat-terrain/{z}/{x}/{y}');
 expect(sources.terrain.attribution).toContain('ICGC');
});

it('separates paratge labels and boundaries from wine villages, without navigation filters',()=>{
 const data={entries:[{id:'priorat-paratge-1',name:'Socarrats',kind:'paratge' as const,bbox:[.7,41.1,.8,41.2] as [number,number,number,number],center:[.75,41.15] as [number,number]}],boundaries:{type:'FeatureCollection' as const,features:[]},accessed:'2026-10-21',source_url:'https://gis2.moval.es/doqpriorat/visor/',usage:'user-approved' as const};
 const sources=prioratSources(data);
 expect(sources['priorat-paratges-labels']).toMatchObject({data:{features:[{properties:{id:'priorat-paratge-1',name:'Socarrats'}}]}});
 expect(sources['priorat-labels']).toMatchObject({data:{features:[]}});
 expect(prioratLayers(true,[]).find(x=>x.id==='priorat-paratge-label')?.minzoom).toBe(13.5);
 const item={kind:'priorat' as const,id:'priorat-paratge-1',name:'Socarrats'};
 expect(readShare(new URL(shareURL('https://winegis.com',item,'en')).search)?.item.id).toBe(item.id);
});

it('retains paratge sources and labels when a US navigation region is selected',async()=>{
 const {compose,EMPTY_FC,EMPTY_PICK}=await import('./style');
 const {DEFAULT_LAYERS}=await import('./extraLayers');
 const priorat={entries:[],boundaries:EMPTY_FC,accessed:'2026-10-21',source_url:'https://gis2.moval.es/doqpriorat/visor/',usage:'user-approved' as const};
 const style=compose({version:8,sources:{},layers:[]},'plan',{config:{...REGIONS.napa,priorat},origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC});
 for(const name of ['priorat','priorat-labels','priorat-paratges','priorat-paratges-labels']) expect(style.sources[name]).toBeDefined();
 expect(style.layers.some(l=>l.id==='priorat-paratge-label')).toBe(true);
 expect(style.layers.findIndex(l=>l.id==='domaine-dot')).toBeGreaterThan(style.layers.findIndex(l=>l.id==='priorat-classified-fill'));
 expect(style.layers.findIndex(l=>l.id==='priorat-classified-fill')).toBeGreaterThan(style.layers.findIndex(l=>l.id==='vineyard-fill'));
});

it('keeps parcel density source-driven without changing existing vineyard zooms',async()=>{
 const {vineyardLayers}=await import('./style');
 for(const id of ['vineyard-fill','vineyard-line']){const layer=vineyardLayers(true,[],'satellite').find(l=>l.id===id);if(!layer || !('filter' in layer))throw Error('missing filter');expect(layer.filter).toEqual(['all',['!=',['geometry-type'],'Point'],['>=',['zoom'],['max',['coalesce',['get','min_display_zoom'],12],['match',['get','region'],'barolo',13,'barbaresco',13,'chianti-classico',13,'etna',13,'montalcino',13,'bolgheri',13,'montepulciano',13,'alto-adige',13,'soave',13,'valpolicella',13,'conegliano-valdobbiadene',13,'franciacorta',13,12]]]]);}
});

it('shows solid paratge boundaries without selection on either basemap',()=>{
 for(const base of ['satellite','plan'] as const){
  const layer=prioratLayers(true,[],base).find(l=>l.id==='priorat-paratge-outline');
  if(layer?.type!=='line')throw Error('missing boundary');
  expect(layer.filter).toBeUndefined();
  expect(layer.layout?.visibility).toBe('visible');
  expect(layer.paint?.['line-dasharray']).toBeUndefined();
  expect(layer.paint?.['line-color']).toBe(base==='satellite'?'#eee3cd':'#514638');
  expect(layer.paint?.['line-width']).toBe(1.2);
 }
});

it('tapers village fills toward parcel detail without changing identity colours',()=>{
 for(const base of ['satellite','plan'] as const){
  const layers=prioratLayers(true,[],base);
  const fill=layers.find(l=>l.id==='priorat-fill');
  if(fill?.type!=='fill')throw Error('missing village fill');
  expect(fill.paint?.['fill-opacity']).toEqual(['interpolate',['linear'],['zoom'],10,0.36,15,0.12]);
  expect(fill.paint?.['fill-color']).toEqual(['get','color']);
  expect(layers.find(l=>l.id==='priorat-paratge-label')?.minzoom).toBe(13.5);
  const boundary=layers.find(l=>l.id==='priorat-paratge-outline');
  if(boundary?.type!=='line')throw Error('missing paratge boundary');
  expect(boundary.paint?.['line-dasharray']).toBeUndefined();
 }
});

it('keeps village boundaries stronger than locality boundaries when zooming in',()=>{
 const layers=prioratLayers(true,[]);
 const outline=layers.find(l=>l.id==='priorat-outline');
 const casing=layers.find(l=>l.id==='priorat-outline-casing');
 if(outline?.type!=='line'||casing?.type!=='line')throw Error('missing village outlines');
 expect(outline.paint?.['line-width']).toEqual(['interpolate',['linear'],['zoom'],10,2,14,3]);
 expect(outline.paint?.['line-opacity']).toBe(1);
 expect(casing.paint?.['line-width']).toEqual(['interpolate',['linear'],['zoom'],10,3.5,14,5]);
 expect(layers.indexOf(casing)).toBeGreaterThan(layers.findIndex(l=>l.id==='priorat-paratge-outline'));
 expect(layers.findIndex(l=>l.id==='priorat-pick')).toBeGreaterThan(layers.indexOf(outline));
});

it('shows historical classifications independently and never fills invalid line-only geometries',()=>{
 const layers=prioratLayers(true,[],'satellite',true);
 const fill=layers.find(l=>l.id==='priorat-classified-fill');
 if(fill?.type!=='fill')throw Error('missing classified fill');
 expect(fill.filter).toEqual(['!=',['geometry-type'],'LineString']);
 const warning=layers.find(l=>l.id==='priorat-classified-warning');
 if(warning?.type!=='line')throw Error('missing warning');
 expect(warning.paint?.['line-dasharray']).toEqual([2,2]);
 expect(layers.find(l=>l.id==='priorat-limits')?.maxzoom).toBe(14);
 expect(prioratLayers(false,[],'plan',true).every(l=>l.layout?.visibility==='none')).toBe(true);
});

it('applies the live grade toggle to every classification layer including raster boundaries',async()=>{
 const {applyToggles,DEFAULT_LAYERS}=await import('./extraLayers');
 const changed=new Map<string,string>();
 const ids=prioratLayers(true,[],'plan',true).map(l=>l.id);
 const map={getStyle:()=>({layers:[]}), getLayer:(id:string)=>ids.includes(id),getLayoutProperty:(id:string)=>changed.get(id),setLayoutProperty:(id:string,_key:string,value:string)=>changed.set(id,value)};
 for(const grades of [false,true]){
  applyToggles(map as unknown as Parameters<typeof applyToggles>[0],{...DEFAULT_LAYERS,grades});
  for(const id of ids)expect(changed.get(id)).toBe(grades?'visible':'none');
 }
});
