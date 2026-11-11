import { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { BBox } from "./tree";

export interface ChampagneCommune { id: string; name: string; status: "ready" | "unavailable"; count?: number; bbox?: BBox; plan_status: string }
export interface ChampagneIndex { cadastre_date: string; min_vine_share: number; communes: ChampagneCommune[]; boundaries: FeatureCollection<Polygon | MultiPolygon, {id: string; name: string}> }
export interface Parcel { id: string; name: string; commune: string; commune_name: string; lieux: string[]; area_ha: number; vine_share: number; precision_m: number[]; aoc_status: "unverified" }
export interface ChampagneLieu { id: string; name: string; commune: string; bbox: BBox }
type LieuAreas = FeatureCollection<Polygon | MultiPolygon, ChampagneLieu>;
export type ChampagneParcels = FeatureCollection<Polygon | MultiPolygon, Parcel> & { vegetation: FeatureCollection; lieux: FeatureCollection; lieu_areas?: LieuAreas; cadastre_date: string; vegetation_accessed: string };
async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
 const r = await fetch(url, { signal });
 if (!r.ok) throw new Error(String(r.status));
 return r.json() as Promise<T>;
}

export interface ParcelViewport { bbox: BBox; zoom: number }
export function visibleCommunes(communes: ChampagneCommune[], view: ParcelViewport | null): string[] {
 if (!view || view.zoom < 12) return [];
 const [w,s,e,n] = view.bbox;
 return communes.filter(c => c.status === "ready" && c.bbox && c.bbox[0] <= e && c.bbox[2] >= w && c.bbox[1] <= n && c.bbox[3] >= s).map(c=>c.id).sort();
}
export function useChampagne(pinnedCommune?: string) {
 const [index,setIndex] = useState<ChampagneIndex | null>(null);
 const [commune,setCommune] = useState("");
 const [viewport,setViewport] = useState<ParcelViewport | null>(null);
 const [details,setDetails] = useState<Record<string,ChampagneParcels>>({});
 const cache = useRef(new Map<string,ChampagneParcels>());
 const [status,setStatus] = useState<"idle" | "loading" | "error">("idle");
 const [attempt,setAttempt] = useState(0);
 useEffect(() => { get<ChampagneIndex>("/api/champagne").then(setIndex).catch(() => {}); },[]);
 const wanted = visibleCommunes(index?.communes ?? [], viewport);
 if (pinnedCommune && !wanted.includes(pinnedCommune)) wanted.push(pinnedCommune);
 const key = wanted.sort().join(",");
 useEffect(() => {
  const ids = key ? key.split(",") : [];
  const current: Record<string,ChampagneParcels> = {};
  for (const id of ids) {
   const cached = cache.current.get(id);
   if (cached) { current[id]=cached; cache.current.delete(id);cache.current.set(id,cached); }
  }
  setDetails(current);
  const pending=ids.filter(id=>!current[id]);
  if (!pending.length) { setStatus("idle");return; }
  const controller=new AbortController();
  setStatus("loading");
  let failed=false;
  const worker=async()=>{
   while(pending.length && !controller.signal.aborted) {
    const id=pending.shift()!;
    try {
     const d=await get<ChampagneParcels>(`/api/champagne/${id}`,controller.signal);
     if(controller.signal.aborted) return;
     cache.current.set(id,d);
     // Keep visible communes and the selected parcel; bound off-screen caching.
     for(const old of cache.current.keys()) {
      if(cache.current.size <= Math.max(24,ids.length)) break;
      if(!ids.includes(old)) cache.current.delete(old);
     }
     setDetails(previous=>({...previous,[id]:d}));
    } catch { if(!controller.signal.aborted) failed=true; }
   }
  };
  void Promise.all(Array.from({length:Math.min(4,pending.length)},worker)).then(()=>{
   if(!controller.signal.aborted) setStatus(failed?"error":"idle");
  });
  return ()=>controller.abort();
 },[key,attempt]);
 const data=useMemo(()=>{
  const sets=Object.values(details);
  if(!sets.length) return null;
  const vegetation=new Map();
  for(const d of sets) for(const f of d.vegetation.features)
   vegetation.set(f.properties?.cleabs ?? f.id ?? JSON.stringify(f.geometry),f);
  return {...sets[0],features:sets.flatMap(d=>d.features),vegetation:{type:"FeatureCollection" as const,features:[...vegetation.values()]},lieux:{type:"FeatureCollection" as const,features:sets.flatMap(d=>d.lieux.features)},lieu_areas:{type:"FeatureCollection" as const,features:sets.flatMap(d=>d.lieu_areas?.features ?? [])}};
 },[details]);
 return {index,commune,setCommune,setViewport,data,details,status,retry:()=>setAttempt(n=>n+1)};
}
