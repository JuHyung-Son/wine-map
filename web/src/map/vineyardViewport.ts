import type {Map as MLMap, GeoJSONSource} from 'maplibre-gl';
import type {FeatureCollection} from 'geojson';
const empty:FeatureCollection={type:'FeatureCollection',features:[]};

/** Region buttons do not filter data. Only the viewport and layer switch do. */
export function bindVineyardViewport(map:MLMap, shown:boolean, onError:(failed:boolean)=>void) {
 let controller:AbortController | undefined;
 const update=()=>{
  controller?.abort();
  const source=map.getSource('us-vineyards') as GeoJSONSource | undefined;
  if(!source)return;
  if(!shown || map.getZoom()<9){source.setData(empty);onError(false);return;}
  const b=map.getBounds(),bbox=[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
  const request=new AbortController();controller=request;
  onError(false);
  fetch(`/api/us-vineyards?bbox=${bbox.join(',')}&zoom=${map.getZoom()}${map.getZoom()<12?'&area_estimates=1':''}`,{signal:request.signal})
   .then(response=>{if(!response.ok)throw new Error(String(response.status));return response.json() as Promise<FeatureCollection>;})
   .then(data=>{if(!request.signal.aborted)(map.getSource('us-vineyards') as GeoJSONSource | undefined)?.setData(data);})
   .catch(()=>{if(!request.signal.aborted){(map.getSource('us-vineyards') as GeoJSONSource | undefined)?.setData(empty);onError(true);}});
 };
 for(const event of (['moveend','resize','style.load'] as const))map.on(event,update);
 update();
 return ()=>{controller?.abort();for(const event of (['moveend','resize','style.load'] as const))map.off(event,update);};
}
