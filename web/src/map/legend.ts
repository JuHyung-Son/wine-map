import { PALETTE as P, CARTOGRAPHY as C, REGION_DETAIL_ZOOM } from "./cartography";
import {withLegendKeys} from "./legendFilters";
import {terroirLegend} from "./terroirLayers";
import type {Map as MLMap, MapSourceDataEvent} from 'maplibre-gl';
import {GEOLOGY_LAYERS, AVA_REGIONS, REGION_LIST, regionGeographies, type LegendRow} from '../regions';
import {LITH_COLOR, LITH_LEGEND} from './extraLayers';
import {onSettled} from './settled';
import {ANALYSIS_BOUNDS, type Basemap} from './style';
import {PARCEL_LAYER_IDS, parcelColor} from './vineyardParcels';
import {FRANCE_GRAND_CRU_COLOR, FRANCE_OVERVIEW_END} from './franceLayers';

export interface VisibleLegend {overview?:boolean; layers:string[]; avaRegions:string[]; franceRegions?:string[]; franceDetail?:boolean; franceGrandCru?:boolean; franceCru?:boolean; unitOrigins?:string[]}
const CRU_IDS=new Set(REGION_LIST.flatMap(r=>r.france?.crus?.items.map(i=>i.id)??[]));
export const EMPTY_LEGEND:VisibleLegend={layers:[],avaRegions:[]};
const UNIT_LAYERS=new Set(REGION_LIST.flatMap(r=>regionGeographies(r).filter(g=>g.legendOrigins).flatMap(g=>[`${g.id}-geography-fill`,`${g.id}-geography-outline`])));
const UNIT_FOCUS_ZOOM=12;
const VECTOR_LAYERS=[...new Set(REGION_LIST.flatMap(r=>[...r.legendLayers,...(r.terroir?[`${r.id}-terroir-river`,`${r.id}-terroir-view`]:[]),...(r.municipalBoundary?.legend?[`${r.id}-municipal-boundary-outline`]:[]),...regionGeographies(r).flatMap(g=>[`${g.id}-geography-fill`,`${g.id}-geography-outline`]),...(r.pointLegendLayers??[])])), 'vineyard-fill','vineyard-line','vineyard-dot',...PARCEL_LAYER_IDS,'geol-fill', ...GEOLOGY_LAYERS.map(g=>g.id)];

export function readVisibleLegend(map:MLMap):VisibleLegend {
 const zoom=map.getZoom();
 const ids=VECTOR_LAYERS.filter(id=>{
  const layer=map.getLayer(id);
  return layer && !layer.isHidden(zoom);
 });
 const features=ids.length?map.queryRenderedFeatures({layers:ids}):[];
 const layers=new Set(features.map(f=>f.layer.id));
 for(const kind of ['slope','aspect']) {
  const id=`analysis-${kind}`;
  if(!map.getLayer(id) || map.getLayoutProperty(id,'visibility')==='none' || zoom<10) continue;
  const b=map.getBounds(),[w,s,e,n]=ANALYSIS_BOUNDS;
  if(b.getWest()<e && b.getEast()>w && b.getSouth()<n && b.getNorth()>s) layers.add(id);
 }
 const avas=features.filter(f=>f.layer.id==='ava-fill'||f.layer.id==='ava-outline');
 const france=features.filter(f=>f.layer.id==='france-fill'||f.layer.id==='france-outline'||f.layer.id==='france-detail-outline');
 let units=features.filter(f=>UNIT_LAYERS.has(f.layer.id));
 if(units.length && zoom>=UNIT_FOCUS_ZOOM) {
  // Close up, a neighbour's subzone at the edge or on the horizon is not what the map is about.
  const {clientWidth:w,clientHeight:h}=map.getContainer();
  units=map.queryRenderedFeatures([[w/3,h/3],[w*2/3,h*2/3]],{layers:[...new Set(units.map(f=>f.layer.id))]});
 }
 const franceDetail=france.length>0&&zoom>=FRANCE_OVERVIEW_END;
 return {overview:zoom<REGION_DETAIL_ZOOM,layers:[...layers].sort(),avaRegions:[...new Set(avas.map(f=>String(f.properties.region)))].sort(),
  ...(units.length?{unitOrigins:[...new Set(units.map(f=>String(f.properties.origin_id)))].sort()}:{}),
  ...(france.length?{franceRegions:[...new Set(france.map(f=>String(f.properties.region)))].sort(),franceDetail,franceGrandCru:franceDetail&&france.some(f=>f.properties.grand_cru===true),
   franceCru:franceDetail&&france.some(f=>CRU_IDS.has(String(f.properties.id)))}:{})};
}

/** Reports the legend of what the map shows whenever the camera rests. Reading it queries the whole view. */
export function bindLegend(map:MLMap, report:(legend:VisibleLegend)=>void) {
 let pending:ReturnType<typeof setTimeout>|undefined;
 const schedule=()=>{pending??=setTimeout(read,100);};
 const read=()=>{
  clearTimeout(pending);pending=undefined;
  if(!map.getLayer('aoc-fill')) return; // no style yet, or the map is gone
  // Look again rather than wait for "moveend": map.stop() ends a gesture without one.
  if(map.isMoving()) schedule();
  else report(readVisibleLegend(map));
 };
 // "moveend" comes before the frame that swaps the tiles, and cached tiles fire no event of their own.
 // Start over each time: dragging the compass moves the camera by one jump, with its own "moveend", per frame.
 const moved=()=>{clearTimeout(pending);pending=undefined;schedule();};
 // Imagery and relief tiles change no legend. Switching a raster layer on or off does, and that event has no tile.
 const loaded=(e:MapSourceDataEvent)=>{if(!e.tile || !e.source.type.startsWith('raster')) schedule();};
 // "idle" may never come: a background tile can hang, and time playback restyles the map all the time.
 const detach=onSettled(map,read);
 map.on('moveend',moved);map.on('sourcedata',loaded);
 read();
 return ()=>{detach();map.off('moveend',moved);map.off('sourcedata',loaded);clearTimeout(pending);};
}

export function visibleLegendRows(visible:VisibleLegend, base:Basemap, analysisItems:Record<string,[string,string][]>):LegendRow[] {
 const has=(ids:string[])=>ids.some(id=>visible.layers.includes(id));
 const analysis=Object.keys(analysisItems).find(k=>has([`analysis-${k}`]));
 const rows:LegendRow[]=[];
 for(const r of REGION_LIST) {
  if(r.terroir && has([`${r.id}-terroir-river`,`${r.id}-terroir-view`])) rows.push({name:"테루아",title:"테루아",items:terroirLegend,overview:visible.overview});
  for (const g of regionGeographies(r)) if (has([`${g.id}-geography-fill`,`${g.id}-geography-outline`])) {
   const color = g.color ?? (base==='satellite'?P.chalk:P.umber);
   const {legendOrigins} = g;
   const origins = legendOrigins && visible.unitOrigins?.flatMap(id=>legendOrigins[id] ?? []).join(' · ');
   if (legendOrigins && !origins) continue;
   rows.push({...g.legend, overview:visible.overview, items:g.legend.items.length > 1
     ? g.legend.items : g.legend.items.map(([,label])=>[color,origins || label])});
  }
  if(r.municipalBoundary?.legend&&has([`${r.id}-municipal-boundary-outline`]))rows.push(r.municipalBoundary.legend);
  if(r.pointLegend && has(r.pointLegendLayers??[])) rows.push(withLegendKeys(r, r.pointLegend));
  if(!analysis && r.appellationKind!=='ava' && has(r.legendLayers)) {
   const fr=r.france;
   const area = withLegendKeys(r, r.areaLegend, visible.franceDetail);
   if(!fr) rows.push(r.boundary && visible.overview ? {...area,overview:true} : area);
   else if(visible.franceRegions?.includes(r.id)) rows.push({...area,items:area.items
    .filter(([color])=>visible.franceGrandCru || color!==FRANCE_GRAND_CRU_COLOR)
    .filter(([color])=>visible.franceCru || color!==fr.crus?.color)
    .map(([color,label])=>[visible.franceDetail&&color===fr.color ? fr.detailColor??color : color,label])});
  }
 }
 if(analysis) rows.push({name:analysis==='slope'?'경사':'향',title:analysis==='slope'?'경사':'향',items:analysisItems[analysis]});
 if(has(['ava-fill','ava-outline'])) {
  const items:[string,string][] = AVA_REGIONS.filter(r=>visible.avaRegions.includes(r.id)).map(r=>[r.avaColor!,r.name]);
  if(items.length) rows.push({name:'AVA',title:'AVA 구역',items,note:'색상은 지역 구분이며 품질 등급이 아닙니다. 공동 AVA는 대표 지역색으로 표시합니다.'});
 }
 if(has(['vineyard-fill','vineyard-line','vineyard-dot'])) rows.push({name:'포도밭',title:'포도밭',items:[[base==='satellite'?C.parcel:C.ink,'포도밭 위치 · 재배 구역']],note:'포도밭은 수록된 구역만 표시합니다. 소유 경계가 아닙니다. 빈 원은 위치 미확인 지역 추정입니다.'});
 if(has(PARCEL_LAYER_IDS)) rows.push({name:'포도밭 필지',title:'포도밭 필지',items:[[parcelColor(base),'포도밭 필지']],note:'공공 등록부와 토지 이용 자료로 본 포도 재배 필지입니다. 원산지·크뤼·소유 경계가 아니며, 캘리포니아 자료에는 식용·건포도용 포도밭도 섞여 있습니다.'});
 for(const g of GEOLOGY_LAYERS) if(has([g.id])) rows.push(g.legend);
 if(has(['geol-fill'])) rows.push({name:'토양',title:'토양',items:LITH_LEGEND.map(([k,l])=>[LITH_COLOR[k],l])});
 // Merge the same cartographic meaning, not different regions' map features.
 const merged=new Map<string,LegendRow>();
 for(const row of rows) {
  const key=JSON.stringify([row.name,row.title,row.note,row.round]);
  const previous=merged.get(key);
  const items = [...(previous?.items ?? []), ...row.items];
  const combined = {...row, items:[...new Map(items.map(item=>[JSON.stringify(item),item])).values()]};
  if (previous?.toggleKeys) combined.toggleKeys = {...previous.toggleKeys, ...row.toggleKeys};
  merged.set(key, combined);
 }
 return [...merged.values()];
}
