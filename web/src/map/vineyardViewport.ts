import type {Map as MLMap, GeoJSONSource} from 'maplibre-gl';
import type {FeatureCollection} from 'geojson';
const empty:FeatureCollection={type:'FeatureCollection',features:[]};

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
 return `/api/us-vineyards?bbox=${bbox.join(',')}&zoom=${z}${z<12?'&area_estimates=1':''}`;
}

/** Region buttons do not filter data. Only the viewport and layer switch do. */
export function bindVineyardViewport(map:MLMap, shown:boolean, onError:(failed:boolean)=>void) {
 let controller:AbortController | undefined;
 const update=()=>{
  controller?.abort();
  const source=map.getSource('us-vineyards') as GeoJSONSource | undefined;
  if(!source)return;
  if(!shown || map.getZoom()<9){source.setData(empty);onError(false);return;}
  const b=map.getBounds();
  const request=new AbortController();controller=request;
  onError(false);
  fetch(vineyardViewportUrl([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],map.getZoom()),{signal:request.signal})
   .then(response=>{if(!response.ok)throw new Error(String(response.status));return response.json() as Promise<FeatureCollection>;})
   .then(data=>{if(!request.signal.aborted)(map.getSource('us-vineyards') as GeoJSONSource | undefined)?.setData(data);})
   .catch(()=>{if(!request.signal.aborted){(map.getSource('us-vineyards') as GeoJSONSource | undefined)?.setData(empty);onError(true);}});
 };
 for(const event of (['moveend','resize','style.load'] as const))map.on(event,update);
 update();
 return ()=>{controller?.abort();for(const event of (['moveend','resize','style.load'] as const))map.off(event,update);};
}
