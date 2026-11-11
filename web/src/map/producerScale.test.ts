import {expect,it,vi} from 'vitest';
import type {Map as MLMap} from 'maplibre-gl';
import {applyProducerVisibility,producerScaleVisible} from './producerScale';
function fixture(distance:number) {
 const map={
  getContainer:()=>({clientWidth:1440,clientHeight:900}),
  unproject:vi.fn(()=>({distanceTo:()=>distance})),
  getLayer:()=>true,getLayoutProperty:()=>undefined,setLayoutProperty:vi.fn(),
 } as unknown as MLMap;
 return map;
}
it('uses the same 90 px metric scale as the UI and hides producers beyond 1 km',()=>{
 for(const [metres,visible] of [[999,true],[1999,true],[2000,false],[3999,false]] as const){
  const map=fixture(metres);expect(producerScaleVisible(map)).toBe(visible);
  expect(map.unproject).toHaveBeenCalledWith([675,450]);expect(map.unproject).toHaveBeenCalledWith([765,450]);
  applyProducerVisibility(map,true);
  expect(map.setLayoutProperty).toHaveBeenCalledTimes(5);
  expect(map.setLayoutProperty).toHaveBeenCalledWith('domaine-dot','visibility',visible?'visible':'none');
  expect(map.setLayoutProperty).toHaveBeenCalledWith('domaine-registration','visibility',visible?'visible':'none');
  expect(map.setLayoutProperty).not.toHaveBeenCalledWith('pick-point',expect.anything(),expect.anything());
 }
});
it('respects the global producer switch even at a close scale',()=>{
 const map=fixture(200);applyProducerVisibility(map,false);
 expect(map.setLayoutProperty).toHaveBeenCalledWith('chateau-dot','visibility','none');
});
