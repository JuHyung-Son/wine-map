import {expect,it,vi} from 'vitest';
import type {Map as MLMap} from 'maplibre-gl';
import {applyParcelVisibility} from './parcelScale';

it('shows Rhône parcel strokes only at a displayed scale of 500 m or closer',()=>{
 for(const [distance,enabled,visible] of [[999,true,true],[1000,true,false],[3000,true,false],[500,false,false]] as const){
  const map={
   getContainer:()=>({clientWidth:1440,clientHeight:900}),
   unproject:()=>({distanceTo:()=>distance}),
   getLayer:()=>true,getLayoutProperty:()=>undefined,setLayoutProperty:vi.fn(),
  } as unknown as MLMap;
  applyParcelVisibility(map,enabled);
  for(const id of ['rh-outline','rh-outline-casing']) expect(map.setLayoutProperty).toHaveBeenCalledWith(id,'visibility',visible?'visible':'none');
 }
});
