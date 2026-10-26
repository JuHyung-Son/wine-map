export interface Annotation { id: string; title: string; memo: string; position: [number, number] }
export const ANNOTATIONS_KEY = 'winegis.annotations.v1';
export function readAnnotations(value: unknown): Annotation[] | null {
  if (!Array.isArray(value) || value.length > 50) return null;
  const ids = new Set<string>();
  for (const p of value) {
    if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 80 || ids.has(p.id) ||
      typeof p.title !== 'string' || p.title.length > 80 ||
      typeof p.memo !== 'string' || p.memo.length > 2000 ||
      !Array.isArray(p.position) || p.position.length !== 2 || !p.position.every(Number.isFinite) ||
      Math.abs(p.position[0]) > 180 || Math.abs(p.position[1]) > 85) return null;
    ids.add(p.id);
  }
  return value.map(p => ({id:p.id,title:p.title,memo:p.memo,position:[p.position[0],p.position[1]] as [number,number]}));
}
export function personalAnnotations(): Annotation[] {
  try { return readAnnotations(JSON.parse(localStorage.getItem(ANNOTATIONS_KEY) ?? '[]')) ?? []; }
  catch { return []; }
}
