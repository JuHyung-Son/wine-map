export type ComponentId = "web" | "tiles" | "imagery" | "overlays";
export type RegionId = "france" | "italy" | "us" | "portugal" | "spain" | "australia" | "new-zealand" | "south-africa";

export const COMPONENTS: ComponentId[] = ["web", "tiles", "imagery", "overlays"];
export const REGIONS: RegionId[] = ["france", "italy", "us", "portugal", "spain", "australia", "new-zealand", "south-africa"];

/** Up to `ok` ms is operational, up to `slow` degraded, above it an outage. */
export const LATENCY: Record<ComponentId, { ok: number; slow: number }> = {
  // Below 300 / up to 1000: approved for the static tiles, which come from the edge cache.
  tiles: { ok: 299, slow: 1000 },
  // One server in Seoul, reached from wherever Cloudflare runs the cron.
  web: { ok: 1000, slow: 3000 },
  imagery: { ok: 1000, slow: 3000 },
  // Rendered per request: 1.0-2.8 s was normal on 2026-12-23.
  overlays: { ok: 3000, slow: 8000 },
};

/** Shared caches must keep a static tile at least this long (seconds). */
export const MIN_EDGE_TTL = 3600;

export interface Target {
  id: string;
  component: ComponentId;
  name: string;
  url: string;
  /** Expected start of Content-Type: a fallback page answered with 200 is a failure. */
  type: string;
  region?: RegionId;
  /** The region's row in the table: its terrain tile or its satellite tile. */
  role?: "terrain" | "imagery";
}

const TILES = "https://tiles.winegis.com/current/tiles";
const IMAGERY = "https://winegis.com/ign";
const PNG = "image/png";
const JPEG = "image/jpeg";
const MVT = "application/vnd.mapbox-vector-tile";

const tile = (region: RegionId, name: string, path: string, type = PNG): Target =>
  ({ id: `tiles-${path.split("/").slice(0, -3).join("-")}`, component: "tiles", region, name, url: `${TILES}/${path}`, type, ...(type === PNG ? { role: "terrain" as const } : {}) });
const imagery = (region: RegionId, name: string, path: string): Target =>
  ({ id: `imagery-${region}`, component: "imagery", region, role: "imagery", name, url: `${IMAGERY}/${path}`, type: JPEG });

/** Every tile holds data: checked for 200 and size on 2026-12-23. 25 requests, within the free plan's 50 per run. */
export const TARGETS: Target[] = [
  { id: "web-home", component: "web", name: "winegis.com", url: "https://winegis.com/", type: "text/html" },
  { id: "web-version", component: "web", name: "/api/version", url: "https://winegis.com/api/version", type: "application/json" },

  tile("france", "France terrain (Beaune)", "france-terrain-unified/12/2103/1440.png"),
  tile("france", "Burgundy climats (Beaune)", "climats/12/2103/1440.mvt", MVT),
  tile("italy", "Italy terrain (Barolo)", "italy-terrain/12/2138/1479"),
  tile("italy", "Piemonte MGA (Barolo)", "italy-geography/piemonte-mga/12/2138/1479.mvt", MVT),
  tile("us", "Napa terrain", "ava-terrain-napa/12/655/1573.png"),
  tile("us", "US vineyards (Napa)", "vineyards/12/655/1573.mvt", MVT),
  tile("portugal", "Portugal terrain (Douro)", "portugal-terrain/11/981/766.png"),
  tile("portugal", "Portugal parcels (Douro)", "portugal-vineyard-parcels/12/1962/1533.mvt", MVT),
  tile("spain", "Rioja terrain", "rioja-terrain/12/2018/1512"),
  tile("australia", "Barossa terrain", "barossa-terrain/11/1814/1233.png"),
  tile("new-zealand", "Marlborough terrain", "marlborough-terrain/11/2013/1283.png"),
  tile("south-africa", "Stellenbosch terrain", "stellenbosch-terrain/11/1131/1229.png"),

  {
    id: "imagery-esri", component: "imagery", name: "Esri World Imagery", type: JPEG,
    url: "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/1440/2103",
  },
  // Through the site's own relay, as visitors load them.
  imagery("france", "IGN orthophotos (Beaune)", "wmts/ORTHOIMAGERY.ORTHOPHOTOS/14/8413/5760.jpg"),
  imagery("italy", "Piemonte orthophotos (Barolo)", "maps/it-piemonte-imagery/12/2138/1479.jpg"),
  imagery("us", "USGS imagery (Napa)", "maps/us-imagery/12/655/1573"),
  imagery("portugal", "Esri imagery (Douro)", "maps/world/12/1962/1533"),
  imagery("spain", "PNOA imagery (Rioja)", "maps/es-imagery/12/2018/1512"),
  imagery("australia", "Esri imagery (Barossa)", "maps/world/12/3628/2467"),
  imagery("new-zealand", "New Zealand imagery (Marlborough)", "maps/nz-imagery/12/4026/2566"),
  imagery("south-africa", "Esri imagery (Stellenbosch)", "maps/world/12/2262/2459"),

  { id: "overlay-slope", component: "overlays", name: "Slope (Beaune)", url: "https://winegis.com/tiles/slope/14/8413/5760.png", type: PNG },
  { id: "overlay-aspect", component: "overlays", name: "Aspect (Beaune)", url: "https://winegis.com/tiles/aspect/14/8413/5760.png", type: PNG },
];
