import { EtagMismatch, type RangeResponse, type Source } from "pmtiles";

export class ArchiveNotFound extends Error {}

/** Reads byte ranges of one archive in R2. */
export class R2Source implements Source {
  constructor(
    private readonly bucket: R2Bucket,
    private readonly key: string,
    /** Names the object's revision under current/ (revisions.ts), so cached directories follow a replacement. */
    private readonly revision = "",
  ) {}

  getKey() {
    return this.revision ? `${this.key}@${this.revision}` : this.key;
  }

  /**
   * `etag` is the archive version the cached header came from. If the object
   * was replaced since, EtagMismatch makes PMTiles drop the cached directories and
   * retry, so offsets of one version are never applied to another.
   */
  async getBytes(offset: number, length: number, _signal?: AbortSignal, etag?: string): Promise<RangeResponse> {
    const object = await this.bucket.get(this.key, {
      range: { offset, length },
      ...(etag ? { onlyIf: { etagMatches: etag } } : {}),
    });
    if (!object) throw new ArchiveNotFound(this.key);
    if (!("body" in object)) throw new EtagMismatch();
    return { data: await object.arrayBuffer(), etag: object.etag };
  }
}
