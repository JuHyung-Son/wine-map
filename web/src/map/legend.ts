import type {Map as MLMap} from 'maplibre-gl';
import {REGION_LIST, type LegendRow} from '../regions';
import {LITH_COLOR, LITH_LEGEND} from './extraLayers';
import type {Basemap} from './style';

export interface VisibleLegend {layers:string[]; parentAVA:boolean; childAVA:boolean}
export const EMPTY_LEGEND:VisibleLegend={layers:[],parentAVA:false,childAVA:false};
const VECTOR_LAYERS=[...new Set(REGION_LIST.flatMap(r=>[...r.legendLayers,...(r.pointLegendLayers??[])])), 'vineyard-fill','vineyard-line','geol-fill'];
const PARENTS=new Set(REGION_LIST.flatMap(r=>r.parentAVA?[r.parentAVA]:[]));

export function readVisibleLegend(map:MLMap):VisibleLegend {
 const ids=VECTOR_LAYERS.filter(id=>map.getLayer(id));
 const features=ids.length?map.queryRenderedFeatures({layers:ids}):[];
 const layers=new Set(features.map(f=>f.layer.id));
 for(const kind of ['slope','aspect']) {
  const id=`analysis-${kind}`,layer=map.getLayer(id),source=map.getStyle().sources[kind];
  if(!layer || map.getLayoutProperty(id,'visibility')==='none' || map.getZoom()<10 || source?.type!=='raster' || !source.bounds) continue;
  const b=map.getBounds(),[w,s,e,n]=source.bounds;
  if(b.getWest()<e && b.getEast()>w && b.getSouth()<n && b.getNorth()>s) layers.add(id);
 }
 const avas=features.filter(f=>f.layer.id==='ava-fill'||f.layer.id==='ava-outline');
 return {layers:[...layers].sort(),parentAVA:avas.some(f=>PARENTS.has(f.properties.id)),childAVA:avas.some(f=>!PARENTS.has(f.properties.id))};
}

export function visibleLegendRows(visible:VisibleLegend, base:Basemap, analysisItems:Record<string,[string,string][]>):LegendRow[] {
 const has=(ids:string[])=>ids.some(id=>visible.layers.includes(id));
 const analysis=Object.keys(analysisItems).find(k=>has([`analysis-${k}`]));
 const rows:LegendRow[]=[];
 for(const r of REGION_LIST) {
  if(r.pointLegend && has(r.pointLegendLayers??[])) rows.push(r.pointLegend);
  if(!analysis && r.appellationKind!=='ava' && has(r.legendLayers)) rows.push(r.areaLegend);
 }
 if(analysis) rows.push({name:analysis==='slope'?'경사':'향',title:analysis==='slope'?'경사':'향',items:analysisItems[analysis]});
 if(has(['ava-fill','ava-outline'])) {
  const items:[string,string][]=[];
  if(visible.parentAVA) items.push([base==='satellite'?'#ffc857':'#986000','전체 AVA']);
  if(visible.childAVA) items.push([base==='satellite'?'#55e6ff':'#006d88','하위·중첩 AVA']);
  rows.push({name:'AVA',title:'AVA 구역',items,note:'색상은 품질 등급을 뜻하지 않습니다.'});
 }
 if(has(['vineyard-fill','vineyard-line'])) rows.push({name:'포도밭',title:'포도밭',items:[[base==='satellite'?'#ffe2a0':'#806020','포도밭 · 재배 등록 구역']],note:'포도밭은 수록된 구역만 표시합니다. 소유 경계가 아닙니다.'});
 if(has(['geol-fill'])) rows.push({name:'토양',title:'토양',items:LITH_LEGEND.map(([k,l])=>[LITH_COLOR[k],l])});
 return rows;
}
