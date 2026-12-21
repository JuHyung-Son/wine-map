import { OUTLINE_ZOOM, PALETTE as P, TYPE, CARTOGRAPHY as C } from "./cartography";
import type {LayerSpecification,SourceSpecification} from 'maplibre-gl';
import type {PrioratIndex} from '../priorat';
import {PRIORAT_COLORS,PRIORAT_VILLAGES} from '../priorat';
export function prioratSources(data?:PrioratIndex):Record<string,SourceSpecification>{
 const sources:Record<string,SourceSpecification>={};
 for(const [kind,key] of [['village','priorat'],['paratge','priorat-paratges']] as const){
  sources[key]={type:'geojson',data:{type:'FeatureCollection',features:(data?.boundaries.features??[]).filter(f=>f.properties?.kind===kind).map(f=>({...f,properties:{...f.properties,color:kind==='village'?PRIORAT_COLORS[PRIORAT_VILLAGES.findIndex(v=>v.id===f.properties?.id)]:P.umber}}))},attribution:'<a href="https://gis2.moval.es/doqpriorat/visor/">DOQ Priorat GIS · Moval</a>'};
  sources[key+'-labels']={type:'geojson',data:{type:'FeatureCollection',features:(data?.entries??[]).filter(e=>e.kind===kind).map(e=>({type:'Feature',properties:{id:e.id,name:e.name},geometry:{type:'Point',coordinates:e.center}}))}};
 }
 sources['priorat-classified']={type:'geojson',data:{type:'FeatureCollection',features:(data?.boundaries.features??[]).filter(f=>f.properties?.kind==='classified')},attribution:'<a href="https://www.doqpriorat.org/els-noms-de-la-terra/">DOQ Priorat · 2022-06-01</a>'};
 sources['priorat-classified-labels']={type:'geojson',data:{type:'FeatureCollection',features:(data?.entries??[]).filter(e=>e.kind==='classified').map(e=>({type:'Feature',properties:{id:e.id,name:e.name,level:e.level},geometry:{type:'Point',coordinates:e.center}}))}};
 for(const r of data?.rasters??[])sources['priorat-'+r.id]={type:'image',url:r.url,coordinates:r.coordinates};
 return sources;
}
export function prioratLayers(shown:boolean,selected:string[],base:import('./style').Basemap='satellite',rasters=false):LayerSpecification[]{
 const ink=base==='satellite'?P.cream:P.umber, halo=base==='satellite'?P.charcoal:P.ivory;
 const layout={visibility:shown?'visible' as const:'none' as const};
 return [
 {id:'priorat-fill',type:'fill',source:'priorat',minzoom:OUTLINE_ZOOM,layout,paint:{'fill-color':['get','color'],'fill-opacity':['interpolate',['linear'],['zoom'],10,0.36,15,0.12]}},

 {id:'priorat-paratge-fill',type:'fill',source:'priorat-paratges',minzoom:13.5,layout,paint:{'fill-color':P.umber,'fill-opacity':0}},
 {id:'priorat-paratge-outline',type:'line',source:'priorat-paratges',minzoom:13.5,layout,paint:{'line-color':base==='satellite'?C.parcel:C.ink,'line-width':1.2,'line-opacity':0.9}},
 // Keep village borders above localities so the geographic hierarchy survives zooming.
 {id:'priorat-outline-casing',type:'line',source:'priorat',minzoom:OUTLINE_ZOOM,layout,paint:{'line-color':halo,'line-width':['interpolate',['linear'],['zoom'],10,3.5,14,5],'line-opacity':0.9}},
 {id:'priorat-outline',type:'line',source:'priorat',minzoom:OUTLINE_ZOOM,layout,paint:{'line-color':['get','color'],'line-width':['interpolate',['linear'],['zoom'],10,2,14,3],'line-opacity':1}},
 ...(rasters?[{id:'priorat-limits',type:'raster',source:'priorat-limits',minzoom:OUTLINE_ZOOM,maxzoom:14,layout,paint:{'raster-opacity':0.8,'raster-fade-duration':0}},{id:'priorat-exclusion',type:'raster',source:'priorat-exclusion_zone',minzoom:OUTLINE_ZOOM,maxzoom:14,layout,paint:{'raster-opacity':0.5,'raster-fade-duration':0}}] as LayerSpecification[]:[]),
 {id:'priorat-classified-fill',type:'fill',source:'priorat-classified',minzoom:11,filter:['!=',['geometry-type'],'LineString'],layout,paint:{'fill-color':['match',['get','level'],5,P.wine,P.terracotta],'fill-opacity':0.65}},
 {id:'priorat-classified-outline',type:'line',source:'priorat-classified',minzoom:11,layout,paint:{'line-color':base==='satellite'?P.cream:P.wine,'line-width':2}},
 {id:'priorat-classified-warning',type:'line',source:'priorat-classified',minzoom:11,filter:['==',['get','geometry_valid'],false],layout,paint:{'line-color':P.gold,'line-width':2.5,'line-dasharray':[2,2]}},
 {id:'priorat-classified-pick',minzoom:OUTLINE_ZOOM,type:'line',source:'priorat-classified',layout,filter:['in',['get','id'],['literal',selected]],paint:{'line-color':C.selected,'line-width':C.selectedWidth}},
 {id:'priorat-classified-label',type:'symbol',source:'priorat-classified-labels',minzoom:11,layout:{...layout,'text-field':['get','name'],'text-font':[TYPE.bold],'text-size':14,'text-padding':12},paint:{'text-color':ink,'text-halo-color':halo,'text-halo-width':1.5}},
 {id:'priorat-pick',minzoom:OUTLINE_ZOOM,type:'line',source:'priorat',layout,filter:['in',['get','id'],['literal',selected]],paint:{'line-color':C.selected,'line-width':C.selectedWidth}},
 {id:'priorat-paratge-pick',minzoom:OUTLINE_ZOOM,type:'line',source:'priorat-paratges',layout,filter:['in',['get','id'],['literal',selected]],paint:{'line-color':C.selected,'line-width':C.selectedWidth}},
 {id:'priorat-paratge-label',type:'symbol',source:'priorat-paratges-labels',minzoom:13.5,layout:{...layout,'text-field':['get','name'],'text-font':[TYPE.italic],'text-size':13,'text-padding':24,'text-max-width':11},paint:{'text-color':ink,'text-halo-color':halo,'text-halo-width':1.2}},
 {id:'priorat-label',type:'symbol',source:'priorat-labels',minzoom:10,layout:{...layout,'text-field':['get','name'],'text-font':[TYPE.semibold],'text-size':16,'text-padding':12,'text-max-width':10},paint:{'text-color':ink,'text-halo-color':halo,'text-halo-width':1.5}},
 ];
}
// Spatial background coverage, independent of the selected region. The user's
// satellite/plan preference remains unchanged when panning across countries.
export function prioratBasemap(base:'satellite'|'plan'):{sources:Record<string,SourceSpecification>;layers:LayerSpecification[]}{
 const provider=base==='satellite'?'cat-imagery':'cat-plan';
 return {sources:{'priorat-base':{type:'raster',tiles:[`/ign/maps/${provider}/{z}/{x}/{y}`],tileSize:256,bounds:[0.15,40.4,3.4,42.9],maxzoom:18,attribution:'<a href="https://www.icgc.cat/ca/Geoinformacio-i-mapes/Servei-de-Mapa-Base">ICGC · CC BY 4.0</a>'}},layers:[{id:'priorat-base',type:'raster',source:'priorat-base'}]};
}
