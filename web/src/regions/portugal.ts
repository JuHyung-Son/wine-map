import { PALETTE as P } from "../map/cartography";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

/** Mainland, Madeira and the Azores: one background for every Portuguese outline. */
const PORTUGAL_VIEW: BBox = [-31.4, 32.4, -6.1, 42.2];
const CAOP = 'Fonte: <a href="https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop">Direção-Geral do Território (DGT) · CAOP2025</a> · merged and simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
const MAPZEN = '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>';
const NOTE = "생산 규정에 적힌 프레게지아(행정 단위)를 합친 참고 경계입니다. 실제 포도밭이나 소유 경계가 아니며 색상은 품질 등급을 뜻하지 않습니다.";
const UNIT_NOTE = "하위 구역은 원산지 안의 지리 구분입니다. 점선은 일부만 포함된 행정 단위까지 그린 곳입니다.";
const MAINLAND = { tiles: "/tiles/portugal-terrain/{z}/{x}/{y}.png", bounds: [-9.8, 36.7, -5.9, 42.4] as BBox, maxzoom: 12 };

interface Spec { id: RegionId; name: string; box: BBox; color: string; items: [string, string][]; approx: boolean; units: boolean }

/** DOPs, IGPs and sub-regions as unions of the freguesias their law names (scripts/build_portugal.py). */
function portugueseRegion({ id, name, box, color, items, approx, units }: Spec, more: Partial<RegionConfig> = {}): RegionConfig {
  return {
    id, name, box,
    boundary: { url: `/data/${id}.geojson`, byOrigin: true, color, approx, attribution: CAOP },
    ...(units ? { geographicalBoundaries: {
      id: `${id}-subregions`, url: `/data/${id}-subregions.geojson`, minzoom: 8, labelMinzoom: 8, fillOpacity: 0.16, attribution: CAOP,
      legend: { name: "하위 구역", title: "하위 구역", items: [[P.stone, "하위 구역"]], note: UNIT_NOTE },
    } } : {}),
    areaLabel: "DOP·IGP 산지 경계", legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: { name: "포르투갈 산지", title: "포르투갈 산지", items, note: NOTE },
    planBackground: {
      id: "pt-plan", tiles: "/ign/maps/pt-plan/{z}/{x}/{y}", bounds: PORTUGAL_VIEW, maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    },
    satelliteBackground: {
      id: "pt-imagery", tiles: "/ign/maps/world/{z}/{x}/{y}", bounds: PORTUGAL_VIEW, maxzoom: 18,
      attribution: "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community",
    },
    // EU-DEM is a 25 m grid, so z12 (29 m per pixel here) already shows all of it.
    elevation: { ...MAINLAND, encoding: "terrarium", tileSize: 256, attribution: MAPZEN },
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
    overlays: [], chips: ["origin"], appellationKind: "none", features: [],
    ...more,
  };
}

export const PORTUGAL_REGIONS = {
  douro: portugueseRegion({
    id: "douro", name: "도루", box: [-7.97, 40.88, -6.7, 41.5], color: P.terracotta, approx: true, units: true,
    items: [[P.terracotta, "Douro DOP · Porto DOP"], [P.gold, "Duriense IGP · 외곽선"]],
  }, { overviewAnchor: "right" }),
  "vinho-verde": portugueseRegion({
    id: "vinho-verde", name: "비뉴 베르드", box: [-8.95, 40.7, -7.65, 42.2], color: P.sage, approx: false, units: true,
    items: [[P.sage, "Vinho Verde DOP"], [P.gold, "Minho IGP · 외곽선"]],
  }, { overviewAnchor: "left" }),
  dao: portugueseRegion({
    id: "dao", name: "당", box: [-8.43, 40.08, -7.36, 41.08], color: P.pine, approx: false, units: true,
    items: [[P.pine, "Dão DOP"], [P.mauve, "Lafões DOP"], [P.gold, "Terras do Dão IGP · 외곽선"]],
  }, { overviewAnchor: "left" }),
  madeira: portugueseRegion({
    id: "madeira", name: "마데이라", box: [-17.32, 32.58, -16.22, 33.16], color: P.mutedWine, approx: false, units: false,
    items: [[P.mutedWine, "Madeira DOP · Madeirense DOP"], [P.gold, "Terras Madeirenses IGP · 외곽선"]],
  }, {
    elevation: { tiles: "/tiles/madeira-terrain/{z}/{x}/{y}.png", bounds: [-17.5, 32.4, -16.0, 33.3], maxzoom: 12, encoding: "terrarium", tileSize: 256, attribution: MAPZEN },
  }),
  // The mainland frame: the Azorean origins are on the map and in search, but would zoom the view out over ocean.
  portugal: portugueseRegion({
    id: "portugal", name: "그 외 포르투갈 산지", box: [-9.6, 36.85, -6.1, 42.1], color: P.stone, approx: true, units: true,
    items: [
      [P.terracotta, "Alentejo · Alenquer"], [P.ochre, "Trás-os-Montes · Óbidos · Lagos"],
      [P.bronze, "Palmela · Setúbal"], [P.clay, "Beira Interior · Torres Vedras · Lagoa"],
      [P.slate, "Bairrada · Colares · Portimão · Graciosa"], [P.mutedWine, "Távora-Varosa · Carcavelos · Pico"],
      [P.olive, "Do Tejo · Bucelas"], [P.sage, "Encostas d'Aire · Tavira"], [P.mauve, "Arruda"], [P.pine, "Biscoitos"],
      [P.gold, "IGP · 외곽선"],
    ],
  }, { catchAll: true, overviewLabels: [] }),
};
