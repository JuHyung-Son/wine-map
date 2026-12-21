import type {Map as MLMap} from 'maplibre-gl';
import {scaleDistance} from './producerScale';

/** The metric scale rounds a 90 px distance below 1 km to 500 m or less. */
export function applyParcelVisibility(map:MLMap,enabled:boolean) {
 if(!map.getLayer('rh-outline'))return;
 const visibility=enabled && scaleDistance(map)<1000?'visible':'none';
 for(const id of ['rh-outline','rh-outline-casing']) if(map.getLayer(id) && map.getLayoutProperty(id,'visibility')!==visibility)
  map.setLayoutProperty(id,'visibility',visibility);
}
export function bindParcelScale(map:MLMap,enabled:boolean) {
 const apply=()=>applyParcelVisibility(map,enabled);
 map.on('move',apply);map.on('style.load',apply);apply();
 return ()=>{map.off('move',apply);map.off('style.load',apply);};
}
