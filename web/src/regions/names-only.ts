import { PALETTE as P } from "../map/cartography";
import { NAMES_ONLY_NOTE as NOTE, ORIGINS } from "../origins";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

// New Zealand and South Africa. No open licence covers their official GI and Wine of Origin boundaries, so
// `<id>.geojson` holds name points only (scripts/build_origin_names.py). The fill and outline layers stay in
// place and draw nothing; with permission, the same files gain polygons and nothing here changes but the note.
const CC_BY = '<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
const ESRI = "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community";
const OSM = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

const NZ_VIEW: BBox = [165, -48, 179.9, -33.5];
const ZA_VIEW: BBox = [15, -36, 34, -21];

const COUNTRIES = {
  NZ: {
    term: "GI", names: `<a href="https://gazetteer.linz.govt.nz/">Place names: LINZ NZ Gazetteer</a> · ${CC_BY}`,
    planBackground: { id: "nz-plan", tiles: "/ign/maps/nz-plan/{z}/{x}/{y}", bounds: NZ_VIEW, maxzoom: 19, attribution: OSM },
    // The server answers with LINZ imagery when it has a LINZ key, and with Esri imagery otherwise.
    satelliteBackground: {
      id: "nz-imagery", tiles: "/ign/maps/nz-imagery/{z}/{x}/{y}", bounds: NZ_VIEW, maxzoom: 18,
      attribution: `${ESRI} · where shown, <a href="https://www.linz.govt.nz/products-services/data/licensing-and-using-data/attributing-linz-basemaps-data">LINZ Basemaps</a> ${CC_BY}`,
    },
    elevation: { tileSize: 512, attribution: `<a href="https://github.com/linz/elevation">LINZ LiDAR 1 m · 8 m DEM</a> · resampled · ${CC_BY}` },
  },
  ZA: {
    term: "WO", names: `<a href="https://www.geonames.org/">Place names: GeoNames</a> · ${CC_BY}`,
    planBackground: { id: "za-plan", tiles: "/ign/maps/za-plan/{z}/{x}/{y}", bounds: ZA_VIEW, maxzoom: 19, attribution: OSM },
    satelliteBackground: { id: "za-imagery", tiles: "/ign/maps/world/{z}/{x}/{y}", bounds: ZA_VIEW, maxzoom: 18, attribution: ESRI },
    elevation: {
      tileSize: 256,
      attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">USGS SRTM/GMTED2010 · NOAA ETOPO1</a>',
    },
  },
};

function region(country: keyof typeof COUNTRIES, id: RegionId, name: string, box: BBox, terrain: BBox, maxzoom: number,
  origin?: string): RegionConfig {
  const { term, names, elevation, ...backgrounds } = COUNTRIES[country];
  const catchAll = !origin;
  return {
    id, name, box, ...backgrounds,
    // A catch-all has no name of its own on the overview, so its places are named from the start.
    boundary: { url: `/data/${id}.geojson`, byOrigin: true, color: P.gold, attribution: names, labelMinzoom: catchAll ? 4 : undefined, labelMaxzoom: 16 },
    ...(country === "ZA" ? { geographicalBoundaries: {
      id: `${id}-wards`, url: `/data/${id}-wards.geojson`, attribution: names, minzoom: 8, labelMinzoom: 8, compactLabels: true,
      legend: { name: "Ward", title: "Ward", items: [[P.stone, "Ward"]], note: NOTE },
    } } : {}),
    ...(origin ? { originClassification: ORIGINS[origin], overviewLabels: [{ id: "origin", name, center: ORIGINS[origin].place!.center }] } : { catchAll, overviewLabels: [] }),
    areaLabel: "산지 이름", legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: { name: term, title: term, items: [[P.gold, term]], note: NOTE },
    elevation: { tiles: `/tiles/${id}-terrain/{z}/{x}/{y}.png`, bounds: terrain, encoding: "terrarium", maxzoom, ...elevation },
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
    overlays: [], chips: ["origin"], appellationKind: "none", features: [],
  };
}

// Boxes: the name points, 1.2° wider on each side and 0.7° taller, rounded. They follow no official extent.
export const NEW_ZEALAND_REGIONS = {
  marlborough: region("NZ", "marlborough", "말보로", [172.8, -42.2, 175.1, -40.8], [172.6, -42.4, 174.5, -40.9], 12, "nz-marlborough"),
  "central-otago": region("NZ", "central-otago", "센트럴 오타고", [168, -46, 170.9, -44.4], [168.2, -46, 170.3, -44.3], 12, "nz-central-otago"),
  "hawkes-bay": region("NZ", "hawkes-bay", "혹스 베이", [175.4, -40.7, 178, -38.9], [175.9, -40.6, 178.1, -38.7], 12, "nz-hawkes-bay"),
  "new-zealand": region("NZ", "new-zealand", "그 외 뉴질랜드 산지", [169.3, -45.4, 179.2, -34.9], [166.2, -47.4, 178.9, -34.2], 11),
};

export const SOUTH_AFRICA_REGIONS = {
  stellenbosch: region("ZA", "stellenbosch", "스텔렌보스", [18.68, -34.1, 19.05, -33.8], [18.2, -34.6, 19.5, -33.4], 13, "za-stellenbosch"),
  swartland: region("ZA", "swartland", "스와틀랜드", [18, -33.75, 19.05, -32.5], [17.6, -34.2, 19.5, -32.5], 13, "za-swartland"),
  "walker-bay": region("ZA", "walker-bay", "워커 베이", [18.95, -34.72, 19.75, -34.2], [18.6, -35.1, 20.1, -33.8], 13, "za-walker-bay"),
  // The Cape, where all but a handful of the names are. Those in the north and east are on the map and in search.
  "south-africa": region("ZA", "south-africa", "그 외 남아공 산지", [17.8, -34.9, 23.9, -28.3], [16, -35.3, 33.4, -21.7], 11),
};
