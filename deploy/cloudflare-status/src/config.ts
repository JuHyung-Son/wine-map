export type ComponentId = "web" | "tiles" | "imagery" | "overlays";
export type RegionId = "france" | "italy" | "us" | "portugal" | "spain" | "germany" | "austria" | "chile" | "argentina" | "australia" | "new-zealand" | "south-africa";

export const COMPONENTS: ComponentId[] = ["web", "tiles", "imagery", "overlays"];
export const REGIONS: RegionId[] = ["france", "italy", "us", "portugal", "spain", "germany", "austria", "chile", "argentina", "australia", "new-zealand", "south-africa"];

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
/** The host and path the map loads (web/src/map/imagery.ts). */
const IMAGERY = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";
const PNG = "image/png";
const JPEG = "image/jpeg";
const MVT = "application/vnd.mapbox-vector-tile";

const tile = (region: RegionId, name: string, path: string, type = PNG): Target =>
  ({ id: `tiles-${path.split("/").slice(0, -3).join("-")}`, component: "tiles", region, name, url: `${TILES}/${path}`, type, ...(type === PNG ? { role: "terrain" as const } : {}) });
/** Esri puts the row before the column: z/y/x. */
const imagery = (region: RegionId, place: string, z: number, x: number, y: number): Target =>
  ({ id: `imagery-${region}`, component: "imagery", region, role: "imagery", name: `Esri imagery (${place})`, url: `${IMAGERY}/${z}/${y}/${x}`, type: JPEG });

/** Every tile holds data: checked for 200 and size on 2026-12-23, the imagery and the tiles of Germany, Austria, Chile and Argentina on 2026-12-24. 32 requests and one to warm up the connection, within the free plan's 50 per run. */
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
  tile("germany", "Germany terrain (Mosel)", "germany-terrain/11/1063/695.png"),
  tile("austria", "Austria terrain (Wachau)", "austria-terrain/12/2223/1417.png"),
  tile("chile", "Maipo terrain", "maipo-terrain/12/1242/2455.png"),
  tile("argentina", "Uco Valley terrain", "uco-valley-terrain/12/1260/2454.png"),
  tile("australia", "Barossa terrain", "barossa-terrain/11/1814/1233.png"),
  tile("new-zealand", "Marlborough terrain", "marlborough-terrain/11/2013/1283.png"),
  tile("south-africa", "Stellenbosch terrain", "stellenbosch-terrain/11/1131/1229.png"),

  // Straight from Esri's CDN, as visitors load them.
  imagery("france", "Beaune", 14, 8413, 5760),
  imagery("italy", "Barolo", 12, 2138, 1479),
  imagery("us", "Napa", 12, 655, 1573),
  imagery("portugal", "Douro", 12, 1962, 1533),
  imagery("spain", "Rioja", 12, 2018, 1512),
  imagery("germany", "Mosel", 11, 1063, 695),
  imagery("austria", "Wachau", 12, 2223, 1417),
  imagery("chile", "Maipo", 12, 1242, 2455),
  imagery("argentina", "Uco Valley", 12, 1260, 2454),
  imagery("australia", "Barossa", 12, 3628, 2467),
  imagery("new-zealand", "Marlborough", 12, 4026, 2566),
  imagery("south-africa", "Stellenbosch", 12, 2262, 2459),

  { id: "overlay-slope", component: "overlays", name: "Slope (Beaune)", url: "https://winegis.com/tiles/slope/14/8413/5760.png", type: PNG },
  { id: "overlay-aspect", component: "overlays", name: "Aspect (Beaune)", url: "https://winegis.com/tiles/aspect/14/8413/5760.png", type: PNG },
];
