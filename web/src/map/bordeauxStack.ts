/** One appellation under a map click. Higher tier is the more specific zone. */
export interface BordeauxHit {
  id: string;
  tier: number;
  areaHa?: number;
}

/**
 * Appellations that contain one point, most specific first.
 * Duplicate tile fragments of the same id collapse to one row.
 * Equal tiers use the smaller published area, then the id.
 */
export function bordeauxStack(hits: readonly BordeauxHit[]): BordeauxHit[] {
  const unique = new Map<string, BordeauxHit>();
  for (const hit of hits) {
    if (!hit.id) continue;
    const prev = unique.get(hit.id);
    if (!prev || hit.tier > prev.tier || (hit.tier === prev.tier && (hit.areaHa ?? Infinity) < (prev.areaHa ?? Infinity))) {
      unique.set(hit.id, hit);
    }
  }
  return [...unique.values()].sort((a, b) =>
    b.tier - a.tier || (a.areaHa ?? Infinity) - (b.areaHa ?? Infinity) || a.id.localeCompare(b.id));
}
