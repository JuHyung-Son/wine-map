import {describe,it,expect} from 'vitest';
import {regionBoundaries,spainBasemap} from './regionBoundaryLayers';
import {REGION_LIST} from '../regions';
describe('shared region boundaries',()=>{
 it('keeps Ribera present independently of active region and respects grades toggle',()=>{
  const on=regionBoundaries(REGION_LIST,true),off=regionBoundaries(REGION_LIST,false);
  expect(on.sources['ribera-boundary']).toMatchObject({type:'geojson',data:'/data/ribera-boundary.geojson'});
  expect(on.layers.filter(l=>l.id.startsWith("ribera-"))).toHaveLength(6);
  expect(on.sources["chianti-classico-boundary"]).toBeDefined();
  expect(on.sources["barbaresco-municipal-boundary"]).toBeDefined();
  expect(on.layers.find(l=>l.id==='ribera-municipal-boundary-hit')).toMatchObject({type:'fill',paint:{'fill-opacity':0}});
  expect(off.layers.every(l=>l.layout?.visibility==='none')).toBe(true);
 });
 it('uses Spanish coverage for both background choices',()=>{
  expect(spainBasemap('satellite').sources['spain-base']).toMatchObject({bounds:[-4.6,41.3,-2.9,42]});
  expect(JSON.stringify(spainBasemap('plan'))).toContain('/ign/maps/es-plan/');
 });
});

import {overviewSatellite,DETAIL_OPACITY} from './regionBoundaryLayers';
it('keeps continuous global imagery below zoom-gated regional detail',()=>{
 expect(overviewSatellite().sources['world-imagery']).not.toHaveProperty('bounds');
 expect(overviewSatellite().sources['world-imagery']).toMatchObject({type:'raster',maxzoom:11});
 expect(overviewSatellite().layers[0]).not.toHaveProperty('maxzoom');
 expect(spainBasemap('satellite').layers[0]).toMatchObject({minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}});
 expect(spainBasemap('plan').layers[0]).not.toHaveProperty('minzoom');
});
it('includes all 118 official units and separates aging from geography',()=>{
 const r=REGION_LIST.find(r=>r.id==='ribera')!;
 expect(r.originInfo?.units).toHaveLength(118);
 expect(r.originInfo?.aging.map(a=>a.name)).toEqual(['Crianza','Reserva','Gran Reserva','Roble / Barrica']);
 expect(r.boundary?.color).toBe('#b48aee');
});

import {geographicalBoundaries} from './regionBoundaryLayers';
import {compose, satelliteStyle, EMPTY_PICK, EMPTY_FC, type Overlays} from './style';
import {DEFAULT_LAYERS} from './extraLayers';
import {REGIONS} from '../regions';
it('keeps French background requests outside Piemonte regardless of selected region',()=>{
 for(const config of [REGIONS.burgundy,REGIONS.barolo,REGIONS.barbaresco]) {
  const o:Overlays={config,origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
  for(const base of ['satellite','plan'] as const) {
   const input=base==='satellite'?satelliteStyle():{version:8 as const,sources:{ortho:{type:'vector' as const,tiles:['/ign/tms/PLAN.IGN/{z}/{x}/{y}.pbf']}},layers:[]};
   const style=compose(input,base,o);
   expect(style.sources.ortho).toMatchObject({bounds:[-4.5,42.3,6.3,50]});
   expect(style.sources[base==='satellite'?'it-piemonte-imagery':'italy-plan']).toBeDefined();
  }
 }
});
it('keeps selected geography through style rebuild and parent outline above geography',()=>{
 const selected='chianti-uga-montefioralle';
 const o:Overlays={config:REGIONS.burgundy,origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:{...EMPTY_PICK,geography:[selected]},layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
 for(const base of ['satellite','plan'] as const){
  const style=compose({version:8,sources:{},layers:[]},base,o),ids=style.layers.map(l=>l.id);
  expect(style.sources['italy-units']).toBeDefined();
  expect(ids.indexOf('chianti-classico-boundary-outline')).toBeGreaterThan(ids.indexOf('italy-units-geography-fill'));
  expect(style.layers.find(l=>l.id==='italy-units-geography-pick')).toMatchObject({filter:['all',['==',['geometry-type'],'LineString'],['in',['get','id'],['literal',[selected]]]]});
 }
 expect(geographicalBoundaries(REGION_LIST,false).layers.every(l=>l.layout?.visibility==='none')).toBe(true);
});
it('removes repeated technical suffixes while retaining approximate boundary distinction',()=>{
 const layers=geographicalBoundaries(REGION_LIST,true).layers;
 const label=layers.find(l=>l.id==='italy-units-geography-label');
 expect(label?.layout).toMatchObject({'text-field':['get','name'],'text-padding':14});
 expect(JSON.stringify(layers.find(l=>l.id==='italy-units-geography-outline')?.paint)).toContain('approx');
 expect(REGIONS['chianti-classico'].detailZoom).toBe(12);
 expect(REGIONS.burgundy.detailZoom).toBeUndefined();
});

it('shows collected Etna references from overview with consistent colour, with a separately identified approximate DOC overview',()=>{
 const config=REGIONS.etna.geographicalBoundaries!;
 expect(REGIONS.etna.boundary).toMatchObject({approx:true,maxzoom:11});
 expect(config.minzoom).toBe(7);
 expect(config.labelMinzoom).toBe(8);
 for(const satellite of [true,false]){
  const {layers}=geographicalBoundaries(REGION_LIST,true,[],satellite);
  const fill=layers.find(l=>l.id==='etna-contrada-geography-fill');
  expect(fill).toMatchObject({minzoom:7,paint:{'fill-color':config.color,'fill-opacity':0.25}});
  expect(fill).toHaveProperty('filter',['all',['==',['geometry-type'],'Polygon'],['>=',['zoom'],7],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]]);
  expect(layers.find(l=>l.id==='etna-contrada-geography-outline')).toMatchObject({minzoom:7,paint:{'line-color':config.color}});
  expect(layers.find(l=>l.id==='etna-contrada-geography-label')).toMatchObject({minzoom:8,paint:{'text-color':config.color}});
  // Piemonte / Chianti retain their approved neutral detailed boundary hierarchy.
  expect(layers.find(l=>l.id==='piemonte-mga-geography-outline')).toMatchObject({minzoom:9,paint:{'line-color':satellite?'#e9ddc8':'#6e5b4b'}});
 }
});

it("loads geographical vectors by viewport with separate outline tiles",()=>{
 const {sources,layers}=geographicalBoundaries(REGION_LIST,true);
 expect(sources["piemonte-mga"]).toMatchObject({type:"vector",minzoom:7,maxzoom:14});
 expect(layers.find(l=>l.id==="piemonte-mga-geography-outline")).toHaveProperty("source-layer","outlines");
 expect(layers.find(l=>l.id==="etna-contrada-geography-label")).toHaveProperty("source-layer","labels");
});
