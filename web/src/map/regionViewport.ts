import { REGION_LIST, REGIONS, type RegionId } from "../regions";
import type { BBox } from "../tree";

// Camera extents guide navigation only, not the classification of places.
export function viewportRegion(current: RegionId, { lng, lat }: { lng: number; lat: number }, zoom: number) {
  if (zoom < 7) return;
  const scale = Math.cos(lat * Math.PI / 180);
  const distance = ([w, s, e, n]: BBox) =>
    Math.hypot(Math.max(w - lng, 0, lng - e) * scale, Math.max(s - lat, 0, lat - n));
  if (distance(REGIONS[current].box) === 0) return current;

  let nearest: RegionId | undefined;
  let best = 0.025; // About 2.8 km. Prefer the current region in a gap on a tie.
  for (const { id, box } of REGION_LIST) {
    const d = distance(box);
    if (d < best || (d === best && id === current)) {
      nearest = id;
      best = d;
    }
  }
  return nearest;
}
