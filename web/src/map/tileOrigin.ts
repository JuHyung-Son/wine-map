import type { SourceSpecification, StyleSpecification } from "maplibre-gl";
import { RETRY_PROTOCOL } from "./retry";

/**
 * Host of the static map tiles (deploy/cloudflare-tiles). Without one, as on a local server,
 * every tile keeps coming from our own server.
 */
export const PRODUCTION_TILES_ORIGIN = "https://tiles.winegis.com/current";
declare global {
  interface Window {
    __WINEMAP_CONFIG__?: { tilesOrigin?: string };
  }
}

/** http(s)://host, optionally with /current or a /v/<data version> prefix; "" for anything else (same rule as tiles_origin.go). */
export function normalizeTilesOrigin(value: string | null | undefined): string {
  if (!value?.trim() || !URL.canParse(value.trim())) return "";
  const url = new URL(value.trim());
  const path = url.pathname.replace(/\/+$/, "");
  const valid = /^https?:$/.test(url.protocol) && !url.username && !url.password && !url.search && !url.hash
    && (path === "" || /^(\/current|\/v\/[A-Za-z0-9._-]{1,64})$/.test(path));
  return valid ? url.origin + path : "";
}

/** Build setting, then page config, then the <meta> tag added by the server (WINEMAP_TILES_ORIGIN), then the production default. */
export function resolveTilesOrigin(built = import.meta.env.VITE_TILES_ORIGIN as string | undefined): string {
  return normalizeTilesOrigin(built)
    || normalizeTilesOrigin(typeof window === "undefined" ? "" : window.__WINEMAP_CONFIG__?.tilesOrigin)
    || normalizeTilesOrigin(typeof document === "undefined" ? "" : document.querySelector<HTMLMetaElement>('meta[name="winemap-tiles-origin"]')?.content)
    || (typeof location !== "undefined" && location.hostname === "winegis.com" ? PRODUCTION_TILES_ORIGIN : "");
}

/**
 * Boundary files of more than 1 MB (public/data/<name>.geojson) that are also built as vector tiles. The app asks for
 * <name>/tile.json and stays with the GeoJSON while the tile host does not have the archive (viewportSources.ts).
 */
export const BOUNDARY_TILES = ["niederoesterreich-rieden", "burgenland-rieden", "bordeaux-appellations", "tasmania", "adelaide-hills-geology"];

/**
 * Tiles the Worker serves, all from PMTiles archives. Everything else under /tiles/ stays on our server; a new
 * endpoint has to be added here once its archive is uploaded.
 */
const VECTOR = `climats|vineyards|lieuxdits|geology|hydro|bordeaux|rhone|rhone-lieuxdits|france|[a-z]+-vineyard-parcels|italy-geography/[a-z0-9-]+|${BOUNDARY_TILES.join("|")}`;
const TERRAIN = "(?:[a-z0-9-]+-)?terrain(?:-[a-z0-9-]+)?|france-terrain/[a-z-]+";
const ANALYSIS = "slope|aspect";
const WORKER_TILES = new RegExp(`^/tiles/(?:${VECTOR}|${TERRAIN}|${ANALYSIS})/\\{z\\}/\\{x\\}/\\{y\\}(?:\\.[a-z]+)?$`);

/** Path of a tile template on our own server, plain or already sent through the retry protocol. */
function ownPath(template: string, page: URL): string | undefined {
  if (template.startsWith("/") && !template.startsWith("//")) return template;
  for (const base of [page.origin, `${RETRY_PROTOCOL}://${page.host}`]) {
    if (template.startsWith(`${base}/`)) return template.slice(base.length);
  }
  return undefined;
}

/**
 * Points the tile sources the Worker serves in a composed style at the tile host. The other
 * sources, and the whole style when no host is configured, are returned as they are.
 */
export function applyTilesOriginToStyle(style: StyleSpecification, tilesOrigin = resolveTilesOrigin(), pageURL?: string): StyleSpecification {
  const origin = normalizeTilesOrigin(tilesOrigin);
  if (!origin) return style;
  const page = new URL(pageURL ?? location.href);
  // The retry protocol always fetches with the page's scheme, so a host with another scheme is addressed directly.
  const base = new URL(origin).protocol === page.protocol ? origin.replace(/^https?/, RETRY_PROTOCOL) : origin;
  const rewrite = (template: string) => {
    const path = ownPath(template, page);
    return path && WORKER_TILES.test(path) ? base + path : template;
  };
  return {
    ...style,
    sources: Object.fromEntries(Object.entries(style.sources).map(([id, source]) => [
      id, "tiles" in source && source.tiles ? { ...source, tiles: source.tiles.map(rewrite) } as SourceSpecification : source,
    ])),
  };
}
