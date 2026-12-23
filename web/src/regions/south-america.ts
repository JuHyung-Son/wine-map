import { PALETTE as P } from "../map/cartography";
import { ORIGINS } from "../origins";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

/** Extent of the plan and imagery layers: both countries and Rapa Nui. */
export const SOUTH_AMERICA_BOUNDS: BBox = [-110, -47, -61, -21];
// INE's terms are share-alike, so the Chilean outlines built from this layer are CC BY-SA 4.0 too.
const INE = '<a href="https://github.com/pachadotdev/chilemapas">Fuente: INE (Chile), Censo 2017, comunas · chilemapas</a> · merged and simplified · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>';
const IGN = '<a href="https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG">FUENTE: Instituto Geográfico Nacional de la República Argentina</a> · SIG 250 · merged and simplified';
const DECREE = "Decreto 464가 정한 코무나 전체를 합친 경계입니다. 포도밭이나 소유 경계가 아니며 색은 품질 등급을 뜻하지 않습니다.";
const PROVINCES = "INV 자료에 적힌 주나 데파르타멘토 전체를 합친 경계입니다. 포도밭이나 소유 경계가 아니며 색은 품질 등급을 뜻하지 않습니다.";

function region(id: RegionId, name: string, box: BBox, bounds: BBox, maxzoom: number, country: "AR" | "CL",
  items: [string, string][], more: Partial<RegionConfig>): RegionConfig {
  const title = country === "CL" ? "DO 산지 경계" : "아르헨티나 IG";
  return {
    id, name, box,
    boundary: { url: `/data/${id}.geojson`, byOrigin: true, color: items[0][0], attribution: country === "CL" ? INE : IGN },
    areaLabel: "산지·지리 구역", areaHint: "", legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: { name: title, title, items, note: country === "CL" ? DECREE : PROVINCES },
    planBackground: {
      id: "south-america-plan", tiles: "/ign/maps/south-america-plan/{z}/{x}/{y}", bounds: SOUTH_AMERICA_BOUNDS, maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    },
    satelliteBackground: {
      id: "south-america-imagery", tiles: "/ign/maps/world/{z}/{x}/{y}", bounds: SOUTH_AMERICA_BOUNDS, maxzoom: 18,
      attribution: "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community",
    },
    elevation: {
      tiles: `/tiles/${id}-terrain/{z}/{x}/{y}.png`, bounds, encoding: "terrarium", maxzoom, tileSize: 256,
      attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">USGS SRTM/GMTED2010 · NOAA ETOPO1</a>',
    },
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
    overlays: [], chips: ["origin"], appellationKind: "none", features: [],
    ...more,
  };
}

function areas(id: RegionId): Partial<RegionConfig> {
  return {
    geographicalBoundaries: {
      id: `${id}-areas`, url: `/data/${id}-areas.geojson`, attribution: INE, minzoom: 7, labelMinzoom: 8, compactLabels: true,
      color: P.gold, fillOpacity: 0.12,
      legend: { name: "Área", title: "Área · DO 하위 구역", items: [[P.gold, "Área"]], note: DECREE },
    },
  };
}
/** Departments of Mendoza. Uco's three are only in its own file, so none is drawn twice. */
function departments(id: RegionId): Partial<RegionConfig> {
  const note = "데파르타멘토의 행정 경계입니다. 같은 이름의 IG 경계, 포도밭 경계, 소유 경계가 아닙니다.";
  return {
    municipalBoundary: {
      url: `/data/${id}-departments.geojson`, attribution: IGN, note,
      sourceUrl: "https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/CapasSIG",
      legend: { name: "행정 경계", title: "데파르타멘토 행정 경계", items: [[P.blueGrey, "Departamento"]], note },
    },
  };
}
const label = (name: string, center: [number, number]) => ({ overviewLabels: [{ id: "origin", name, center }] });

// The narrower box comes first: outside every selected box, the first region that contains the camera wins.
export const SOUTH_AMERICA_REGIONS = {
  maipo: region("maipo", "마이포 밸리", [-71.8, -34.35, -69.7, -32.85], [-72.2, -34.7, -69.3, -32.5], 13, "CL",
    [[P.clay, "Valle del Maipo"]], { originClassification: ORIGINS.maipo, ...label("마이포 밸리", [-70.8, -33.7]), ...areas("maipo") }),
  colchagua: region("colchagua", "콜차과 밸리", [-72.1, -35.05, -70.2, -33.85], [-72.5, -35.4, -69.8, -33.5], 13, "CL",
    [[P.clay, "Valle de Colchagua"]], { originClassification: ORIGINS.colchagua, ...label("콜차과 밸리", [-71.4, -34.6]), ...areas("colchagua") }),
  "uco-valley": region("uco-valley", "우코 밸리", [-70, -34.75, -68.25, -32.95], [-70.4, -35.1, -67.9, -32.6], 13, "AR",
    [[P.clay, "Valle de Uco"]], {
      ...label("우코 밸리", [-69.2, -33.65]),
      ...departments("uco-valley"),
    }),
  mendoza: region("mendoza", "멘도사", [-70.65, -37.65, -66.4, -31.9], [-71, -38, -66, -31.5], 12, "AR",
    [[P.mutedWine, "Mendoza"]], { ...label("멘도사", [-67.9, -34.3]), ...departments("mendoza") }),
  // Every other DO. Rapa Nui (-109° longitude) and the high Andes of Copiapó stay outside this camera box;
  // a box reaching 68°W would claim San Juan for Chile. Search and the region menu still open both.
  "chile-wine": region("chile-wine", "그 외 칠레 산지", [-74.9, -43.75, -69.7, -26.4], [-75.2, -44, -68, -26.2], 11, "CL",
    [[P.gold, "Atacama"], [P.ochre, "Coquimbo"], [P.slate, "Aconcagua"], [P.clay, "Valle Central"], [P.pine, "Sur"], [P.mauve, "Austral"], [P.olive, "Rapa Nui"]],
    { catchAll: true, overviewLabels: [], ...areas("chile-wine") }),
  "argentina-wine": region("argentina-wine", "그 외 아르헨티나 산지", [-72, -42.05, -61.7, -21.7], [-72.4, -42.4, -61.4, -21.4], 10, "AR",
    [[P.gold, "Cuyo"], [P.ochre, "Jujuy · La Rioja"], [P.clay, "Salta · Córdoba"], [P.pine, "Catamarca · Neuquén"], [P.mauve, "Tucumán · Río Negro"], [P.slate, "San Juan"]],
    { catchAll: true, overviewLabels: [] }),
};
