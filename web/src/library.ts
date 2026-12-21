export const ITEM_KINDS = ["vineyard", "rh", "priorat", "climat", "ava", "lieudit", "bx", "fr", "chateau", "producer", "wine"] as const;
export type ItemKind = typeof ITEM_KINDS[number];
export interface LibraryItem { kind: ItemKind; id: string; name: string }
export interface Library { saved: LibraryItem[]; recent: LibraryItem[] }
export interface Camera { center: [number, number]; zoom: number; bearing: number; pitch: number }
export const LIBRARY_KEY = "winegis.library.v1";
export const sameItem = (a: Pick<LibraryItem, "kind" | "id">, b: Pick<LibraryItem, "kind" | "id">) => a.kind === b.kind && a.id === b.id;
const validKind = (v: unknown): v is ItemKind => ITEM_KINDS.includes(v as ItemKind);
const validItem = (v: unknown): v is LibraryItem => {
  const x = v as LibraryItem | null;
  return !!x && validKind(x.kind) && typeof x.id === "string" && x.id.length > 0 && typeof x.name === "string" && x.name.length > 0;
};
export function readLibrary(raw: string | null): Library {
  try {
    const x = JSON.parse(raw ?? "{}");
    const list = (v: unknown): LibraryItem[] => Array.isArray(v) ? v.filter(validItem).filter((x, i, a) => a.findIndex(y => sameItem(x, y)) === i) : [];
    return { saved: list(x.saved), recent: list(x.recent).slice(0, 30) };
  } catch { return { saved: [], recent: [] }; }
}
export function visit(list: LibraryItem[], item: LibraryItem) {
  return [item, ...list.filter(x => !sameItem(x, item))].slice(0, 30);
}
export function toggleSaved(list: LibraryItem[], item: LibraryItem) {
  return list.some(x => sameItem(x, item)) ? list.filter(x => !sameItem(x, item)) : [item, ...list];
}
export function readCamera(view: string | null): Camera | undefined {
  const parts = view?.split(",") ?? [];
  const v = parts.map(Number);
  return parts.length === 5 && parts.every(x => x.trim() !== "") && v.every(Number.isFinite) &&
    v[0] >= -180 && v[0] <= 180 && v[1] >= -85 && v[1] <= 85 && v[2] >= 7 && v[2] <= 18 && Math.abs(v[3]) <= 360 && v[4] >= 0 && v[4] <= 75
    ? { center: [v[0], v[1]] as [number, number], zoom: v[2], bearing: v[3], pitch: v[4] } : undefined;
}
export function readShare(search: string): { item: Pick<LibraryItem, "kind" | "id">; camera?: Camera; terrain: boolean } | null {
  const q = new URLSearchParams(search), kind = q.get("kind"), id = q.get("id");
  if (!validKind(kind) || !id || id.length > 300) return null;
  const camera = readCamera(q.get("view"));
  return { item: { kind, id }, camera, terrain: q.get("terrain") === "1" };
}
export function shareURL(origin: string, item: LibraryItem | null, lang: string, camera?: Camera, terrain = false) {
  const url = new URL("/", origin);
  url.searchParams.set("lang", lang);
  if (item) { url.searchParams.set("kind", item.kind); url.searchParams.set("id", item.id); }
  if (camera) url.searchParams.set("view", [...camera.center, camera.zoom, camera.bearing, camera.pitch].map(x => Number(x.toFixed(6))).join(","));
  if (terrain) url.searchParams.set("terrain", "1");
  return url.href;
}
