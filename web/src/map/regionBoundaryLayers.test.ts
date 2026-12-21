import { OUTLINE_ZOOM, SOURCE_COLORS, sourceColor } from "./cartography";
import {describe,it,expect} from 'vitest';
import {regionalContext,regionBoundaries,spainBasemap} from './regionBoundaryLayers';
import {REGION_LIST} from '../regions';
import rawRiojaBoundary from '../../public/data/rioja-boundary.geojson?raw';
import rawRiojaMunicipalities from '../../public/data/rioja-municipalities.geojson?raw';
import rawRiberaBoundary from '../../public/data/ribera-boundary.geojson?raw';
import rawPrioratBoundary from '../../public/data/priorat-boundary.geojson?raw';
describe('shared region boundaries',()=>{
 it('keeps all region and geography lines including hover and picks out of overview',()=>{
  expect(OUTLINE_ZOOM).toBe(10);
  for(const {layers} of [regionBoundaries(REGION_LIST,true), geographicalBoundaries(REGION_LIST,true), regionalContext(REGION_LIST,true)]) {
   expect(layers.length).toBeGreaterThan(0);
   for(const layer of layers) {
    if(layer.type==='line') expect(layer.minzoom ?? 0,layer.id).toBeGreaterThanOrEqual(OUTLINE_ZOOM);
    if(layer.type==='fill' && (layer.minzoom ?? 0)<OUTLINE_ZOOM) expect(layer.paint,layer.id).not.toHaveProperty('fill-outline-color');
   }
  }
  const context=regionalContext(REGION_LIST,true).layers;
  expect(context.map(l=>l.type)).toEqual(['fill','symbol']);
  expect(context[0].paint).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],8,0.2,8.5,0]});
 });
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
  expect(spainBasemap('satellite').sources['spain-base']).toMatchObject({bounds:[-9.3,41.3,-1.5,43.4]});
  expect(JSON.stringify(spainBasemap('plan'))).toContain('/ign/maps/es-plan/');
 });
});

import {overviewSatellite,regionalBackgrounds,DETAIL_OPACITY} from './regionBoundaryLayers';
it('overzooms World Imagery at the available detail for each coverage area',()=>{
 const {sources}=regionalBackgrounds(REGION_LIST,'satellite');
 const tiles=['/ign/maps/world/{z}/{x}/{y}'];
 expect(sources['au-imagery']).toMatchObject({tiles,maxzoom:18});
 expect(sources['it-etna-imagery']).toMatchObject({tiles,maxzoom:19});
});
it('keeps continuous global imagery below zoom-gated regional detail',()=>{
 expect(overviewSatellite().sources['world-imagery']).not.toHaveProperty('bounds');
 expect(overviewSatellite().sources['world-imagery']).toMatchObject({type:'raster',maxzoom:11});
 expect(overviewSatellite().layers[0]).not.toHaveProperty('maxzoom');
 expect(spainBasemap('satellite').layers[0]).toMatchObject({minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}});
 expect(spainBasemap('plan').layers[0]).not.toHaveProperty('minzoom');
});
it('includes all 118 official units and separates aging from geography',()=>{
 const r=REGION_LIST.find(r=>r.id==='ribera')!;
 if(!r.originInfo || !('units' in r.originInfo)) throw Error('Missing official units');
 expect(r.originInfo.units).toHaveLength(118);
 expect(r.originInfo.aging.map(a=>a.name)).toEqual(['Crianza','Reserva','Gran Reserva','Roble / Barrica']);
 expect(r.boundary?.color).toBe('#937788');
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
  expect(fill).toMatchObject({minzoom:7,paint:{'fill-color':config.color,'fill-opacity':['interpolate',['linear'],['zoom'],8,0.2,9,0.25]}});
  expect(fill).toHaveProperty('filter',['all',['==',['geometry-type'],'Polygon'],['>=',['zoom'],7],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]]);
  expect(layers.find(l=>l.id==='etna-contrada-geography-outline')).toMatchObject({minzoom:10,paint:{'line-color':config.color,'line-width':2}});
  expect(layers.find(l=>l.id==='etna-contrada-geography-label')).toMatchObject({minzoom:8,paint:{'text-color':config.color}});
  // Piemonte / Chianti retain their approved neutral detailed boundary hierarchy.
  expect(layers.find(l=>l.id==='piemonte-mga-geography-outline')).toMatchObject({minzoom:10,paint:{'line-color':satellite?'#eee3cd':'#6e5b4b'}});
 }
});

it('draws the Languedoc-Roussillon basin as its own gold line, separate from South West France',()=>{
 for(const id of ['languedoc','roussillon'] as const){
  expect(REGIONS[id].geographicalBoundaries).toMatchObject({id:'lr-basin',color:'#e8bf69',fillOpacity:0,minzoom:9,url:'/data/languedoc-roussillon-basin.geojson'});
  expect(REGIONS[id].overviewLabels?.map(label=>label.name)).toEqual([REGIONS[id].name]);
  expect(REGIONS[id].geographicalBoundaries?.labelMinzoom).toBeUndefined();
  expect(REGIONS[id].geographicalBoundaries?.legend.items.map(([,label])=>label)).toEqual(['Languedoc-Roussillon basin (renamed Sud de France)']);
 }
 expect(REGIONS['sud-ouest'].geographicalBoundaries).toBeUndefined();
 const {sources,layers}=geographicalBoundaries(REGION_LIST,true);
 expect(sources['lr-basin']).toMatchObject({type:'geojson',data:'/data/languedoc-roussillon-basin.geojson'});
 expect(layers.filter(l=>l.id.startsWith('lr-basin-'))).toHaveLength(5);
 expect(layers.find(l=>l.id==='lr-basin-geography-outline')).toMatchObject({minzoom:OUTLINE_ZOOM,paint:{'line-color':'#e8bf69','line-width':2}});
 expect(layers.find(l=>l.id==='lr-basin-geography-fill')).toMatchObject({paint:{'fill-color':'#e8bf69','fill-opacity':0}});
 expect(layers.find(l=>l.id==='lr-basin-geography-label')).toMatchObject({filter:['all',['==',['geometry-type'],'Point'],expect.anything(),expect.anything()]});
 const basin = REGIONS.languedoc;
 const early = geographicalBoundaries([{...basin, geographicalBoundaries:{...basin.geographicalBoundaries!,minzoom:6}}],true);
 expect(early.layers.find(l=>l.id==='lr-basin-geography-fill')).toMatchObject({minzoom:6,paint:{'fill-opacity':0}});
});

it("loads geographical vectors by viewport with separate outline tiles",()=>{
 const {sources,layers}=geographicalBoundaries(REGION_LIST,true);
 expect(sources["piemonte-mga"]).toMatchObject({type:"vector",minzoom:7,maxzoom:14});
 expect(layers.find(l=>l.id==="piemonte-mga-geography-outline")).toHaveProperty("source-layer","outlines");
 expect(layers.find(l=>l.id==="etna-contrada-geography-label")).toHaveProperty("source-layer","labels");
});

it('draws Rioja as the MAPA outline plus three zone fills whose colours match the legend',()=>{
 const r=REGION_LIST.find(r=>r.id==='rioja')!;
 const {sources,layers}=regionBoundaries(REGION_LIST,true);
 expect(sources['rioja-boundary']).toMatchObject({type:'geojson',data:'/data/rioja-boundary.geojson'});
 expect(sources['rioja-municipal-boundary']).toMatchObject({type:'geojson',data:'/data/rioja-municipalities.geojson'});
 expect(layers.find(l=>l.id==='rioja-boundary-fill')).toMatchObject({paint:{'fill-color':sourceColor(r.boundary!.color)}});
 const fc=JSON.parse(rawRiojaBoundary) as {features:{properties:{D_DO:string;kind:string;color?:string;fill_opacity?:number}}[]};
 const [doca,...zones]=fc.features.map(f=>f.properties);
 expect(doca).toMatchObject({D_DO:'DOCa Rioja',kind:'doca',fill_opacity:0});
 expect(zones.map(z=>[SOURCE_COLORS[z.color!],z.D_DO])).toEqual(r.areaLegend.items.slice(1));
 if(!r.originInfo || !('units' in r.originInfo)) throw Error('Missing official units');
 expect(r.originInfo.units).toHaveLength(145);
 expect(r.originInfo.aging.map(a=>a.name)).toEqual(['Crianza','Reserva','Gran Reserva']);
 const muni=JSON.parse(rawRiojaMunicipalities) as {features:{properties:{name:string}}[]};
 const names=new Set(muni.features.map(f=>f.properties.name));
 // every drawn municipality opens a panel listing at least one pliego name
 for(const n of names) expect(r.originInfo.units.some(u=>u.municipality===n)).toBe(true);
 expect(names.has('Miranda de Ebro')).toBe(false);
});
it('draws the MAPA Priorat ring like a Spanish boundary and keeps the overview name',()=>{
 const priorat=REGION_LIST.find(r=>r.id==='priorat')!;
 const credit='Boundary: Ministerio de Agricultura, Pesca y Alimentación (MAPA), CC BY 4.0, 2014 revision';
 expect(priorat.boundary).toMatchObject({url:'/data/priorat-boundary.geojson',color:'#c47b62',labelMaxzoom:10});
 expect(priorat.boundary?.maxzoom).toBeUndefined();
 expect(priorat.boundary?.attribution).toContain(credit);
 expect(priorat.boundary?.attribution).toContain('2014 delimitation; the 2026 rules define a smaller area');
 expect(priorat.areaLegend.note).toContain(credit);
 expect(priorat.areaLegend.note).toContain('2026년 규정은 더 좁은 생산구역을 정합니다.');
 const {sources,layers}=regionBoundaries(REGION_LIST,true);
 expect(sources['priorat-boundary']).toMatchObject({type:'geojson',data:'/data/priorat-boundary.geojson',attribution:priorat.boundary?.attribution});
 const fill=layers.find(l=>l.id==='priorat-boundary-fill');
 const outline=layers.find(l=>l.id==='priorat-boundary-outline');
 const label=layers.find(l=>l.id==='priorat-boundary-label');
 expect(fill).toMatchObject({paint:{'fill-color':sourceColor('#c47b62'),'fill-opacity':['interpolate',['linear'],['zoom'],8,['case',['==',['get','fill_opacity'],0],0,0.43],9,['coalesce',['get','fill_opacity'],0.26]]}});
 expect(fill).not.toHaveProperty('maxzoom');
 expect(outline).toMatchObject({paint:{'line-width':['interpolate',['linear'],['zoom'],8,1,9,2,11,2.5,15,3]}});
 expect(outline).not.toHaveProperty('maxzoom');
 expect(label).toMatchObject({maxzoom:10,filter:['!=',['coalesce',['get','label'],['get','D_DO'],''],''],layout:{'text-field':['coalesce',['get','label'],['get','D_DO']]}});
 expect(label?.minzoom).toBe(7);
 const fc=JSON.parse(rawPrioratBoundary) as {features:{geometry:{type:string;coordinates:number[] | number[][][]};properties:{label:string;D_DO:string;kind?:string;cal_ds_codigo?:string;source?:string;note?:string}}[]};
 expect(fc.features.map(f=>f.geometry.type)).toEqual(['Polygon','Point']);
 const ring=fc.features[0];
 expect(ring.properties).toMatchObject({D_DO:'D.O.Priorato',label:'',kind:'do',cal_ds_codigo:'DO70',source:credit,note:'2014 delimitation. The 2026 rules define a smaller area.'});
 expect((ring.geometry.coordinates as number[][][])[0].length).toBeGreaterThan(400);
 const point=fc.features[1];
 expect(point.geometry.coordinates).toEqual([0.815,41.21]);
 expect(point.properties).toMatchObject({label:'Priorat',D_DO:'Priorat'});
 const [lon,lat]=point.geometry.coordinates as number[];
 expect(lon).toBeGreaterThan(priorat.box[0]);expect(lon).toBeLessThan(priorat.box[2]);
 expect(lat).toBeGreaterThan(priorat.box[1]);expect(lat).toBeLessThan(priorat.box[3]);
 const ribera=JSON.parse(rawRiberaBoundary) as {features:{properties:{D_DO:string;label:string}}[]};
 expect(ribera.features[0].properties).toMatchObject({D_DO:'D.O. RIBERA DE DUERO',label:'Ribera del Duero'});
});
it('covers Ribera, Rioja and Galicia with the Spanish IGN background',()=>{
 expect(spainBasemap('plan').sources['galicia-plan'].bounds).toEqual([-9.7,39.4,-5.8,45.3]);
 expect(REGIONS.galicia.elevation?.bounds).toEqual([-9.27,41.56,-6.4,43.18]);
 for (const base of ['plan','satellite'] as const) for(const r of [REGIONS.ribera, REGIONS.rioja, REGIONS.galicia]) {
  const covers = Object.values(spainBasemap(base).sources).some(({bounds:b}) =>
   b && r.box[0]>=b[0] && r.box[2]<=b[2] && r.box[1]>=b[1] && r.box[3]<=b[3]);
  expect(covers, r.id + ' ' + base).toBe(true);
 }
});

it('keeps overview fills and restores feature opacity and parent strokes at detail',()=>{
 const {layers}=regionBoundaries(REGION_LIST,true);
 for(const region of REGION_LIST){
  if(!region.boundary)continue;
  const color=sourceColor(region.boundary.color);
  const id=region.id+'-boundary';
  expect(layers.find(l=>l.id===id+'-fill')?.paint).toMatchObject({
   'fill-color':color,
   'fill-opacity':['interpolate',['linear'],['zoom'],8,['case',['==',['get','fill_opacity'],0],0,0.43],9,['coalesce',['get','fill_opacity'],region.originClassification?0.035:0.26]],
  });
  expect(layers.find(l=>l.id===id+'-outline')?.paint).toMatchObject({
   'line-color':region.boundary.byOrigin?color:['interpolate',['linear'],['zoom'],8,['to-color',color],9,region.boundary.color],
   'line-width':['interpolate',['linear'],['zoom'],8,region.boundary.byOrigin?1.6:1,9,region.originClassification?2.5:2,11,region.originClassification?3.5:2.5,15,3],
  });
 }
});

import { ORIGIN_CATALOG } from '../origins';
import rawGalicia from '../../public/data/galicia-boundary.geojson?raw';
import rawSubzones from '../../public/data/galicia-subzones.geojson?raw';
import type { FeatureCollection } from 'geojson';

it('joins each Galicia polygon and label to its catalog entry and legend colour', () => {
  const config = REGIONS.galicia;
  const origins = ORIGIN_CATALOG.origins.filter(o => o.region_id === config.id);
  const units = ORIGIN_CATALOG.units.filter(u => origins.some(o => o.id === u.origin_id));
  expect(origins).toHaveLength(5);
  expect(units).toHaveLength(10);
  for (const [raw, items] of [[rawGalicia, origins], [rawSubzones, units]] as const) {
    const {features} = JSON.parse(raw) as FeatureCollection;
    expect(features).toHaveLength(items.length * 2);
    for (const item of items) {
      const linked = features.filter(f => f.properties?.id === item.id);
      const unit = 'origin_id' in item;
      const color = unit ? config.geographicalBoundaries!.color : config.areaLegend.items.find(([,name])=>name===item.name)?.[0];
      expect(color).toBeTruthy();
      expect(item.boundary?.url).toBe(unit ? config.geographicalBoundaries!.url : config.boundary!.url);
      expect(linked.filter(f => f.geometry.type === 'Point')).toHaveLength(1);
      expect(linked.filter(f => ['MultiPolygon','Polygon'].includes(f.geometry.type))).toHaveLength(1);
      for (const feature of linked) {
        expect(SOURCE_COLORS[feature.properties!.color]).toBe(color);
        expect(feature.properties).toMatchObject({
          name:item.name, origin_id:unit ? item.origin_id : item.id, approx:unit,
          source_type:item.id === 'rias-baixas' ? 'official' : 'secondary',
          source_url:item.boundary!.source.url,
        });
      }
    }
  }
});
