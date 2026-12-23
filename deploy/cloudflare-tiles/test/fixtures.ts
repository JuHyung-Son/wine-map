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

/** The parts of R2Bucket the Worker uses, over byte arrays. */
export class FakeBucket {
  gets = 0;
  /** Reads per key. */
  getsOf = new Map<string, number>();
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
