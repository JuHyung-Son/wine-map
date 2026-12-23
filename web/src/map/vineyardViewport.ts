import type {Map as MLMap, GeoJSONSource, LayerSpecification, VectorSourceSpecification} from 'maplibre-gl';
import type {FeatureCollection} from 'geojson';
import {VINEYARD_ZOOM} from './cartography';
import {retrySameOrigin} from './retry';
import {applyTilesOriginToStyle,resolveTilesOrigin} from './tileOrigin';
const empty:FeatureCollection={type:'FeatureCollection',features:[]};
const SOURCE='us-vineyards';

type Tileset=Required<Pick<VectorSourceSpecification,'tiles'|'minzoom'|'maxzoom'|'bounds'>>;
/** Static vineyard tiles: undefined until the server answers, null when it has none (the bbox API is used). */
let tileset:Tileset | null | undefined;
let probing:Promise<void> | undefined;

/** Asks once per page load. A failure other than 404 stays unknown, so a later camera move asks again. */
function probeTiles() {
 const origin=resolveTilesOrigin();
 return probing??=fetch(`${origin}/tiles/vineyards/tile.json`)
  .then(async response=>{
   if(response.status===404){tileset=null;return;}
   if(!response.ok)throw new Error(String(response.status));
   const {tiles,minzoom,maxzoom,bounds}=await response.json() as Tileset;
   if(!tiles?.length)throw new Error('tile.json');
   // The tile host names itself in its URLs. As paths they get the retry protocol and the host like every other source.
   tileset={tiles:tiles.map(t=>origin && t.startsWith(`${origin}/`) ? t.slice(origin.length) : t),minzoom,maxzoom,bounds};
  })
  .catch(()=>{probing=undefined;});
}

/** Vector source for the vineyard layers, or undefined while they read GeoJSON. */
export function vineyardTileSource(attribution?:string,origin?:string):VectorSourceSpecification | undefined {
 return tileset ? {type:'vector',...tileset,tiles:tileset.tiles.map(t=>retrySameOrigin(t,origin)),attribution} : undefined;
}
/** Layer fields that go with vineyardTileSource; a GeoJSON source must not have a source-layer. */
export const vineyardSourceLayer=():{'source-layer'?:string}=>tileset ? {'source-layer':'vineyards'} : {};

/** Moves the live vineyard layers to the tiles, keeping their order, filters, paint and visibility. */
function showTiles(map:MLMap) {
 if(map.getSource(SOURCE)?.type!=='geojson')return;
 const style=map.getStyle(),order=map.getLayersOrder();
 const own=new Map(style.layers.filter(l=>'source' in l && l.source===SOURCE).map(l=>[l.id,l]));
 for(const id of own.keys())map.removeLayer(id);
 map.removeSource(SOURCE);
 const source=vineyardTileSource((style.sources[SOURCE] as {attribution?:string}).attribution)!;
 // Same tile host as the composed style, which this source does not pass through.
 map.addSource(SOURCE,applyTilesOriginToStyle({version:8,layers:[],sources:{[SOURCE]:source}}).sources[SOURCE]);
 // Last first, so the layer above is always back in place.
 for(let i=order.length-1;i>=0;i--){
  const layer=own.get(order[i]);
  if(layer)map.addLayer({...layer,...vineyardSourceLayer()} as LayerSpecification,order[i+1]);
 }
}

const MAX_LAT=85.051128;

/**
 * Same URL for nearby viewports, so browsers and the CDN can share it. The box
 * is the view's floor(zoom) tiles (512-1024 CSS px); one level coarser would
 * double the response in dense Ribera. It always covers the view.
 */
export function vineyardViewportUrl([west,south,east,north]:readonly [number,number,number,number],zoom:number) {
 const z=Math.floor(zoom),n=2**z;
 const col=(lon:number)=>(lon+180)/360*n;
 const row=(lat:number)=>{const r=Math.max(-MAX_LAT,Math.min(MAX_LAT,lat))*Math.PI/180;return (1-Math.asinh(Math.tan(r))/Math.PI)/2*n;};
 const lon=(x:number)=>x/n*360-180;
 const lat=(y:number)=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
 const cell=(v:number)=>Math.max(0,Math.min(n-1,v));
 const x0=cell(Math.floor(col(west))),x1=cell(Math.ceil(col(east))-1)+1;
 const y0=cell(Math.floor(row(north))),y1=cell(Math.ceil(row(south))-1)+1;
 // Round outward: a rounded edge must not cut into the view.
 const down=(v:number)=>Math.floor(v*1e6)/1e6,up=(v:number)=>Math.ceil(v*1e6)/1e6;
 const bbox=[down(lon(x0)),down(lat(y1)),up(lon(x1)),up(lat(y0))];
 return `/api/us-vineyards?bbox=${bbox.join(',')}&zoom=${z}`;
}

/** Region buttons do not filter data. Only the viewport and layer switch do. */
export function bindVineyardViewport(map:MLMap, shown:boolean, onError:(failed:boolean)=>void) {
 let controller:AbortController | undefined;
 const load=(request:AbortController)=>{
  const b=map.getBounds();
  fetch(vineyardViewportUrl([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],map.getZoom()),{signal:request.signal})
   .then(response=>{if(!response.ok)throw new Error(String(response.status));return response.json() as Promise<FeatureCollection>;})
   .then(data=>{if(!request.signal.aborted)(map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(data);})
   .catch(()=>{if(!request.signal.aborted){(map.getSource(SOURCE) as GeoJSONSource | undefined)?.setData(empty);onError(true);}});
 };
 const update=()=>{
  controller?.abort();
  const source=map.getSource(SOURCE) as GeoJSONSource | undefined;
  if(!source)return;
  onError(false);
  // MapLibre itself requests tiles only at the zooms where a layer is drawn.
  if(tileset){showTiles(map);return;}
  const visible=shown && map.getZoom()>=VINEYARD_ZOOM;
  if(!visible)source.setData(empty);
  if(!shown)return;
  const request=new AbortController();controller=request;
  if(tileset===null){if(visible)load(request);return;}
  void probeTiles().then(()=>{
   if(request.signal.aborted)return;
   if(tileset)showTiles(map);
   else if(visible)load(request);
  });
 };
 const tileError=(event:object)=>{if(tileset && shown && 'sourceId' in event && event.sourceId===SOURCE)onError(true);};
 for(const event of (['moveend','resize','style.load'] as const))map.on(event,update);
 map.on('error',tileError);
 update();
 return ()=>{controller?.abort();for(const event of (['moveend','resize','style.load'] as const))map.off(event,update);map.off('error',tileError);};
}
