import { expect, it, vi } from "vitest";
import type { Map as MLMap } from "maplibre-gl";
vi.mock("./canopy",()=>({CANOPY_ID:"lidar-canopy",canopyLayer:(_data:unknown,id:string)=>({id})}));
import { attachCanopy } from "./canopyTiles";

it("loads only intersecting grids, releases old layers and aborts on detach", async () => {
  vi.stubGlobal("location",{href:"http://localhost/"});
  const listeners = new Map<string,Set<()=>void>>(), layers=new Set<string>();
  let west=4;
  const map={
    isStyleLoaded:()=>true,getZoom:()=>15,getPitch:()=>55,
    getBounds:()=>({getWest:()=>west,getEast:()=>west+.4,getSouth:()=>47,getNorth:()=>47.4}),
    getLayer:(id:string)=>layers.has(id),addLayer:({id}:{id:string})=>layers.add(id),removeLayer:(id:string)=>layers.delete(id),
    on:(event:string,fn:()=>void)=>{if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event)!.add(fn);},
    off:(event:string,fn:()=>void)=>listeners.get(event)?.delete(fn),
  };
  const tiles=[{id:"0001-0001",bounds:[4,47,4.5,47.5],samples:1},{id:"0002-0001",bounds:[5,47,5.5,47.5],samples:1}];
  const fetcher=vi.fn(async(url: string|URL)=>({ok:true,json:async()=>String(url).endsWith('index.json')?tiles:{version:1,gridSize:200,cellMeters:5,bounds:tiles.find(t=>String(url).includes(t.id))!.bounds,samples:[[0,west+.1,47.1,10]]}}));
  vi.stubGlobal("fetch",fetcher);
  const status=vi.fn(),stop=attachCanopy(map as unknown as MLMap,"/api/canopy/index.json",status);
  await vi.waitFor(()=>expect(layers.has("lidar-canopy-0001-0001")).toBe(true));
  expect(fetcher).toHaveBeenCalledTimes(2);
  listeners.get("idle")!.forEach(fn=>fn());
  west=5;listeners.get("moveend")!.forEach(fn=>fn());
  await vi.waitFor(()=>expect(layers.has("lidar-canopy-0002-0001")).toBe(true));
  expect(layers.has("lidar-canopy-0001-0001")).toBe(false);
  stop();expect(layers.size).toBe(0);
  expect([...listeners.values()].every(s=>s.size===0)).toBe(true);
  vi.unstubAllGlobals();
});
