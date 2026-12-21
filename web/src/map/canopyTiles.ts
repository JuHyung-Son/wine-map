import { forestFilter } from "./extraLayers";
import type { Map as MLMap } from "maplibre-gl";
import { canopyLayer, CANOPY_ID } from "./canopy";
import { readCanopy, readCanopyIndex, visibleCanopy, type CanopyData, type CanopyTile } from "./canopyData";

type Status = "loading" | "ready" | "error";
/** Own only visible grids: pan away, disable or change region to release CPU/GPU data. */
export function attachCanopy(map: MLMap, url: string, status: (value: Status) => void): () => void {
  const indexRequest = new AbortController();
  let tiles: CanopyTile[] = [], disposed = false;
  const active = new Map<string, { request: AbortController; data?: CanopyData; failed?: boolean }>();
  const report = () => status([...active.values()].some(t => t.failed) ? "error" : [...active.values()].some(t => !t.data) ? "loading" : "ready");
  const remove = (id: string) => { if (map.getLayer(id)) map.removeLayer(id); };
  // Only suppress woodland polygons touching grids that actually loaded.
  // Keep the fallback on fetch failure; never refilter on an unchanged idle event.
  let mask = "";
  const maskForest = () => {
    if (!map.getLayer("forest-3d")) return;
    const grids = [...active].filter(([id, tile]) => tile.data && map.getLayer(id));
    const key = grids.map(([id]) => id).join(",");
    if (key === mask) return;
    const coordinates = grids.map(([, tile]) => {
      const [w,s,e,n] = tile.data!.bounds;
      return [[[w,s],[e,s],[e,n],[w,n],[w,s]]];
    });
    map.setFilter("forest-3d", forestFilter(coordinates));
    mask = key;
  };
  const sync = () => {
    if (disposed || !map.isStyleLoaded()) return;
    const b = map.getBounds();
    const wanted = visibleCanopy(tiles, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], map.getZoom(), map.getPitch());
    const ids = new Set(wanted.map(t => `${CANOPY_ID}-${t.id}`));
    for (const [id,t] of active) if (!ids.has(id)) { t.request.abort(); remove(id); active.delete(id); }
    for (const tile of wanted) {
      const id = `${CANOPY_ID}-${tile.id}`;
      const existing = active.get(id);
      if (existing) {
        if (existing.data && !map.getLayer(id)) map.addLayer(canopyLayer(existing.data,id),map.getLayer("bati-3d") ? "bati-3d" : undefined);
        continue;
      }
      const item: { request: AbortController; data?: CanopyData; failed?: boolean } = {request:new AbortController()};
      active.set(id,item);
      fetch(new URL(`${tile.id}.json`,new URL(url,location.href)),{signal:item.request.signal})
        .then(r=>{if(!r.ok) throw new Error("Canopy tile unavailable");return r.json();}).then(readCanopy)
        .then(data=>{
          if (disposed || item.request.signal.aborted) return;
          if (data.samples.length !== tile.samples || data.bounds.some((v,i)=>v!==tile.bounds[i])) throw new Error("Canopy tile mismatch");
          item.data=data; sync(); report();
        }).catch(()=>{if(!disposed && !item.request.signal.aborted) {item.failed=true;report();}});
    }
    maskForest();
    report();
  };
  const reload = () => { mask = ""; sync(); };
  status("loading");
  fetch(url,{signal:indexRequest.signal}).then(r=>{if(!r.ok) throw new Error("Canopy index unavailable");return r.json();}).then(readCanopyIndex)
    .then(data=>{if(!disposed){tiles=data;map.on("moveend",sync);map.on("style.load",reload);map.on("idle",sync);sync();}})
    .catch(()=>{if(!disposed) status("error");});
  return () => {
    disposed=true;indexRequest.abort();
    map.off("moveend",sync);map.off("style.load",reload);map.off("idle",sync);
    for (const [id,t] of active) {t.request.abort();remove(id);}
    active.clear();tiles=[];maskForest();
  };
}
