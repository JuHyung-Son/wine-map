/**
 * Slope and aspect tiles, ported from internal/server/terrain.go (renderAnalysis) with
 * internal/dem and internal/l93. Like the Go server they come from the 5 m Lambert-93 grid
 * (dem/<tx>_<ty>.bin), not from the terrain PMTiles: those are resampled to Web Mercator, which
 * moves pixels across the class limits.
 */
import { encodePNG } from "./terrarium";

export type Analysis = "slope" | "aspect";

/** Metres per cell, cells per side of a .bin, and the value of a missing cell (internal/dem). */
const CELL = 5;
const SIDE = 1000;
const NO_DATA = -32768;
const BIN_BYTES = SIDE * SIDE * 2;
/** Parallel reads: the runtime's connection limit, and 12 MB at most where a z10 tile covers some 50 files. */
const READS = 6;
const GRID_TTL_MS = 300_000;

type RGBA = [number, number, number, number];
const CLEAR: RGBA = [0, 0, 0, 0];
/** Upper limit in degrees (exclusive) and colour; the last class has no limit. */
const SLOPE_RAMP: [number, RGBA][] = [
  [2, CLEAR],
  [5, [255, 237, 160, 170]],
  [10, [254, 178, 76, 190]],
  [15, [240, 59, 32, 200]],
  [25, [165, 15, 21, 210]],
  [Infinity, [84, 39, 143, 215]],
];
/** Eight sectors clockwise from north. */
const ASPECT_COLORS: RGBA[] = [
  [59, 111, 182, 190], [79, 163, 199, 190], [242, 193, 78, 200], [240, 138, 60, 200],
  [217, 83, 79, 190], [176, 90, 167, 190], [106, 90, 205, 190], [74, 111, 165, 190],
];

export class GridNotFound extends Error {}

/** One number per .bin; |ty| stays far below 5e5 for every Web Mercator tile. */
const fileId = (tx: number, ty: number) => tx * 1e6 + ty;

/**
 * The files of each grid, kept while the isolate lives (Go: dem.Open lists them at startup). Under current/ the
 * grid's revision (revisions.ts) is part of the entry, so a new revision lists the files again at once.
 */
const grids = new Map<string, { files: Set<number>; expires: number; revision: string }>();

/** Lists `<prefix><tx>_<ty>.bin`. Files of another size are ignored, as in dem.ReadTile. */
export async function openGrid(bucket: R2Bucket, prefix: string, revision = ""): Promise<Set<number>> {
  const known = grids.get(prefix);
  if (known && known.revision === revision && known.expires > Date.now()) return known.files;
  const files = new Set<number>();
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor });
    for (const { key, size } of page.objects) {
      const m = key.slice(prefix.length).match(/^(-?\d+)_(-?\d+)\.bin$/);
      if (m && size === BIN_BYTES) files.add(fileId(Number(m[1]), Number(m[2])));
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (!files.size) throw new GridNotFound(prefix);
  grids.set(prefix, { files, expires: Date.now() + GRID_TTL_MS, revision });
  return files;
}

/** Nearest grid column of each pixel (gi) is xs + r[row] * sin[col], row likewise: l93.FromLonLat, split by axis. */
function project(z: number, x: number, y: number, size: number) {
  const E = 0.08181919104281579, N = 0.725607765053267, C = 11754255.426096, LON0 = (3 * Math.PI) / 180;
  const n = 2 ** z;
  const r = new Float64Array(size), sin = new Float64Array(size), cos = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + (i + 0.5) / size)) / n))) * 180) / Math.PI;
    const phi = (lat * Math.PI) / 180;
    const s = E * Math.sin(phi);
    r[i] = C * Math.exp(-N * Math.log(Math.tan(Math.PI / 4 + phi / 2) * Math.pow((1 - s) / (1 + s), E / 2)));
    const lon = ((x + (i + 0.5) / size) / n) * 360 - 180;
    const gamma = N * ((lon * Math.PI) / 180 - LON0);
    sin[i] = Math.sin(gamma);
    cos[i] = Math.cos(gamma);
  }
  return { r, sin, cos };
}

/** Rows of one .bin that a tile needs, and the pixels (columns x0-x1, rows y0-y1) that need them. */
interface Read { tx: number; ty: number; row0: number; row1: number; x0: number; x1: number; y0: number; y1: number }

/**
 * PNG of one tile, or undefined where no pixel has a complete 3x3 window. `size` is the Go server's
 * 256; other sizes are only for benchmarks.
 */
export async function renderAnalysis(
  bucket: R2Bucket, prefix: string, kind: Analysis, z: number, x: number, y: number, size = 256, revision = "",
): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const files = await openGrid(bucket, prefix, revision);
  const { r, sin, cos } = project(z, x, y, size);
  const gi = new Int32Array(size * size), gj = new Int32Array(size * size);
  const reads = new Map<number, Read>();
  for (let py = 0, p = 0; py < size; py++) {
    for (let px = 0; px < size; px++, p++) {
      const i = gi[p] = Math.round((700000 + r[py] * sin[px]) / CELL);
      const j = gj[p] = Math.round((12655612.049876 - r[py] * cos[px]) / CELL);
      // The 3x3 window lies in one file, or in up to four at a border. Row 0 of a file is its north edge, ty * SIDE.
      const txEnd = Math.floor((i + 1) / SIDE), tyEnd = Math.ceil((j + 1) / SIDE);
      for (let tx = Math.floor((i - 1) / SIDE); tx <= txEnd; tx++) {
        for (let ty = Math.ceil((j - 1) / SIDE); ty <= tyEnd; ty++) {
          const id = fileId(tx, ty);
          if (!files.has(id)) continue;
          const row0 = Math.max(0, ty * SIDE - j - 1), row1 = Math.min(SIDE - 1, ty * SIDE - j + 1);
          const read = reads.get(id);
          if (!read) {
            reads.set(id, { tx, ty, row0, row1, x0: px, x1: px, y0: py, y1: py });
            continue;
          }
          if (row0 < read.row0) read.row0 = row0;
          if (row1 > read.row1) read.row1 = row1;
          if (px < read.x0) read.x0 = px;
          if (px > read.x1) read.x1 = px;
          read.y1 = py;
        }
      }
    }
  }
  if (!reads.size) return undefined;

  // Nine decimetre values per pixel, north-west first. Only these are kept, never all the files at once.
  const windows = new Int16Array(size * size * 9).fill(NO_DATA);
  const queue = [...reads.values()];
  await Promise.all(Array.from({ length: Math.min(READS, queue.length) }, async () => {
    for (let read = queue.pop(); read; read = queue.pop()) {
      const { tx, ty, row0, row1, x0, x1, y0, y1 } = read;
      const object = await bucket.get(`${prefix}${tx}_${ty}.bin`, {
        range: { offset: row0 * SIDE * 2, length: (row1 - row0 + 1) * SIDE * 2 },
      });
      // Listed but gone: fail rather than let a hole be cached for a day.
      if (!object) throw new Error(`elevation file ${tx}_${ty}.bin disappeared`);
      const cells = new Int16Array(await object.arrayBuffer()); // little-endian, like every Workers host
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const p = py * size + px;
          const row = ty * SIDE - gj[p] - 1, col = gi[p] - tx * SIDE - 1;
          for (let k = 0; k < 9; k++) {
            const rr = row + ((k / 3) | 0), cc = col + (k % 3);
            if (rr >= 0 && rr < SIDE && cc >= 0 && cc < SIDE) windows[p * 9 + k] = cells[(rr - row0) * SIDE + cc];
          }
        }
      }
    }
  }));
  return paint(windows, kind, size);
}

/** Horn slope and downslope azimuth (dem.SlopeAspect) in the classes of slopeColor and aspectColor. */
async function paint(w: Int16Array, kind: Analysis, size: number): Promise<Uint8Array<ArrayBuffer> | undefined> {
  // The gradient of decimetre values is dx / (8 * CELL * 10); comparing squares avoids an arctangent per pixel.
  const limits = SLOPE_RAMP.map(([degrees]) => (degrees === Infinity ? Infinity : (Math.tan((degrees * Math.PI) / 180) * 8 * CELL * 10) ** 2));
  const pixels = new Uint8Array(size * size * 4);
  let any = false;
  for (let p = 0, at = 0; at < w.length; p += 4, at += 9) {
    const nw = w[at], n = w[at + 1], ne = w[at + 2], west = w[at + 3], east = w[at + 5], sw = w[at + 6], s = w[at + 7], se = w[at + 8];
    if (nw === NO_DATA || n === NO_DATA || ne === NO_DATA || west === NO_DATA || w[at + 4] === NO_DATA
      || east === NO_DATA || sw === NO_DATA || s === NO_DATA || se === NO_DATA) continue;
    any = true;
    const dx = ne + 2 * east + se - nw - 2 * west - sw;
    const dn = nw + 2 * n + ne - sw - 2 * s - se;
    const g = dx * dx + dn * dn;
    if (g < limits[0]) continue; // flat ground stays clear in both layers
    let color: RGBA;
    if (kind === "slope") {
      let c = 1;
      while (g >= limits[c]) c++;
      color = SLOPE_RAMP[c][1];
    } else {
      const azimuth = (Math.atan2(-dx, -dn) * 180) / Math.PI;
      color = ASPECT_COLORS[Math.floor(((azimuth + 382.5) % 360) / 45)];
    }
    pixels[p] = color[0];
    pixels[p + 1] = color[1];
    pixels[p + 2] = color[2];
    pixels[p + 3] = color[3];
  }
  return any ? encodePNG(pixels, size, 4) : undefined;
}
