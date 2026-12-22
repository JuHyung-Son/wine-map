/**
 * Terrarium overzoom, ported from terrainArchive.tile in internal/server/server.go.
 * Terrain archives store z12+ only around vineyards; without this the 3D view and hillshade
 * would have holes wherever the Go server returns an upsampled ancestor.
 */
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

async function pipe(data: Uint8Array, transform: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const stream = new Response(data as Uint8Array<ArrayBuffer>).body!.pipeThrough(transform as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Elevations (m) of an 8-bit RGB or RGBA, non-interlaced, square PNG: the only kind the archives hold. */
export async function decodeTerrarium(png: Uint8Array): Promise<{ v: Float32Array; size: number }> {
  if (!SIGNATURE.every((b, i) => png[i] === b)) throw new Error("terrain tile is not a PNG");
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const size = view.getUint32(16);
  const colorType = png[25];
  if (view.getUint32(20) !== size || png[24] !== 8 || (colorType !== 2 && colorType !== 6) || png[28] !== 0) {
    throw new Error("unsupported terrain PNG");
  }
  const idat: Uint8Array[] = [];
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    if (view.getUint32(at + 4) === 0x49444154) idat.push(png.subarray(at + 8, at + 8 + length)); // IDAT
    at += length + 12;
  }
  const raw = await pipe(concat(idat), new DecompressionStream("deflate"));
  const bpp = colorType === 2 ? 3 : 4;
  const stride = size * bpp;
  if (raw.length !== size * (stride + 1)) throw new Error("truncated terrain PNG");

  const v = new Float32Array(size * size);
  let up = new Uint8Array(stride);
  let row = new Uint8Array(stride);
  for (let r = 0, at = 0; r < size; r++, at += stride) {
    const filter = raw[at++];
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp] : 0;
      const b = up[i];
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const c = i >= bpp ? up[i - bpp] : 0;
        const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      row[i] = raw[at + i] + predicted;
    }
    for (let c = 0; c < size; c++) {
      v[r * size + c] = row[c * bpp] * 256 + row[c * bpp + 1] + row[c * bpp + 2] / 256 - 32768;
    }
    [up, row] = [row, up];
  }
  return { v, size };
}

/** RGB PNG of elevations rounded to 0.1 m, like tiles.EncodeTerrariumFast. */
export async function encodeTerrarium(v: Float32Array, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const pixels = new Uint8Array(size * size * 3);
  for (let i = 0; i < v.length; i++) {
    const e = Math.max(0, Math.round(v[i] * 10) / 10 + 32768);
    const r = Math.floor(e / 256);
    const g = Math.floor(e - r * 256);
    pixels[3 * i] = r;
    pixels[3 * i + 1] = g;
    pixels[3 * i + 2] = Math.min(255, Math.round((e - r * 256 - g) * 256));
  }
  return encodePNG(pixels, size, 3);
}

/** Square 8-bit PNG, RGB (3 channels) or RGBA (4). */
export async function encodePNG(pixels: Uint8Array, size: number, channels: 3 | 4): Promise<Uint8Array<ArrayBuffer>> {
  const stride = size * channels;
  // "Up" filter: rows of upsampled terrain and of flat colours are close to the one above, so this compresses well in one pass.
  const raw = new Uint8Array(size * (stride + 1));
  for (let r = 0; r < size; r++) {
    const at = r * (stride + 1);
    raw[at] = 2;
    for (let i = 0; i < stride; i++) raw[at + 1 + i] = pixels[r * stride + i] - (r ? pixels[(r - 1) * stride + i] : 0);
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  header.set([8, channels === 3 ? 2 : 6], 8);
  return concat([
    Uint8Array.from(SIGNATURE),
    chunk("IHDR", header),
    chunk("IDAT", await pipe(raw, new CompressionStream("deflate"))),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

/** Bilinear upsampling of the part of an ancestor tile, `dz` levels up, that covers x/y. */
export function upsample(v: Float32Array, size: number, dz: number, x: number, y: number): Float32Array {
  const scale = 2 ** dz;
  const span = size / scale;
  const ox = (x % scale) * span;
  const oy = (y % scale) * span;
  const clamp = (n: number) => Math.min(size - 1, Math.max(0, n));
  const out = new Float32Array(size * size);
  for (let r = 0; r < size; r++) {
    const sy = clamp(oy + ((r + 0.5) * span) / size - 0.5);
    const y0 = Math.floor(sy), y1 = Math.min(y0 + 1, size - 1), fy = sy - y0;
    for (let c = 0; c < size; c++) {
      const sx = clamp(ox + ((c + 0.5) * span) / size - 0.5);
      const x0 = Math.floor(sx), x1 = Math.min(x0 + 1, size - 1), fx = sx - x0;
      const a = v[y0 * size + x0] * (1 - fx) + v[y0 * size + x1] * fx;
      const b = v[y1 * size + x0] * (1 - fx) + v[y1 * size + x1] * fx;
      out[r * size + c] = a * (1 - fy) + b * fy;
    }
  }
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc >>> 0);
  return out;
}
