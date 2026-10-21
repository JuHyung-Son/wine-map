import {afterEach,expect,it,vi} from 'vitest';
import type {Map as MLMap} from 'maplibre-gl';
import {bindVineyardViewport} from './vineyardViewport';
const empty={type:'FeatureCollection',features:[]};
afterEach(()=>vi.unstubAllGlobals());
function fixture(zoom=14){
 const events=new Map<string,()=>void>();
 const source={setData:vi.fn()};
 const map={getZoom:()=>zoom,getBounds:()=>({getWest:()=>-122.5,getSouth:()=>38.4,getEast:()=>-122.3,getNorth:()=>38.5}),getSource:()=>source,
 on:(event:string,listener:()=>void)=>events.set(event,listener),off:(event:string)=>events.delete(event)} as unknown as MLMap;
 return {map,source,events};
}
it('loads by geographic viewport, not selected region, and reloads after style changes',async()=>{
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>empty});vi.stubGlobal('fetch',fetcher);
 const {map,source,events}=fixture();const dispose=bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(source.setData).toHaveBeenCalledWith(empty));
 expect(fetcher.mock.calls[0][0]).toBe('/api/us-vineyards?bbox=-122.5,38.4,-122.3,38.5&zoom=14');
 events.get('style.load')!();expect(fetcher).toHaveBeenCalledTimes(2);
 events.get('moveend')!();expect(fetcher).toHaveBeenCalledTimes(3);
 const signal=fetcher.mock.calls[2][1].signal;
 dispose();expect(signal.aborted).toBe(true);expect(events.size).toBe(0);
});
it('does not request geometry below zoom 9 or when the layer is hidden',()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 for(const [zoom,shown] of [[8,true],[15,false]] as const){
  const {map,source}=fixture(zoom);const dispose=bindVineyardViewport(map,shown,vi.fn());
  expect(fetcher).not.toHaveBeenCalled();expect(source.setData).toHaveBeenCalledWith(empty);dispose();
 }
});
it('surfaces a load failure instead of silently showing no vineyards',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,status:500}));
 const {map,source}=fixture();const error=vi.fn();const dispose=bindVineyardViewport(map,true,error);
 await vi.waitFor(()=>expect(error).toHaveBeenLastCalledWith(true));
 expect(source.setData).toHaveBeenCalledWith(empty);dispose();
});

it('requests only candidate points below zoom 12, not heavy field polygons',async()=>{
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>empty});vi.stubGlobal('fetch',fetcher);
 const {map,source}=fixture(11);const dispose=bindVineyardViewport(map,true,vi.fn());
 await vi.waitFor(()=>expect(source.setData).toHaveBeenCalledWith(empty));
 expect(fetcher.mock.calls[0][0]).toBe('/api/us-vineyards?bbox=-122.5,38.4,-122.3,38.5&zoom=11&area_estimates=1');dispose();
});
