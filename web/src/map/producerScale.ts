import type {Map as MLMap} from 'maplibre-gl';

export const metricScale = {unit: "metric", maxWidth: 90} as const;
export const producerLayers=['domaine-dot','domaine-label','domaine-registration','chateau-dot','chateau-label'];
/** Same centre-of-screen 90 px measurement as the metric scale control. */
export function scaleDistance(map:MLMap):number {
 const {clientWidth:w,clientHeight:h}=map.getContainer();
 const left=map.unproject([w/2-metricScale.maxWidth/2,h/2]),right=map.unproject([w/2+metricScale.maxWidth/2,h/2]);
 return left.distanceTo(right);
}
export function producerScaleVisible(map:MLMap):boolean {
 return scaleDistance(map)<2000;
}
export function applyProducerVisibility(map:MLMap,enabled:boolean) {
 const ids=producerLayers.filter(id=>map.getLayer(id));
 if(!ids.length)return;
 const visibility=enabled && producerScaleVisible(map)?'visible':'none';
 for(const id of ids)if( map.getLayoutProperty(id,'visibility')!==visibility)
  map.setLayoutProperty(id,'visibility',visibility);
}
export function bindProducerScale(map:MLMap,enabled:boolean) {
 const apply=()=>applyProducerVisibility(map,enabled);
 map.on('move',apply);map.on('style.load',apply);apply();
 return ()=>{map.off('move',apply);map.off('style.load',apply);};
}
