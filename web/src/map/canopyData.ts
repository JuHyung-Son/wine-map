export interface CanopyData {
  version: 1;
  gridSize: number;
  cellMeters: number;
  bounds: [number, number, number, number];
  // grid index, longitude, latitude, height above ground (metres)
  samples: [number, number, number, number][];
}

export function readCanopy(value: unknown): CanopyData {
  const d = value as CanopyData;
  if (!d || d.version !== 1 || d.gridSize !== 200 || d.cellMeters !== 5 || !Array.isArray(d.bounds) || d.bounds.length !== 4 ||
      !d.bounds.every(Number.isFinite) || d.bounds[0] >= d.bounds[2] || d.bounds[1] >= d.bounds[3] ||
      !Array.isArray(d.samples) || !d.samples.length || d.samples.length > d.gridSize ** 2) throw new Error("Invalid canopy grid");
  const seen = new Set<number>();
  for (const s of d.samples) {
    if (!Array.isArray(s) || s.length !== 4 || !s.every(Number.isFinite) || !Number.isInteger(s[0]) ||
        s[0] < 0 || s[0] >= d.gridSize ** 2 || seen.has(s[0]) || s[1] < d.bounds[0] || s[1] > d.bounds[2] ||
        s[2] < d.bounds[1] || s[2] > d.bounds[3] || s[3] < 3 || s[3] > 45) throw new Error("Invalid canopy sample");
    seen.add(s[0]);
  }
  return d;
}

/** No triangles across missing vegetation, buildings, or the edge of a row. */
export function canopyTriangles(d: CanopyData): number[] {
  const index = new Map(d.samples.map((s, i) => [s[0], i]));
  const triangles: number[] = [];
  for (const [cell, a] of index) {
    if (cell % d.gridSize === d.gridSize - 1) continue;
    const b = index.get(cell + 1), c = index.get(cell + d.gridSize), e = index.get(cell + d.gridSize + 1);
    if (b !== undefined && c !== undefined) triangles.push(a, b, c);
    if (b !== undefined && c !== undefined && e !== undefined) triangles.push(b, e, c);
  }
  return triangles;
}

export interface CanopyTile { id: string; bounds: CanopyData["bounds"]; samples: number }
export function readCanopyIndex(value: unknown): CanopyTile[] {
  if (!Array.isArray(value) || value.length > 1000) throw new Error("Invalid canopy index");
  const ids = new Set<string>();
  for (const t of value) {
    if (!t || !/^\d{4}-\d{4}$/.test(t.id) || ids.has(t.id) || !Number.isInteger(t.samples) || t.samples < 0 || t.samples > 40000 ||
        !Array.isArray(t.bounds) || t.bounds.length !== 4 || !t.bounds.every(Number.isFinite) || t.bounds[0] >= t.bounds[2] || t.bounds[1] >= t.bounds[3]) throw new Error("Invalid canopy index tile");
    ids.add(t.id);
  }
  return value;
}
export function visibleCanopy(tiles: CanopyTile[], box: CanopyData["bounds"], zoom: number, pitch: number): CanopyTile[] {
  if (zoom < 14 || pitch < 20) return [];
  return tiles.filter(t => t.samples > 0 && t.bounds[0] <= box[2] && t.bounds[2] >= box[0] && t.bounds[1] <= box[3] && t.bounds[3] >= box[1]);
}
