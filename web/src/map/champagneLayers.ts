import { CARTOGRAPHY as C } from "./cartography";
import type { FeatureCollection } from "geojson";
import type { LayerSpecification, SourceSpecification } from "maplibre-gl";
export interface ChampagneMapData { parcels: FeatureCollection; vegetation: FeatureCollection; communes: FeatureCollection; lieux: FeatureCollection; lieuAreas: FeatureCollection; districts: FeatureCollection }
const empty: FeatureCollection = {type:"FeatureCollection",features:[]};
const CRU_ATTRIBUTION = '<a href="https://geoservices.ign.fr/adminexpress">IGN ADMIN EXPRESS COG</a> · <a href="https://www.etalab.gouv.fr/licence-ouverte-open-licence/">Licence Ouverte 2.0</a> · <a href="https://info.agriculture.gouv.fr/boagri/document_administratif-677d59b2-d392-4220-9fa3-e65dbc723244/telechargement">INAO / BO Agri cahier des charges</a>';
export function champagneSources(data?: ChampagneMapData): Record<string,SourceSpecification> {
 const source=(features:FeatureCollection,attribution:string):SourceSpecification=>({type:"geojson",data:features,attribution});
 return {
  "cp-lieux":source(data?.lieux ?? empty,""),
  "cp-lieu-areas":source(data?.lieuAreas ?? empty,'<a href="https://cadastre.data.gouv.fr/datasets/cadastre-etalab">DGFiP / Etalab Cadastre</a> · Licence Ouverte'),
  "cp-districts":source(data?.districts ?? empty,""),
  "cp-parcels":source(data?.parcels ?? empty,'<a href="https://cadastre.data.gouv.fr/datasets/cadastre-etalab">DGFiP / Etalab Cadastre</a> · Licence Ouverte'),
  "cp-vines":source(data?.vegetation ?? empty,'<a href="https://www.data.gouv.fr/datasets/bd-topo-r">IGN BD TOPO®</a> · Licence Ouverte 2.0'),
  "cp-communes":source(data?.communes ?? empty,'<a href="https://cadastre.data.gouv.fr/datasets/cadastre-etalab">DGFiP / Etalab Cadastre</a> · Licence Ouverte'),
  "cp-crus":{type:"geojson",data:"/data/champagne-crus.geojson",attribution:CRU_ATTRIBUTION},
 };
}
export function champagneLayers(on:boolean, selected: string[] = [], sat = true, crusOn = false): LayerSpecification[] {
 const boundaryColor = sat ? C.parcel : C.ink;
 const layout={visibility:on?"visible" as const:"none" as const};
 const cruLayout={visibility:crusOn?"visible" as const:"none" as const};
 return [
  {id:"cp-vines",type:"fill",source:"cp-vines",layout,paint:{"fill-color":"#8eb779","fill-opacity":.22}},
  {id:"cp-commune",type:"fill",source:"cp-communes",layout,paint:{"fill-color":["get","color"],"fill-opacity":["interpolate",["linear"],["zoom"],8,sat?.52:.32,12,sat?.32:.18,15,sat?.14:.08]}},
  {id:"cp-commune-outline-casing",type:"line",source:"cp-communes",layout,paint:{"line-color":sat?"#17232b":"#fff","line-width":["interpolate",["linear"],["zoom"],8,1.8,12,2.4],"line-opacity":.35}},
  {id:"cp-commune-outline",type:"line",source:"cp-communes",layout,paint:{"line-color":boundaryColor,"line-width":["interpolate",["linear"],["zoom"],8,.9,12,1.5],"line-opacity":1}},
  {id:"cp-cru-fill",type:"fill",source:"cp-crus",layout:cruLayout,paint:{"fill-color":["get","color"],"fill-opacity":["interpolate",["linear"],["zoom"],8,sat?.58:.4,12,sat?.42:.28,15,sat?.22:.14]}},
  {id:"cp-cru-outline",type:"line",source:"cp-crus",layout:cruLayout,paint:{"line-color":["get","color"],"line-width":["interpolate",["linear"],["zoom"],8,1,12,1.6],"line-opacity":sat?.7:.85}},
  {id:"cp-lieu-fill",type:"fill",source:"cp-lieu-areas",minzoom:14,layout,paint:{"fill-opacity":0}},
  {id:"cp-lieu-outline",type:"line",source:"cp-lieu-areas",minzoom:14,layout,paint:{"line-color":boundaryColor,"line-width":1,"line-opacity":sat?.54:.48}},
  {id:"cp-parcel-hit",type:"fill",source:"cp-parcels",minzoom:17,layout,paint:{"fill-opacity":0}},
  {id:"cp-parcel-line",type:"line",source:"cp-parcels",minzoom:17,layout,paint:{"line-color":boundaryColor,"line-width":.8,"line-opacity":.42}},
  {id:"cp-lieu-pick-fill",type:"fill",source:"cp-lieu-areas",layout,filter:["in",["get","id"],["literal",selected]],paint:{"fill-color":C.selected,"fill-opacity":.24}},
  {id:"cp-lieu-pick",type:"line",source:"cp-lieu-areas",layout,filter:["in",["get","id"],["literal",selected]],paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
  {id:"cp-pick",type:"line",source:"cp-parcels",layout,filter:["in",["get","id"],["literal",selected]],paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
  {id:"cp-cru-pick-fill",type:"fill",source:"cp-crus",layout:cruLayout,filter:["in",["get","id"],["literal",selected]],paint:{"fill-color":C.selected,"fill-opacity":.24}},
  {id:"cp-cru-pick",type:"line",source:"cp-crus",layout:cruLayout,filter:["in",["get","id"],["literal",selected]],paint:{"line-color":C.selected,"line-width":C.selectedWidth}},
  {id:"cp-commune-label",type:"symbol",source:"cp-communes",minzoom:10.5,layout:{...layout,"text-field":["get","label"],"text-font":["Source Sans Pro Semibold"],"text-size":["interpolate",["linear"],["zoom"],10.5,14,15,17],"text-padding":12},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":sat?C.halo:"#fffdf9","text-halo-width":1.5}},
  {id:"cp-cru-label",type:"symbol",source:"cp-crus",minzoom:11,layout:{...cruLayout,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":["interpolate",["linear"],["zoom"],11,12,14,15],"text-padding":10,"text-max-width":14},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":sat?C.halo:"#fffdf9","text-halo-width":1.4}},
  {id:"cp-district-label",type:"symbol",source:"cp-districts",maxzoom:10.5,layout:{...layout,"text-field":["get","label"],"text-font":["Source Sans Pro Semibold"],"text-size":["case",["get","primary"],20,16],"text-padding":12,"text-max-width":18},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":sat?C.halo:"#fffdf9","text-halo-width":1.5}},
  {id:"cp-lieu-label",type:"symbol",source:"cp-lieux",minzoom:14,layout:{...layout,"text-field":["get","name"],"text-font":["Source Sans Pro Semibold"],"text-size":14,"text-padding":12,"text-max-width":16},paint:{"text-color":sat?C.text:C.ink,"text-halo-color":sat?C.halo:"#fffdf9","text-halo-width":1.3}},
 ];
}
