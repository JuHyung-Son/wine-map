import type { FeatureCollection } from "geojson";
import type { ExpressionSpecification, LayerSpecification, SourceSpecification } from "maplibre-gl";
export interface ChampagneMapData { parcels: FeatureCollection; vegetation: FeatureCollection; communes: FeatureCollection; lieux: FeatureCollection; districts: FeatureCollection }
const empty: FeatureCollection = {type:"FeatureCollection",features:[]};
export function champagneSources(data?: ChampagneMapData): Record<string,SourceSpecification> {
 const source=(features:FeatureCollection,attribution:string):SourceSpecification=>({type:"geojson",data:features,attribution});
 return {
  "cp-lieux":source(data?.lieux ?? empty,""),
  "cp-districts":source(data?.districts ?? empty,""),
  "cp-parcels":source(data?.parcels ?? empty,'<a href="https://cadastre.data.gouv.fr/datasets/cadastre-etalab">DGFiP / Etalab Cadastre</a> · Licence Ouverte'),
  "cp-vines":source(data?.vegetation ?? empty,'<a href="https://www.data.gouv.fr/datasets/bd-topo-r">IGN BD TOPO®</a> · Licence Ouverte 2.0'),
  "cp-communes":source(data?.communes ?? empty,'<a href="https://cadastre.data.gouv.fr/datasets/cadastre-etalab">DGFiP / Etalab Cadastre</a> · Licence Ouverte'),
 };
}
export function champagneLayers(on:boolean, selected: string[] = [], sat = true): LayerSpecification[] {
 const boundaryColor: ExpressionSpecification = sat ? ["interpolate", ["linear"], 0.55, 0, ["to-color", ["get", "color"]], 1, "#ffffff"] : ["get", "color"];
 const layout={visibility:on?"visible" as const:"none" as const};
 return [
  {id:"cp-vines",type:"fill",source:"cp-vines",layout,paint:{"fill-color":"#8eb779","fill-opacity":.22}},
  {id:"cp-parcel-hit",type:"fill",source:"cp-parcels",minzoom:12,layout,paint:{"fill-opacity":0}},
  {id:"cp-parcel-line",type:"line",source:"cp-parcels",minzoom:12,layout,paint:{"line-color":boundaryColor,"line-width":["interpolate",["linear"],["zoom"],12,.5,17,1.6]}},
  {id:"cp-pick",type:"line",source:"cp-parcels",layout,filter:["in",["get","id"],["literal",selected]],paint:{"line-color":"#fff","line-width":3}},
  {id:"cp-commune",type:"fill",source:"cp-communes",layout,paint:{"fill-color":["get","color"],"fill-opacity":["interpolate",["linear"],["zoom"],8,.32,12,.18,15,.08]}},
  {id:"cp-commune-outline-casing",type:"line",source:"cp-communes",layout,paint:{"line-color":sat?"#17232b":"#fff","line-width":["interpolate",["linear"],["zoom"],8,2.9,12,4],"line-opacity":.7}},
  {id:"cp-commune-outline",type:"line",source:"cp-communes",layout,paint:{"line-color":boundaryColor,"line-width":["interpolate",["linear"],["zoom"],8,.9,12,2],"line-opacity":1}},
  {id:"cp-commune-label",type:"symbol",source:"cp-communes",minzoom:10.5,layout:{...layout,"text-field":["get","label"],"text-font":["Source Sans Pro Semibold"],"text-size":["interpolate",["linear"],["zoom"],10.5,14,15,17],"text-padding":12},paint:{"text-color":"#302426","text-halo-color":"#fffdf8","text-halo-width":3}},
  {id:"cp-district-label",type:"symbol",source:"cp-districts",maxzoom:10.5,layout:{...layout,"text-field":["get","label"],"text-font":["Source Sans Pro Semibold"],"text-size":["case",["get","primary"],20,16],"text-padding":12,"text-max-width":18},paint:{"text-color":["get","color"],"text-halo-color":"#fffdf8","text-halo-width":4}},
  {id:"cp-lieu-label",type:"symbol",source:"cp-lieux",minzoom:14,layout:{...layout,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":16,"text-padding":14,"text-max-width":16},paint:{"text-color":"#302426","text-halo-color":"#fffdf8","text-halo-width":3}},
 ];
}
