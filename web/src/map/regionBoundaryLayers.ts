import { overviewOpacity, REGION_NAMES_END, OUTLINE_ZOOM, PALETTE as P, TYPE, sourceColor, CARTOGRAPHY as C, REGION_DETAIL_ZOOM } from "./cartography";
import type {ExpressionSpecification, LayerSpecification, Map as MLMap, RasterSourceSpecification, SourceSpecification} from 'maplibre-gl';
import {REGION_LIST, REGIONS, regionGeographies, type RegionConfig, type RegionId} from '../regions';
import type {BBox} from '../tree';

// Hold the overview paint through z8, then restore the original detail stops at z9.
function overviewPaint(overview: number | ExpressionSpecification, detail: number | ExpressionSpecification): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], REGION_DETAIL_ZOOM - 1, overview, REGION_DETAIL_ZOOM, detail];
}

/** Zone rank where denominations overlap: DOCG first, then DOC, then the region-wide outline-only names. */
function byRank(docg: number, doc: number, regional: number): ExpressionSpecification {
  return ['case', ['==', ['get', 'fill_opacity'], 0], regional, ['==', ['get', 'kind'], 'DOCG'], docg, doc];
}
// Several zones cover each hill, so their fills add up; by z13 the ground and the named vineyards take over.
const overlappingFill = (overview: ExpressionSpecification): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], REGION_DETAIL_ZOOM - 1, overview, REGION_DETAIL_ZOOM, byRank(0.12, 0.05, 0), 11, byRank(0.08, 0.03, 0), 13, byRank(0.02, 0, 0)];
const OVERLAPPING_LINE = {
  'line-width': ['interpolate', ['linear'], ['zoom'], OUTLINE_ZOOM, byRank(1.3, 0.7, 0.5), 15, byRank(1.8, 1, 0.7)] as ExpressionSpecification,
  'line-opacity': ['interpolate', ['linear'], ['zoom'], OUTLINE_ZOOM, byRank(0.85, 0.5, 0.2), 12, byRank(0.85, 0.5, 0.25), 15, byRank(0.7, 0.35, 0.15)] as ExpressionSpecification,
};

/** Lightweight whole-region boundaries; independent of navigation selection. */
export function regionBoundaries(regions: RegionConfig[], enabled: boolean, picked: string[] = [], satellite = true) {
  const sources: Record<string,SourceSpecification> = {};
  const layers: LayerSpecification[] = [];
  for (const region of regions) {
    if (region.municipalBoundary) {
      const source = `${region.id}-municipal-boundary`;
      const layout = {visibility:enabled?'visible' as const:'none' as const};
      sources[source] = {type:'geojson',data:region.municipalBoundary.url,attribution:region.municipalBoundary.attribution};
      layers.push(
        {id:`${source}-hit`,type:'fill',source,minzoom:11,filter:['==',['geometry-type'],'Polygon'],layout,paint:{'fill-opacity':0}},
        {id:`${source}-outline`,type:'line',source,minzoom:11,filter:['==',['geometry-type'],'Polygon'],layout,paint:{'line-color':P.blueGrey,'line-width':region.detailZoom?0.8:2,'line-opacity':region.detailZoom?0.5:1,'line-dasharray':[4,2]}},
        {id:`${source}-label`,type:'symbol',source,minzoom:region.detailZoom?13:11,filter:['==',['geometry-type'],'Point'],layout:{...layout,'text-field':['coalesce',['get','label'],['get','name']],'text-font':[TYPE.semibold],'text-size':14},paint:{'text-color':'#fff','text-halo-color':P.charcoal,'text-halo-width':2}},
      );
    }
    if (!region.boundary) continue;
    const id = `${region.id}-boundary`;
    sources[id] = {type:'geojson',data:region.boundary.url,attribution:region.boundary.attribution};
    const layout = {visibility:enabled?'visible' as const:'none' as const};
    const color: ExpressionSpecification = sourceColor(region.boundary.color);
    const {byOrigin, overlapping} = region.boundary;
    // Zero marks an outline-only feature (e.g. the Rioja DOCa ring), not a faint fill.
    const overview: ExpressionSpecification = ['case',['==',['get','fill_opacity'],0],0,overviewOpacity(satellite)];
    const detailWidth = region.originClassification ? 3.5 : 2.5;
    // Name points are not areas: counting them would show a legend where no outline exists.
    const area: ExpressionSpecification = ['!=',['geometry-type'],'Point'];
    const cap = region.boundary.maxzoom == null ? {} : {maxzoom: region.boundary.maxzoom};
    layers.push(
      {id:`${id}-fill`,type:'fill',source:id,...cap,filter:area,layout,paint:{'fill-color':color,
        'fill-opacity':overlapping ? overlappingFill(overview) : overviewPaint(overview,['coalesce',['get','fill_opacity'],region.originClassification?0.035:0.26])}},
      {id:`${id}-outline`,type:'line',source:id,...cap,minzoom:OUTLINE_ZOOM,filter:area,layout:{...layout,...(overlapping?{'line-sort-key':byRank(2,1,0)}:{})},paint:{'line-dasharray':region.boundary.approx?[3,2]:[1,0],
        'line-color':byOrigin?color:['interpolate',['linear'],['zoom'],8,['to-color',color],REGION_DETAIL_ZOOM,region.boundary.color],
        'line-width':['interpolate',['linear'],['zoom'],8,byOrigin?1.6:1,REGION_DETAIL_ZOOM,(1.5+detailWidth)/2,11,detailWidth,15,3],
        ...(overlapping?OVERLAPPING_LINE:{})}},
      // An empty label hides that feature's name (the Rioja DOCa ring, the Priorat polygon) so a separate name point can carry it.
      {id:`${id}-label`,type:'symbol',source:id,minzoom:region.boundary.labelMinzoom??REGION_NAMES_END,maxzoom:region.boundary.labelMaxzoom??Math.min(11,region.boundary.maxzoom??11),filter:['!=',['coalesce',['get','label'],['get','D_DO'],''],''],layout:{...layout,'text-field':['coalesce',['get','label'],['get','D_DO']],'text-font':[TYPE.semibold],'text-size':byOrigin?['interpolate',['linear'],['zoom'],6,12,9,17]:16,
        ...(byOrigin?{'text-padding':overlapping?6:0}:{}),
        ...(overlapping?{'symbol-sort-key':byRank(0,1,2)}:{}),
      },paint:{'text-color':byOrigin?color:P.cream,'text-halo-color':P.charcoal,'text-halo-width':2}},
    );
    if (byOrigin) {
      layers.push({id:`${id}-pick`,type:'line',source:id,minzoom:OUTLINE_ZOOM,layout,filter:['in',['get','id'],['literal',picked]],
        paint:{'line-color':C.selected,'line-width':C.selectedWidth}});
    }
  }
  return {sources,layers};
}

export function spainBasemap(base:'satellite'|'plan') {
  const provider=base==='satellite'?'es-imagery':'es-plan';
  const sources:Record<string,RasterSourceSpecification>={'spain-base':{type:'raster',tileSize:256,bounds:base==='satellite'?[-9.3,41.3,-1.5,43.4]:[-4.6,41.3,-1.5,42.9],maxzoom:19,
    tiles:[`/ign/maps/${provider}/{z}/{x}/{y}`],
    attribution:`<a href="https://www.ign.es/">© IGN España · ${base==='satellite'?'PNOA':'IGNBaseTodo · CC BY 4.0'}</a>`}};
  const layers:LayerSpecification[]=[{id:'spain-base',type:'raster',source:'spain-base',...(base==='satellite'?{minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}}:{})}];
  if (base==='plan') {
    sources['galicia-plan']={...sources['spain-base'],bounds:[-9.7,39.4,-5.8,45.3],
      tiles:['/ign/maps/galicia-plan/{z}/{x}/{y}']};
    layers.push({id:'galicia-plan',type:'raster',source:'galicia-plan'});
  }
  return {sources,layers};
}

// One continuous overview beneath all regional imagery. It stays beneath detailed
// imagery at high zoom wherever a provider may have gaps, so they never reveal black
// canvas; bindOverviewImagery drops it where opaque detail fills the view.
// Cap overview resolution: regional detail replaces it by z12, so fetching a
// second high-resolution imagery set only doubles traffic underneath opaque tiles.
export const DETAIL_FULL_ZOOM = 12;
export const DETAIL_OPACITY: import('maplibre-gl').ExpressionSpecification = ['interpolate',['linear'],['zoom'],10,0,DETAIL_FULL_ZOOM,1];
const WORLD_TILES = '/ign/maps/world/{z}/{x}/{y}';
export function overviewSatellite(): {sources:Record<string,SourceSpecification>;layers:LayerSpecification[]} {
 return {sources:{'world-imagery':{type:'raster',tiles:[WORLD_TILES],tileSize:256,maxzoom:11,attribution:'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'}},layers:[{id:'world-imagery',type:'raster',source:'world-imagery',paint:{'raster-saturation':-0.18}}]};
}

/**
 * Regions whose whole box answered with opaque detail tiles (4x4 samples at z13, 2026-12-22).
 * Alsace, Loire, Languedoc, Provence, Corse (IGN 404) and Sonoma (transparent USGS sea) have holes: keep the overview there.
 */
export const OPAQUE_DETAIL: Record<string, RegionId[]> = {
 ortho:['burgundy','bordeaux','rhone','champagne','beaujolais','jura','roussillon','sud-ouest','savoie'],
 usgs:['napa','willamette'],
 'spain-base':['ribera','rioja','galicia'],
 'priorat-base':['priorat'],
 'it-piemonte-imagery':['barolo','barbaresco'],
 'it-toscana-imagery':['chianti-classico','montalcino'],
};
const opaqueDetail: [string, BBox][] = [
 ...Object.entries(OPAQUE_DETAIL).flatMap(([source,ids])=>ids.map((id):[string,BBox]=>[source,REGIONS[id].box])),
 // Detail served from World Imagery itself (Australia, Etna) has the overview's own coverage.
 ...new Map(REGION_LIST.flatMap(({satelliteBackground:b})=>b?.tiles===WORLD_TILES?[[b.id,b.bounds] as [string,BBox]]:[])),
];
/** Country-wide World Imagery backgrounds. They go below every regional orthophoto. */
export const WORLD_BACKGROUNDS = [...new Set(REGION_LIST.flatMap(({satelliteBackground:b})=>b?.tiles===WORLD_TILES?[b.id]:[]))];
const within=(v:BBox,b:readonly number[])=>v[0]>=b[0]&&v[1]>=b[1]&&v[2]<=b[2]&&v[3]<=b[3];

/** Detail sources that hide the overview completely in this view, if the style has them. */
export function coveringDetail(view: BBox, zoom: number): string[] {
 return zoom<DETAIL_FULL_ZOOM ? [] : opaqueDetail.filter(([,box])=>within(view,box)).map(([source])=>source);
}

/** Stops requesting the overview while opaque detail fills the view; a hidden layer loads no tiles. */
export function bindOverviewImagery(map: MLMap) {
 const failed=new Set<string>();
 const sync=(mayHide:boolean)=>{
  const b=map.getBounds(),view:BBox=[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
  const covering=coveringDetail(view,map.getZoom()).filter(id=>{
   const source=map.getSource(id)?.serialize() as RasterSourceSpecification | undefined;
   return !!source && !failed.has(id) && (!source.bounds || within(view,source.bounds));
  });
  for(const [i,layer] of ['world-imagery',...WORLD_BACKGROUNDS].entries()){
   if(!map.getLayer(layer))continue;
   // Country backgrounds share one tile set, so where two overlap the first one is enough.
   const covered=covering.some(id=>!i || !WORLD_BACKGROUNDS.includes(id) || WORLD_BACKGROUNDS.indexOf(id)<i-1);
   if(covered && !mayHide)continue;
   if(covered!==(map.getLayoutProperty(layer,'visibility')==='none'))map.setLayoutProperty(layer,'visibility',covered?'none':'visible');
  }
 };
 // Hide before the first request, or on idle, when the detail tiles have loaded and finished fading in.
 for(const event of (['style.load','idle'] as const))map.on(event,()=>sync(true));
 for(const event of (['move','moveend','resize'] as const))map.on(event,()=>sync(false));
 map.on('error',event=>{
  const id=(event as {sourceId?:string}).sourceId;
  if(id && opaqueDetail.some(([source])=>source===id)){failed.add(id);sync(false);}
 });
}

/** Navigation-independent regional plan backgrounds; no prefetch or tile archive. */
export function regionalBackgrounds(regions: RegionConfig[], base: "satellite" | "plan") {
 const sources:Record<string,SourceSpecification>={}, layers:LayerSpecification[]=[];
 for(const r of regions) {
  const b=base === "satellite" ? r.satelliteBackground : r.planBackground;
  if(!b||sources[b.id]) continue;
  sources[b.id]={type:'raster',tiles:[b.tiles],bounds:b.bounds,maxzoom:b.maxzoom,tileSize:256,attribution:b.attribution};
  layers.push({id:b.id,type:'raster',source:b.id,...(base==='satellite'?{minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}}:{})});
 }
 return {sources,layers};
}

/** Administrative overview is context, never a selectable appellation or grade. */
export function regionalContext(regions: RegionConfig[], satellite: boolean) {
 const sources:Record<string,SourceSpecification>={}, layers:LayerSpecification[]=[];
 for(const r of regions) {
  const c=r.contextMap;
  if(!c||sources[c.id]) continue;
  sources[c.id]={type:'geojson',data:c.url,attribution:c.attribution};
  layers.push(
   {id:`${c.id}-fill`,type:'fill',source:c.id,minzoom:4,maxzoom:8.5,filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':c.legend.items[0][0],'fill-opacity':['interpolate',['linear'],['zoom'],8,0.2,8.5,0]}},
   {id:`${c.id}-label`,type:'symbol',source:c.id,minzoom:4.5,maxzoom:8.5,filter:['==',['geometry-type'],'Point'],layout:{'text-field':['get','name'],'text-font':[TYPE.semibold],'text-size':TYPE.overviewSize,'text-max-width':0,'text-letter-spacing':0.08},paint:{'text-color':satellite?P.cream:C.ink,'text-halo-color':satellite?P.charcoal:P.ivory,'text-halo-width':2}},
  );
 }
 return {sources,layers};
}

/** Named geographical references; never surveyed ownership or a quality hierarchy. */
export function geographicalBoundaries(regions: RegionConfig[], enabled: boolean, picked: string[] = [], satellite = true) {
 const sources:Record<string,SourceSpecification>={},layers:LayerSpecification[]=[];
 for(const r of regions) for(const g of regionGeographies(r)) {
  if(sources[g.id])continue;
  sources[g.id]=g.tiles?{type:'vector',tiles:[g.tiles],bounds:g.bounds,minzoom:7,maxzoom:14,attribution:g.attribution}:{type:'geojson',data:g.url,attribution:g.attribution};
  const minzoom = g.minzoom ?? REGION_DETAIL_ZOOM;
  const overview = minzoom < REGION_DETAIL_ZOOM;
  const outlineZoom = Math.max(minzoom, OUTLINE_ZOOM);
  const areas=g.tiles?{'source-layer':'areas'}:{},outlines=g.tiles?{'source-layer':'outlines'}:{},labels=g.tiles?{'source-layer':'labels'}:{};
  const layout={visibility:enabled?'visible' as const:'none' as const};
  layers.push(
   {id:`${g.id}-geography-fill`,...areas,type:'fill',source:g.id,minzoom,filter:['all',['==',['geometry-type'],'Polygon'],['>=',['zoom'],g.minzoom??['coalesce',['get','min_display_zoom'],9]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout,paint:{'fill-color':g.color??sourceColor(P.stone),'fill-opacity':overview && g.fillOpacity ? overviewPaint(0.2,g.fillOpacity) : g.fillOpacity??['interpolate',['linear'],['zoom'],9,0.18,11,0.14,13,0.045,15,0.015]}},
   {id:`${g.id}-geography-outline`,...outlines,type:'line',source:g.id,minzoom:outlineZoom,filter:['all',['==',['geometry-type'],g.tiles?'LineString':'Polygon'],['>=',['zoom'],g.minzoom??['coalesce',['get','min_display_zoom'],9]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout,paint:{'line-color':g.color??(satellite?P.chalk:P.umber),'line-opacity':g.color?1:['interpolate',['linear'],['zoom'],11,0.65,13,0.95],'line-width':2,'line-dasharray':['case',['==',['get','approx'],true],['literal',[3,2]],['literal',[1,0]]]}},
   // Configured fractional starts belong on the layer, not in an integer-zoom filter.
   {id:`${g.id}-geography-label`,...labels,type:'symbol',source:g.id,minzoom:g.labelMinzoom??10,filter:['all',['==',['geometry-type'],'Point'],g.labelMinzoom != null || ['>=',['zoom'],['coalesce',['get','label_min_zoom'],10]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout:{...layout,'text-field':['get','name'],'text-font':[TYPE.semibold],
      'text-size':['interpolate',['linear'],['zoom'],6,r.boundary?.byOrigin || g.compactLabels?11:14,10,14,13,15,16,16],
      'text-max-width':0,'text-padding':r.boundary?.byOrigin || g.compactLabels?0:14,
      ...(g.compactLabels ? {'text-variable-anchor':['center','right','left','top','bottom'] as const} : {}),
    },paint:{'text-color':g.labelColor??g.color??(satellite?C.text:C.ink),'text-halo-color':satellite||r.boundary?.byOrigin?C.halo:'#fff','text-halo-width':1.5}},
   {id:`${g.id}-geography-pick`,...outlines,type:'line',source:g.id,minzoom:outlineZoom,filter:['all',['==',['geometry-type'],g.tiles?'LineString':'Polygon'],['in',['get','id'],['literal',picked]]],layout,paint:{'line-color':C.selected,'line-width':3.5}},
   {id:`${g.id}-geography-hover`,...outlines,type:'line',source:g.id,minzoom:outlineZoom,filter:['==',['get','id'],''],layout,paint:{'line-color':C.hover,'line-width':C.hoverWidth}},
  );
 }
 return {sources,layers};
}
