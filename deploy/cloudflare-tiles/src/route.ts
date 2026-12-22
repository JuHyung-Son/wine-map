import type { Analysis } from "./analysis";

/**
 * Tile URLs of the Go server (internal/server/server.go Handler), plus an optional prefix: /v/<data version>
 * (immutable) or /current (replaced in place, see revisions.ts). `prefix` is that URL prefix, "" for none.
 */
export type Route =
  | { kind: "tile"; archive: string; key: string; prefix: string; z: string; x: string; y: string; minZoom: number; maxZoom: number }
  /** Rendered tiles; `key` is the prefix of the elevation grid's objects. */
  | { kind: "analysis"; archive: Analysis; key: string; prefix: string; z: string; x: string; y: string; minZoom: number; maxZoom: number }
  | { kind: "tilejson"; archive: string; key: string; prefix: string }
  | { kind: "file"; key: string; prefix: string }
  /** current/revisions.json itself, for debugging. */
  | { kind: "revisions"; key: string; prefix: string };

export const CURRENT = "/current";

const NAME = "[a-z0-9][a-z0-9-]*";
const VERSION = /^\/v\/([A-Za-z0-9._-]{1,64})(\/.*)$/; // same rule as deploy/upload-data.sh
const CURRENT_PATH = /^\/current(\/.*)$/;
const FILE = new RegExp(`^/((?:${NAME}/)?${NAME}\\.pmtiles)$`);
const TILEJSON = new RegExp(`^/tiles/(${NAME})/tile\\.json$`);
const ANALYSIS_TILE = /^\/tiles\/(slope|aspect)\/([^/]+)\/([^/]+)\/([^/]+)$/;
const TILE = new RegExp(`^/tiles/(${NAME})/([^/]+)/([^/]+)/([^/]+)$`);
/** Two-segment archives: URL group -> R2 directory (the pipeline's directory names) and allowed zooms. */
const GROUPS: Record<string, { dir: string; minZoom: number; maxZoom: number }> = {
  "france-terrain": { dir: "france-terrain", minZoom: 0, maxZoom: 22 },
  "italy-geography": { dir: "geography", minZoom: 7, maxZoom: 14 },
};
const GROUP_TILE = new RegExp(`^/tiles/(${Object.keys(GROUPS).join("|")})/(${NAME})/([^/]+)/([^/]+)/([^/]+)$`);

export function parseRoute(pathname: string): Route | null {
  const versioned = pathname.match(VERSION);
  const current = pathname.match(CURRENT_PATH);
  // URL parsing already collapsed "." and ".." segments, so a version can only name its own prefix.
  const prefix = versioned ? `/v/${versioned[1]}` : current ? CURRENT : "";
  const path = versioned ? versioned[2] : current ? current[1] : pathname;
  const key = (object: string) => (prefix ? `${prefix.slice(1)}/${object}` : object);

  if (current && path === "/revisions.json") return { kind: "revisions", key: key("revisions.json"), prefix };
  let m = path.match(FILE);
  if (m) return { kind: "file", key: key(m[1]), prefix };
  m = path.match(TILEJSON);
  if (m) return { kind: "tilejson", archive: m[1], key: key(`${m[1]}.pmtiles`), prefix };
  m = path.match(ANALYSIS_TILE);
  if (m) return { kind: "analysis", archive: m[1] as Analysis, key: key("dem/"), prefix, z: m[2], x: m[3], y: m[4], minZoom: 10, maxZoom: 16 };
  m = path.match(TILE);
  if (m) return { kind: "tile", archive: m[1], key: key(`${m[1]}.pmtiles`), prefix, z: m[2], x: m[3], y: m[4], minZoom: 0, maxZoom: 22 };
  m = path.match(GROUP_TILE);
  if (m) {
    const { dir, minZoom, maxZoom } = GROUPS[m[1]];
    return { kind: "tile", archive: `${m[1]}/${m[2]}`, key: key(`${dir}/${m[2]}.pmtiles`), prefix, z: m[3], x: m[4], y: m[5], minZoom, maxZoom };
  }
  return null;
}

/** parseZXY of the Go server: whatever follows the first dot of y is ignored, so .mvt, .png and no extension are equal. */
export function parseZXY(r: Extract<Route, { kind: "tile" | "analysis" }>): [number, number, number] | null {
  const parts = [r.z, r.x, r.y.split(".", 1)[0]];
  if (!parts.every((p) => /^\d{1,10}$/.test(p))) return null;
  const [z, x, y] = parts.map(Number);
  return z >= r.minZoom && z <= r.maxZoom && x < 2 ** z && y < 2 ** z ? [z, x, y] : null;
}

/** One `bytes=` range; undefined serves the whole file (none, malformed or several), null is unsatisfiable. */
export function parseRange(header: string | null, size: number): { offset: number; length: number } | null | undefined {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return undefined;
  if (!m[1]) {
    const length = Math.min(Number(m[2]), size);
    return length > 0 ? { offset: size - length, length } : null;
  }
  const offset = Number(m[1]);
  const end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (m[2] && Number(m[2]) < offset) return undefined;
  return offset < size ? { offset, length: end - offset + 1 } : null;
}
