import {afterEach,expect,it,vi} from 'vitest';
import type {Map as MLMap} from 'maplibre-gl';
import {bindVineyardViewport,vineyardViewportUrl} from './vineyardViewport';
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
 expect(fetcher.mock.calls[0][0]).toBe(vineyardViewportUrl([-122.5,38.4,-122.3,38.5],14));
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
 expect(fetcher.mock.calls[0][0]).toBe('/api/us-vineyards?bbox=-122.519532,38.272688,-122.167968,38.548166&zoom=11&area_estimates=1');dispose();
});

const parse=(url:string)=>new URL(url,'http://x').searchParams;
const box=(url:string)=>parse(url).get('bbox')!.split(',').map(Number);
it('shares one URL between nearby viewports and fractional zooms',()=>{
 const urls=[[0,14.02],[0.001,14.4],[-0.0013,14.97]].map(([d,zoom])=>vineyardViewportUrl([-122.405+d,38.44+d,-122.385+d,38.45+d],zoom));
 expect(new Set(urls).size).toBe(1);
 expect(parse(urls[0]).get('zoom')).toBe('14');
});
it('always covers the visible viewport without growing past one tile per side',()=>{
 for(const zoom of [9,11.99,12,13.5,16.2,20]) for(const lon of [-122.4123,-3.69,0.81,11.3]) for(const lat of [-37.5,0,38.44,45.2]){
  const cell=360/2**Math.floor(zoom),view=[lon,lat,lon+cell*1.3,lat+cell*0.6] as const;
  const [w,s,e,n]=box(vineyardViewportUrl(view,zoom));
  expect(w<=view[0]&&s<=view[1]&&e>=view[2]&&n>=view[3],`${zoom} ${view}`).toBe(true);
  expect(e-w).toBeLessThan(cell*3+1e-5);
  expect(n-s).toBeLessThan(cell*3);
 }
});
it('keeps the zoom 12 boundary of area estimates',()=>{
 expect(vineyardViewportUrl([1,41,2,42],11.99)).toMatch(/&zoom=11&area_estimates=1$/);
 expect(vineyardViewportUrl([1,41,2,42],12)).toMatch(/&zoom=12$/);
});
it('stays inside the range the server accepts at the edges of the world',()=>{
 for(const view of [[-181,-89,-179,89],[179.5,-1,181,1],[-200,-90,200,90]] as const){
  const [w,s,e,n]=box(vineyardViewportUrl(view,9));
  expect(w>=-180&&e<=180&&s>=-90&&n<=90&&w<e&&s<n,String(view)).toBe(true);
 }
});
