/**
 * What the Go server knows about each archive beyond the PMTiles header
 * (internal/server/server.go terrainArchives, extras.go loadExtras). Only
 * tile.json uses it; an archive missing here is still served, with the
 * attribution stored in its own metadata.
 */
const MAPZEN = "Mapzen Terrain Tiles";

export const ATTRIBUTION: Record<string, string> = {
  climats: "INAO",
  lieuxdits: "cadastre Etalab",
  geology: "BRGM BD Charm-50",
  hydro: "IGN BD TOPO",
  bordeaux: "INAO",
  rhone: "INAO",
  "rhone-lieuxdits": "cadastre Etalab",
  "tuscany-vineyard-parcels": "Regione Toscana · ARTEA, Vigneti 2025 (CC BY)",
  "portugal-vineyard-parcels": "IFAP iSIP 2026 (CC BY 4.0)",
  "california-vineyard-parcels": "California DWR Statewide Crop Mapping 2023 · Land IQ",
  slope: "IGN RGE ALTI",
  aspect: "IGN RGE ALTI",
  terrain: "IGN RGE ALTI",
  "bordeaux-terrain": "IGN RGE ALTI",
  "france-terrain-unified": `IGN RGE ALTI · ${MAPZEN}`,
  "ava-terrain-napa": "USGS 3DEP",
  "ava-terrain-sonoma": "USGS 3DEP",
  "ava-terrain-willamette": "USGS 3DEP",
  "ava-terrain-paso-robles": "USGS 3DEP",
  "ava-terrain-santa-barbara": "USGS 3DEP",
  "ava-terrain-walla-walla": "USGS 3DEP",
  "ava-terrain-finger-lakes": "USGS 3DEP",
  "us-ava-terrain": MAPZEN,
  "ribera-terrain": MAPZEN,
  "rioja-terrain": MAPZEN,
  "galicia-terrain": MAPZEN,
  "italy-terrain": `INGV TINITALY 1.1 CC BY 4.0 · ${MAPZEN}`,
  "priorat-terrain": `ICGC CC BY 4.0 · ${MAPZEN}`,
  "great-southern-terrain": MAPZEN,
  "rhineland-terrain": MAPZEN,
  "germany-terrain": MAPZEN,
  "austria-terrain": MAPZEN,
  "portugal-terrain": MAPZEN,
  "madeira-terrain": MAPZEN,
  "maipo-terrain": MAPZEN,
  "colchagua-terrain": MAPZEN,
  "uco-valley-terrain": MAPZEN,
  "mendoza-terrain": MAPZEN,
  "chile-wine-terrain": MAPZEN,
  "argentina-wine-terrain": MAPZEN,
  "barossa-terrain": MAPZEN,
  "adelaide-hills-terrain": MAPZEN,
  "hunter-terrain": MAPZEN,
  "mclaren-vale-terrain": MAPZEN,
  "margaret-river-terrain": MAPZEN,
  "yarra-valley-terrain": MAPZEN,
  "tasmania-terrain": MAPZEN,
  "stellenbosch-terrain": MAPZEN,
  "swartland-terrain": MAPZEN,
  "walker-bay-terrain": MAPZEN,
  "south-africa-terrain": MAPZEN,
  "marlborough-terrain": "LINZ CC BY 4.0",
  "central-otago-terrain": "LINZ CC BY 4.0",
  "hawkes-bay-terrain": "LINZ CC BY 4.0",
  "new-zealand-terrain": "LINZ CC BY 4.0",
};

/** The IGN, USGS, ICGC and LINZ archives hold 512 px tiles; the Mapzen-derived ones 256 px. */
const TERRAIN_512 = new Set([
  "terrain", "bordeaux-terrain", "france-terrain-unified",
  "ava-terrain-napa", "ava-terrain-sonoma", "ava-terrain-willamette", "priorat-terrain",
  "ava-terrain-paso-robles", "ava-terrain-santa-barbara", "ava-terrain-walla-walla", "ava-terrain-finger-lakes",
  "marlborough-terrain", "central-otago-terrain", "hawkes-bay-terrain", "new-zealand-terrain",
]);

export const terrainTileSize = (name: string) => (TERRAIN_512.has(name) ? 512 : 256);

/** Terrarium elevation archives: "terrain", "italy-terrain", "ava-terrain-napa", "france-terrain/<region>". */
export const isTerrain = (archive: string) => /(^|-)terrain([-/]|$)/.test(archive);
