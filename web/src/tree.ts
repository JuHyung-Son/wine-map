import type { FeatureCollection, Point } from "geojson";
import type { Entry, Grade } from "./api";
import { REGION_ORDER } from "./grades";

export interface VillageNode {
  name: string;
  /** the village appellation itself, when present */
  entry?: Entry;
  grands: Entry[];
  premiers: Entry[];
  /** whole premier cru area of the village (unnamed aggregate) */
  premierArea?: Entry;
  lat: number;
}

export interface RegionNode {
  id: string;
  name: string;
  villages: VillageNode[];
  /** regional appellations and denominations of the region */
  regional: Entry[];
}

const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name, "fr");

/**
 * Builds the navigation tree: region → village (north to south) → grand
 * crus, premier cru climats. Grand cru sub-climats (Corton Les Bressandes…)
 * are reached through their parent and are not listed separately.
 */
export function buildTree(entries: Entry[], regionNames: Record<string, string>): RegionNode[] {
  const regions = new Map<string, RegionNode>();
  const region = (id: string) => {
    let r = regions.get(id);
    if (!r) {
      r = { id, name: regionNames[id] ?? id, villages: [], regional: [] };
      regions.set(id, r);
    }
    return r;
  };
  const villages = new Map<string, VillageNode>();
  const village = (e: Entry) => {
    let v = villages.get(e.village);
    if (!v) {
      v = { name: e.village, grands: [], premiers: [], lat: e.center[1] };
      villages.set(e.village, v);
      region(e.region).villages.push(v);
    }
    return v;
  };
  for (const e of entries) {
    if (!e.drawn) continue;
    switch (e.grade as Grade) {
      case "regional":
        region(e.region).regional.push(e);
        break;
      case "village":
        if (e.kind === "app") {
          const v = village(e);
          v.entry = e;
          v.lat = e.center[1];
        }
        break;
      case "grand":
        if (e.kind === "app") village(e).grands.push(e);
        break;
      case "premier":
        if (e.kind === "aggregate") village(e).premierArea = e;
        else village(e).premiers.push(e);
        break;
    }
  }
  const out = [...regions.values()];
  for (const r of out) {
    r.villages.sort((a, b) => b.lat - a.lat);
    r.regional.sort(byName);
    for (const v of r.villages) {
      v.grands.sort(byName);
      v.premiers.sort(byName);
    }
  }
  out.sort((a, b) => REGION_ORDER.indexOf(a.id) - REGION_ORDER.indexOf(b.id));
  return out;
}

export type BBox = [number, number, number, number];

/**
 * Extent of each sub-region over its village-level and higher appellations
 * (the wide regional "bourgogne" group is skipped).
 */
export function regionBoxes(entries: Entry[]): Map<string, BBox> {
  const boxes = new Map<string, BBox>();
  for (const e of entries) {
    if (!e.drawn || e.grade === "regional" || e.region === "bourgogne" || e.kind !== "app") continue;
    const b = boxes.get(e.region);
    boxes.set(
      e.region,
      b
        ? [Math.min(b[0], e.bbox[0]), Math.min(b[1], e.bbox[1]), Math.max(b[2], e.bbox[2]), Math.max(b[3], e.bbox[3])]
        : [...e.bbox],
    );
  }
  return boxes;
}

/** One label point per sub-region, at the centre of its extent. */
export function regionLabels(entries: Entry[], regionNames: Record<string, string>): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: [...regionBoxes(entries).entries()].map(([id, b]) => ({
      type: "Feature",
      properties: { id, name: regionNames[id] ?? id },
      geometry: { type: "Point", coordinates: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] },
    })),
  };
}

/**
 * Named climats (premier cru and up) whose extent touches this one's,
 * nearest first. Extents, not shapes: good enough for "next door".
 */
export function neighbours(of: Entry, entries: Iterable<Entry>, limit = 8): Entry[] {
  const pad = 0.0015; // ~150 m
  const [w, s, e, n] = of.bbox;
  const out: [number, Entry][] = [];
  for (const x of entries) {
    if (x.id === of.id || x.id === of.parent || x.parent === of.id || !x.drawn) continue;
    if (x.kind === "aggregate" || (x.grade !== "grand" && x.grade !== "premier")) continue;
    const [xw, xs, xe, xn] = x.bbox;
    if (xw > e + pad || xe < w - pad || xs > n + pad || xn < s - pad) continue;
    const d = Math.hypot((x.center[0] - of.center[0]) * Math.cos((of.center[1] * Math.PI) / 180), x.center[1] - of.center[1]);
    out.push([d, x]);
  }
  return out
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, x]) => x);
}
