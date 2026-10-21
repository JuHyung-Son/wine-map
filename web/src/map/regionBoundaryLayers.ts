import type {LayerSpecification, SourceSpecification} from 'maplibre-gl';
import type {RegionConfig} from '../regions';

/** Lightweight whole-region boundaries; independent of navigation selection. */
export function regionBoundaries(regions: RegionConfig[], enabled: boolean) {
  const sources: Record<string,SourceSpecification> = {};
  const layers: LayerSpecification[] = [];
  for (const region of regions) {
    if (!region.boundary) continue;
    if (region.municipalBoundary) {
      const source = `${region.id}-municipal-boundary`;
      const layout = {visibility:enabled?'visible' as const:'none' as const};
      sources[source] = {type:'geojson',data:region.municipalBoundary.url,attribution:region.municipalBoundary.attribution};
      layers.push(
        {id:`${source}-hit`,type:'fill',source,minzoom:11,filter:['==',['geometry-type'],'Polygon'],layout,paint:{'fill-opacity':0}},
        {id:`${source}-outline`,type:'line',source,minzoom:11,filter:['==',['geometry-type'],'Polygon'],layout,paint:{'line-color':'#d6baff','line-width':2,'line-dasharray':[4,2]}},
        {id:`${source}-label`,type:'symbol',source,minzoom:11,filter:['==',['geometry-type'],'Point'],layout:{...layout,'text-field':['get','name'],'text-font':['Source Sans Pro Semibold'],'text-size':14},paint:{'text-color':'#fff','text-halo-color':'#352644','text-halo-width':2}},
      );
    }
    const id = `${region.id}-boundary`;
    sources[id] = {type:'geojson',data:region.boundary.url,attribution:region.boundary.attribution};
    const layout = {visibility:enabled?'visible' as const:'none' as const};
    layers.push(
      {id:`${id}-fill`,type:'fill',source:id,layout,paint:{'fill-color':region.boundary.color,'fill-opacity':0.26}},
      {id:`${id}-outline`,type:'line',source:id,layout,paint:{'line-color':region.boundary.color,'line-width':['interpolate',['linear'],['zoom'],7,1.5,11,2.5,15,3]}},
      {id:`${id}-label`,type:'symbol',source:id,maxzoom:11,layout:{...layout,'text-field':['get','D_DO'],'text-font':['Source Sans Pro Semibold'],'text-size':16},paint:{'text-color':'#fff1d2','text-halo-color':'#352821','text-halo-width':2}},
    );
  }
  return {sources,layers};
}

export function spainBasemap(base:'satellite'|'plan') {
  const endpoint=base==='satellite'?'pnoa-ma':'ign-base';
  const layer=base==='satellite'?'OI.OrthoimageCoverage':'IGNBaseTodo';
  const sources:Record<string,SourceSpecification>={'spain-base':{type:'raster',tileSize:256,bounds:[-4.6,41.3,-2.9,42],maxzoom:19,
    tiles:[`https://www.ign.es/wms-inspire/${endpoint}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${layer}&STYLES=&FORMAT=image/png&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256`],
    attribution:'<a href="https://www.ign.es/">© IGN España · PNOA</a>'}};
  const layers:LayerSpecification[]=[{id:'spain-base',type:'raster',source:'spain-base',...(base==='satellite'?{minzoom:10,paint:{'raster-opacity':DETAIL_OPACITY}}:{})}];
  return {sources,layers};
}

// One continuous overview beneath all regional imagery. Keep it beneath detailed
// imagery at high zoom too, so provider coverage gaps never reveal black canvas.
export const DETAIL_OPACITY: import('maplibre-gl').ExpressionSpecification = ['interpolate',['linear'],['zoom'],10,0,12,1];
export function overviewSatellite(): {sources:Record<string,SourceSpecification>;layers:LayerSpecification[]} {
 return {sources:{'world-imagery':{type:'raster',tiles:['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],tileSize:256,maxzoom:19,attribution:'Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community'}},layers:[{id:'world-imagery',type:'raster',source:'world-imagery'}]};
}
