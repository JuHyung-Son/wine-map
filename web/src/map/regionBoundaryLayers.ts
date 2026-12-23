import { overviewOpacity, REGION_NAMES_END, OUTLINE_ZOOM, PALETTE as P, TYPE, sourceColor, CARTOGRAPHY as C, REGION_DETAIL_ZOOM } from "./cartography";
import type {ExpressionSpecification, LayerSpecification, SourceSpecification} from 'maplibre-gl';
import {regionGeographies, type RegionConfig} from '../regions';

// Hold the overview paint until one zoom before the sub-regions appear, then fade to the detail paint.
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

/** Named geographical references; never surveyed ownership or a quality hierarchy. */
export function geographicalBoundaries(regions: RegionConfig[], enabled: boolean, picked: string[] = [], satellite = true) {
 const sources:Record<string,SourceSpecification>={},layers:LayerSpecification[]=[];
 for(const r of regions) for(const g of regionGeographies(r)) {
  if(sources[g.id])continue;
  sources[g.id]=g.tiles?{type:'vector',tiles:[g.tiles],bounds:g.bounds,minzoom:7,maxzoom:14,attribution:g.attribution}:{type:'geojson',data:g.url,attribution:g.attribution};
  const minzoom = g.minzoom ?? REGION_DETAIL_ZOOM;
  const labelMinzoom = Math.max(minzoom, g.labelMinzoom ?? REGION_DETAIL_ZOOM);
  const areas=g.tiles?{'source-layer':'areas'}:{},outlines=g.tiles?{'source-layer':'outlines'}:{},labels=g.tiles?{'source-layer':'labels'}:{};
  const layout={visibility:enabled?'visible' as const:'none' as const};
  layers.push(
   {id:`${g.id}-geography-fill`,...areas,type:'fill',source:g.id,minzoom,filter:['all',['==',['geometry-type'],'Polygon'],['>=',['zoom'],g.minzoom??['coalesce',['get','min_display_zoom'],9]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout,paint:{'fill-color':g.color??sourceColor(P.stone),'fill-opacity':g.fillOpacity??['interpolate',['linear'],['zoom'],9,0.18,11,0.14,13,0.045,15,0.015]}},
   {id:`${g.id}-geography-outline`,...outlines,type:'line',source:g.id,minzoom,filter:['all',['==',['geometry-type'],g.tiles?'LineString':'Polygon'],['>=',['zoom'],g.minzoom??['coalesce',['get','min_display_zoom'],9]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout,paint:{'line-color':g.color??(satellite?P.chalk:P.umber),'line-opacity':g.color?1:['interpolate',['linear'],['zoom'],11,0.65,13,0.95],'line-width':2,'line-dasharray':['case',['==',['get','approx'],true],['literal',[3,2]],['literal',[1,0]]]}},
   // Configured fractional starts belong on the layer, not in an integer-zoom filter.
   {id:`${g.id}-geography-label`,...labels,type:'symbol',source:g.id,minzoom:labelMinzoom,filter:['all',['==',['geometry-type'],'Point'],g.labelMinzoom != null || ['>=',['zoom'],['coalesce',['get','label_min_zoom'],10]],['<',['zoom'],['coalesce',['get','max_display_zoom'],24]]],layout:{...layout,'text-field':['get','name'],'text-font':[TYPE.semibold],
      'text-size':['interpolate',['linear'],['zoom'],6,r.boundary?.byOrigin || g.compactLabels?11:14,10,14,13,15,16,16],
      'text-max-width':0,'text-padding':r.boundary?.byOrigin || g.compactLabels?0:14,
      ...(g.compactLabels ? {'text-variable-anchor':['center','right','left','top','bottom'] as const} : {}),
    },paint:{'text-color':g.labelColor??g.color??(satellite?C.text:C.ink),'text-halo-color':satellite||r.boundary?.byOrigin?C.halo:'#fff','text-halo-width':1.5}},
   {id:`${g.id}-geography-pick`,...outlines,type:'line',source:g.id,minzoom,filter:['all',['==',['geometry-type'],g.tiles?'LineString':'Polygon'],['in',['get','id'],['literal',picked]]],layout,paint:{'line-color':C.selected,'line-width':3.5}},
   {id:`${g.id}-geography-hover`,...outlines,type:'line',source:g.id,minzoom,filter:['==',['get','id'],''],layout,paint:{'line-color':C.hover,'line-width':C.hoverWidth}},
  );
 }
 return {sources,layers};
}
