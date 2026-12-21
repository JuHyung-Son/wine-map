import type { Map as MLMap } from "maplibre-gl";
import type { Profile } from "../api";
import type { BBox } from "../tree";

export function profileStats({points, length}: Profile) {
  if (points.length < 2 || !(length > 0)) return null;
  const first = points[0], last = points[points.length - 1];
  const span = last.d - first.d;
  if (!(span > 0)) return null;
  let lo = first.elev, hi = first.elev, gain = 0;
  for (let i = 1; i < points.length; i++) {
    const z = points[i].elev;
    lo = Math.min(lo, z);
    hi = Math.max(hi, z);
    gain += Math.max(0, z - points[i - 1].elev);
  }
  const grade = Math.atan(Math.abs(last.elev - first.elev) / span) * 180 / Math.PI;
  return {lo, hi, gain, grade, first: first.elev, last: last.elev};
}

type Position = [number, number];

// Regions without server-side parcel profiles can sample the displayed 3D DEM.
// Never present a partial or unavailable tile as a descent to sea level.
export function terrainProfile(map: MLMap, [a,b]: [Position, Position], bounds: BBox): Profile {
  const empty: Profile = {length: 0, points: [], segments: []};
  const terrain = map.getTerrain();
  if (!terrain) return empty;
  const [west, south, east, north] = bounds;
  if ([a,b].some(([x,y]) => x < west || x > east || y < south || y > north)) return empty;
  const radians = Math.PI / 180;
  const dx = (b[0] - a[0]) * Math.cos((a[1] + b[1]) * radians / 2);
  const length = 6371008.8 * radians * Math.hypot(dx, b[1] - a[1]);
  if (!(length > 0)) return empty;
  const points: Profile["points"] = [];
  const steps = Math.min(399, Math.ceil(length / 5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const lon = a[0] + (b[0] - a[0]) * t;
    const lat = a[1] + (b[1] - a[1]) * t;
    const z = map.queryTerrainElevation([lon, lat]);
    // MapLibre returns zero for missing DEM coverage, null for disabled terrain.
    if (!z || !Number.isFinite(z)) return empty;
    points.push({lon, lat, d: length * t, elev: z / (terrain.exaggeration ?? 1)});
  }
  return {length, points, segments: []};
}
