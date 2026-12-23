import type { FeatureKind } from "./MapView";
import { translate } from "../locale";
import { ORIGIN_CATALOG, ORIGINS, type OriginBoundary } from "../origins";
import { REGION_LIST } from "../regions";
import { FRANCE_OVERVIEW_END } from "./franceLayers";

export interface MapFeature {
  layer: { id: string };
  properties: { [key: string]: any } | null;
}

export interface MapHit {
  kind: "climat" | FeatureKind;
  id: string;
  name: string;
}

export interface HitQuery {
  geoLayers: readonly string[];
  municipalLayers: readonly string[];
  regionLayers: readonly string[];
  zoom: number;
  entryName: (id: string) => string | undefined;
  placeName: (id: string) => string | undefined;
}

function props(f: MapFeature): { [key: string]: any } {
  return f.properties ?? {};
}

// Smallest drawn zone wins. A grand cru breaks an area tie, then the id.
function franceHit(feats: readonly MapFeature[], zoom: number): MapHit | null {
  const france = feats.filter(f => f.layer.id === "france-fill").sort((a, b) =>
    Number(props(a).area ?? Infinity) - Number(props(b).area ?? Infinity)
    || Number(!!props(b).grand_cru) - Number(!!props(a).grand_cru)
    || String(props(a).id).localeCompare(String(props(b).id)))[0];
  if (!france) return null;
  const p = props(france);
  if (zoom >= FRANCE_OVERVIEW_END) return { kind: "fr", id: String(p.id), name: String(p.name) };
  const region = REGION_LIST.find(r => r.id === p.region);
  return region ? { kind: "region", id: region.id, name: region.name } : null;
}

const UNITS = new Map(ORIGIN_CATALOG.units.map(u => [u.id, u]));
const extent = (b?: OriginBoundary | null) => b?.bbox ? (b.bbox[2] - b.bbox[0]) * (b.bbox[3] - b.bbox[1]) : Infinity;

/** Another origin that is drawn inside a wide unit, such as Brunello di Montalcino in Chianti Colli Senesi. */
function originInside(feats: readonly MapFeature[], unitId: string): MapHit | null {
  const unit = UNITS.get(unitId);
  let size = extent(unit?.boundary), inside: MapFeature | undefined;
  if (!unit || size === Infinity) return null;
  for (const f of feats) {
    const id = props(f).origin_id;
    if (!f.layer.id.endsWith("-boundary-fill") || !id || id === unit.origin_id) continue;
    const own = extent(ORIGINS[id]?.boundary);
    if (own < size) { size = own; inside = f; }
  }
  return inside ? { kind: "origin", id: props(inside).origin_id, name: props(inside).name } : null;
}

const AVA_LABEL_LAYERS = ["ava-parent-label", "ava-selected-label", "ava-label"] as const;

/** The AVA name under the pointer, preferring a containing parent's label. */
export function avaLabelHit(feats: readonly MapFeature[]): MapHit | null {
  for (const layer of AVA_LABEL_LAYERS) {
    const feature = feats.find(f => f.layer.id === layer);
    if (!feature) continue;
    const p = props(feature);
    if (p.id == null || p.id === "") continue;
    return { kind: "ava", id: String(p.id), name: String(p.name ?? "") };
  }
  return null;
}

/**
 * Feature under a map click or hover.
 * A reference geography fill such as the Languedoc-Roussillon basin covers
 * whole departments and is transparent. A France AOC on the same point is
 * the feature to open. The basin label, and the basin fill where no AOC is
 * drawn, stay selectable.
 */
export function chooseMapHit(feats: readonly MapFeature[], q: HitQuery): MapHit | null {
  const rank = (feature: MapFeature) => (props(feature).s as number) ?? 0;
  const top = (layer: string) => {
    let best: MapFeature | undefined;
    for (const f of feats) if (f.layer.id === layer && (!best || rank(f) > rank(best))) best = f;
    return best;
  };
  // château over lieu-dit over appellation; a lieu-dit named like an INAO
  // climat selects the climat
  const origin = top("region-origin-label");
  if (origin) return { kind: "region", id: String(props(origin).regionId), name: String(props(origin).name) };
  // A denomination label can sit on top of one of its subzones.
  for (const layer of q.regionLayers) {
    if (!layer.endsWith("-boundary-label")) continue;
    const f = top(layer);
    if (f && props(f).origin_id) return { kind: "origin", id: props(f).origin_id, name: props(f).name };
  }
  const franceCru = top("france-cru-overview-label");
  if (franceCru) return { kind: "fr", id: String(props(franceCru).id), name: String(props(franceCru).name) };
  const franceRegion = top("france-overview-label");
  if (franceRegion) return { kind: "region", id: String(props(franceRegion).region), name: String(props(franceRegion).name) };
  const label = top("cp-lieu-label");
  const dm = top("domaine-dot");
  // A registered cellar pin sits on top of the commune/lieu polygons.
  if (dm && props(dm).registration) return { kind: "producer", id: props(dm).id as string, name: props(dm).name as string };
  if (label) return { kind: props(label).bbox ? "champagne-lieu" : "parcel", id: String(props(label).bbox ? props(label).id : props(label).parcel_id), name: String(props(label).name) };
  const district = top("cp-district-label");
  if (district) return { kind: "district", id: props(district).id as string, name: props(district).name as string };
  const cp = top("cp-parcel-hit");
  if (cp) return { kind: "parcel", id: props(cp).id as string, name: props(cp).display_name as string };
  const cc = top("cp-commune");
  const lieu = top("cp-lieu-fill");
  if (lieu) return { kind: "champagne-lieu", id: String(props(lieu).id), name: String(props(lieu).name) };
  const cru = top("cp-cru-label") ?? top("cp-cru-fill");
  if (cru) return { kind: "champagne-cru", id: String(props(cru).id), name: String(props(cru).name) };
  if (cc) return { kind: "commune", id: props(cc).id as string, name: props(cc).name as string };
  if (dm) return { kind: "producer", id: props(dm).id as string, name: props(dm).name as string };
  const franceLabel = top("france-label");
  if (franceLabel) return { kind: "fr", id: String(props(franceLabel).id), name: String(props(franceLabel).name) };
  const ch = top("chateau-dot");
  if (ch) return { kind: "chateau", id: props(ch).id as string, name: props(ch).name as string };
  const ld = top("ld-hit");
  if (ld && props(ld).c === 0) return { kind: "lieudit", id: props(ld).id as string, name: `${props(ld).n as string} · 리외디` };
  const aoc = top("aoc-fill");
  if (aoc) {
    const id = props(aoc).id as string;
    return { kind: "climat", id, name: q.entryName(id) ?? id };
  }
  const rld = top("rh-ld-hit");
  if (rld) return { kind: "rh", id: props(rld).id as string, name: `${props(rld).n as string} · 리외디` };
  const rh = top("rh-fill");
  if (rh) { const id = props(rh).id as string; return { kind: "rh", id, name: q.placeName(id) ?? id }; }
  const classified = top("priorat-classified-label") ?? top("priorat-classified-fill") ?? top("priorat-classified-outline");
  if (classified) return { kind: "priorat", id: props(classified).id as string, name: props(classified).name as string };
  const paratgeLabel = top("priorat-paratge-label");
  if (paratgeLabel) return { kind: "priorat", id: props(paratgeLabel).id as string, name: props(paratgeLabel).name as string };
  // A visible geographical label wins over underlying vineyard fills;
  // unlabeled area clicks still prefer the more detailed vineyard.
  for (const layer of q.geoLayers) {
    if (!layer.endsWith("-geography-label")) continue;
    const f = top(layer);
    if (f) return { kind: "origin-unit", id: String(props(f).id), name: String(props(f).name) };
  }
  const terroir = feats.find(f => f.layer.id.includes("-terroir-"));
  if (terroir) return { kind: "terroir", id: String(props(terroir).id), name: String(props(terroir).name) };
  const vineyard = top("vineyard-dot") ?? top("vineyard-label") ?? top("vineyard-fill");
  if (vineyard) return { kind: "vineyard", id: (props(vineyard).catalog_id ?? props(vineyard).id) as string, name: ((props(vineyard).catalog_name ?? props(vineyard).name) as string) || translate("포도밭 구역") };
  const france = franceHit(feats, q.zoom);
  // The smallest unit is the one on top, such as a Vigna inside a UGA.
  const size = (f: MapFeature) => extent(UNITS.get(String(props(f).id))?.boundary);
  const units = q.geoLayers.flatMap(layer => top(layer) ?? []).sort((a, b) => size(a) < size(b) ? -1 : size(a) > size(b) ? 1 : 0);
  for (const f of units) {
    const layer = f.layer.id;
    // The basin interior is a hit target, but it must not cover an AOC.
    if (layer.endsWith("-geography-fill") && france) continue;
    const inside = layer.endsWith("-geography-fill") && originInside(feats, String(props(f).id));
    if (inside) return inside;
    return { kind: "origin-unit", id: String(props(f).id), name: String(props(f).name) };
  }
  const priorat = top("priorat-paratge-fill") ?? top("priorat-fill");
  if (priorat) return { kind: "priorat", id: props(priorat).id as string, name: props(priorat).name as string };
  // A parent name sits above the leaf underneath it. The label is the way to open that parent.
  const avaLabel = avaLabelHit(feats);
  if (avaLabel) return avaLabel;
  const ava = top("ava-fill");
  if (ava) return { kind: "ava", id: props(ava).id as string, name: props(ava).name as string };
  for (const layer of q.municipalLayers) {
    const f = top(layer);
    if (f) return { kind: "municipality", id: JSON.stringify([layer.split("-municipal-boundary-")[0], String(props(f).name)]), name: String(props(f).name) };
  }
  for (const id of q.regionLayers) {
    const f = top(id);
    if (!id.endsWith("-boundary-fill")) continue;
    if (f && props(f).origin_id) return { kind: "origin", id: props(f).origin_id, name: props(f).name };
    if (f) return { kind: "region", id: id.replace("-boundary-fill", ""), name: String(props(f).D_DO ?? props(f).name ?? "") };
  }
  // A regional appellation is only an outline hit. The communal fill still wins
  // when both contain the point; the panel lists the rest of the stack.
  const bxLayers = new Set(["bx-fill", "bx-parent-hit"]);
  let bx: MapFeature | undefined;
  for (const f of feats) if (bxLayers.has(f.layer.id) && (!bx || rank(f) > rank(bx))) bx = f;
  if (bx) {
    const id = props(bx).id as string;
    return { kind: "bx", id, name: q.placeName(id) ?? id };
  }
  if (france) return france;
  return null;
}
