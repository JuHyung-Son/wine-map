import { zxyToTileId } from "pmtiles";

export async function gzip(data: Uint8Array | string): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Response(data as string).body!.pipeThrough(new CompressionStream("gzip") as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function varints(values: number[]): number[] {
  return values.flatMap((v) => {
    const out: number[] = [];
    for (; v > 127; v = Math.floor(v / 128)) out.push((v % 128) + 128);
    return [...out, v];
  });
}

/** A PMTiles v3 archive with one root directory. */
export async function archive(o: {
  tiles: Record<string, Uint8Array>;
  type: "mvt" | "png";
  minZoom: number;
  maxZoom: number;
  metadata?: object;
}): Promise<Uint8Array<ArrayBuffer>> {
  let offset = 0;
  const entries = Object.entries(o.tiles)
    .map(([zxy, data]) => {
      const [z, x, y] = zxy.split("/").map(Number);
      return { id: zxyToTileId(z, x, y), data };
    })
    .sort((a, b) => a.id - b.id)
    .map((e) => ({ ...e, offset: (offset += e.data.length) - e.data.length }));
  const root = await gzip(Uint8Array.from(varints([
    entries.length,
    ...entries.map((e, i) => e.id - (i ? entries[i - 1].id : 0)),
    ...entries.map(() => 1),
    ...entries.map((e) => e.data.length),
    ...entries.map((e) => e.offset + 1),
  ])));
  const metadata = await gzip(JSON.stringify(o.metadata ?? {}));
  const header = new Uint8Array(127);
  const view = new DataView(header.buffer);
  header.set(new TextEncoder().encode("PMTiles"));
  header[7] = 3;
  const dataOffset = 127 + root.length + metadata.length;
  [127, root.length, 127 + root.length, metadata.length, dataOffset, 0, dataOffset, offset, entries.length, entries.length, entries.length]
    .forEach((v, i) => view.setBigUint64(8 + i * 8, BigInt(v), true));
  header.set([0, 2, o.type === "mvt" ? 2 : 1, o.type === "mvt" ? 1 : 2, o.minZoom, o.maxZoom], 96);
  [4.5, 46.5, 5.5, 47.5].forEach((v, i) => view.setInt32(102 + i * 4, v * 1e7, true));
  const out = new Uint8Array(dataOffset + offset);
  out.set(header);
  out.set(root, 127);
  out.set(metadata, 127 + root.length);
  entries.forEach((e) => out.set(e.data, dataOffset + e.offset));
  return out;
}

/** Cells along one side of an elevation file. */
const SIDE = 1000;

/** goldenBowls in internal/server/analysis_golden_test.go. */
function goldenBowls(gi: number, gj: number): number {
  if (gi % 97 === 0 && gj % 89 < 3) return -32768;
  if ((Math.floor(gi / 400) + Math.floor(gj / 400)) % 5 === 0) return 2500;
  const u = (gi % 400) - 200, v = (gj % 400) - 200;
  return Math.floor((u * u + v * v) / 14) + ((gi * 7 + gj * 13) % 5) - 3000;
}

const goldenGrid: Record<string, (gi: number, gj: number) => number> = {
  "169_1336": goldenBowls,
  "170_1336": goldenBowls,
  "169_1335": goldenBowls,
  "168_1289": () => 1234,
  "154_1379": (gi, gj) => 40 * (gi % 1000) - 13 * (gj % 1000) - 9000,
};

/** The elevation files analysis-golden.json was rendered from: int16 decimetres, north row first. */
export function goldenFiles(): [name: string, data: Uint8Array<ArrayBuffer>][] {
  return Object.entries(goldenGrid).map(([name, elevation]) => {
    const [tx, ty] = name.split("_").map(Number);
    const cells = Int16Array.from({ length: SIDE * SIDE }, (_, i) => elevation(tx * SIDE + (i % SIDE), ty * SIDE - Math.floor(i / SIDE)));
    return [`${name}.bin`, new Uint8Array(cells.buffer)];
  });
}

/** Pixels of an 8-bit RGBA PNG with any filter, written apart from the Worker's own codec. */
export async function decodeRGBA(png: Uint8Array): Promise<{ size: number; pixels: Uint8Array }> {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const size = view.getUint32(16);
  if (view.getUint32(20) !== size || png[24] !== 8 || png[25] !== 6 || png[28] !== 0) throw new Error("not a square RGBA PNG");
  const idat: ArrayBuffer[] = [];
  for (let at = 8; at < png.length; at += view.getUint32(at) + 12) {
    if (view.getUint32(at + 4) === 0x49444154) idat.push(png.slice(at + 8, at + 8 + view.getUint32(at)).buffer as ArrayBuffer);
  }
  const stream = new Blob(idat).stream().pipeThrough(new DecompressionStream("deflate") as ReadableWritablePair<Uint8Array, Uint8Array>);
  const raw = new Uint8Array(await new Response(stream).arrayBuffer());
  const stride = size * 4;
  const pixels = new Uint8Array(size * stride);
  for (let r = 0; r < size; r++) {
    const filter = raw[r * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const at = r * stride + i;
      const a = i < 4 ? 0 : pixels[at - 4], b = r ? pixels[at - stride] : 0, c = i < 4 || !r ? 0 : pixels[at - stride - 4];
      const near = [a, b, c].map((v) => Math.abs(a + b - c - v));
      const paeth = near[0] <= near[1] && near[0] <= near[2] ? a : near[1] <= near[2] ? b : c;
      pixels[at] = raw[at + r + 1] + [0, a, b, (a + b) >> 1, paeth][filter];
    }
  }
  return { size, pixels };
}

/** The parts of R2Bucket the Worker uses, over byte arrays. */
export class FakeBucket {
  gets = 0;
  /** Reads per key. */
  getsOf = new Map<string, number>();
  lists = 0;
  /** Bytes of the largest object handed out. */
  largest = 0;
  private objects = new Map<string, { data: Uint8Array<ArrayBuffer>; etag: string }>();
  private version = 0;

  put(key: string, data: Uint8Array<ArrayBuffer>) {
    this.objects.set(key, { data, etag: `v${++this.version}` });
  }

  delete(key: string) {
    this.objects.delete(key);
  }

  /** Two keys per page, so that callers have to follow the cursor. */
  async list({ prefix = "", cursor = "" }: { prefix?: string; cursor?: string } = {}) {
    this.lists++;
    const keys = [...this.objects.keys()].filter((k) => k.startsWith(prefix) && k > cursor).sort();
    const objects = keys.slice(0, 2).map((key) => ({ key, size: this.objects.get(key)!.data.length }));
    return keys.length > 2 ? { objects, truncated: true, cursor: keys[1] } : { objects, truncated: false };
  }

  async head(key: string) {
    const o = this.objects.get(key);
    return o ? { etag: o.etag, httpEtag: `"${o.etag}"`, size: o.data.length } : null;
  }

  async get(key: string, options: { range?: { offset: number; length: number }; onlyIf?: { etagMatches?: string } } = {}) {
    this.gets++;
    this.getsOf.set(key, (this.getsOf.get(key) ?? 0) + 1);
    const o = this.objects.get(key);
    if (!o) return null;
    const meta = { etag: o.etag, httpEtag: `"${o.etag}"`, size: o.data.length };
    if (options.onlyIf?.etagMatches && options.onlyIf.etagMatches !== o.etag) return meta;
    const { offset, length } = options.range ?? { offset: 0, length: o.data.length };
    const slice = o.data.slice(offset, offset + length);
    this.largest = Math.max(this.largest, slice.length);
    return { ...meta, body: new Response(slice).body, arrayBuffer: async () => slice.buffer };
  }
}

/** caches.default: refuses what Cloudflare refuses, and never answers for another URL. */
export class FakeCache {
  entries = new Map<string, Response>();

  async match(request: Request) {
    return this.entries.get(request.url)?.clone();
  }

  async put(request: Request, response: Response) {
    if (request.method !== "GET" || response.status === 206 || response.body === null) throw new TypeError("not cacheable");
    // workerd compresses such an entry again when it is returned from the cache.
    if (response.headers.has("Content-Encoding")) throw new TypeError("cached entry would be encoded twice");
    this.entries.set(request.url, response);
  }
}
