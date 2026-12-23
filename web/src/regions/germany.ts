import { PALETTE as P } from "../map/cartography";
import { ORIGINS } from "../origins";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

const GERMANY_BOUNDS: BBox = [6.2, 47.4, 15.1, 52.6];
const LWK = '<a href="https://weinlagen.lwk-rlp.de/portal/funktionen-anleitung/download.html">Weinlagen © Landwirtschaftskammer Rheinland-Pfalz (2021-10-06)</a>, data edited · <a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>';

const SHARED = {
  areaHint: "", overlays: [], chips: ["origin"], appellationKind: "none", features: [],
  planBackground: {
    id: "germany-plan", tiles: "/ign/maps/germany-plan/{z}/{x}/{y}", bounds: GERMANY_BOUNDS, maxzoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  },
  satelliteBackground: {
    id: "germany-imagery", tiles: "/ign/maps/world/{z}/{x}/{y}", bounds: GERMANY_BOUNDS, maxzoom: 18,
    attribution: "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community",
  },
  terrain: { view3d: true, dem: true, analysis: false, profile: false },
} satisfies Partial<RegionConfig>;

const terrain = (archive: string, bounds: BBox, maxzoom: number): NonNullable<RegionConfig["elevation"]> => ({
  tiles: `/tiles/${archive}/{z}/{x}/{y}.png`, bounds, encoding: "terrarium", maxzoom, tileSize: 256,
  attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>',
});
// The six Rheinland-Pfalz regions share one archive; the national one stops at z11 to keep its size down.
const RHINELAND_TERRAIN = terrain("rhineland-terrain", [6.3, 49.0, 8.5, 50.65], 13);

/** A Rheinland-Pfalz region: every registered Einzellage, coloured by Bereich (scripts/build_germany.py). */
function rhineland(id: RegionId, name: string, latin: string, box: BBox, color: string, center: [number, number],
  overviewAnchor: RegionConfig["overviewAnchor"], bereiche: string[]): RegionConfig {
  const colors = [P.ochre, P.pine, P.mutedWine, P.mauve, P.olive];
  return {
    ...SHARED, id, name, box, overviewAnchor, elevation: RHINELAND_TERRAIN, originClassification: ORIGINS[id],
    overviewLabels: [{ id: "origin", name, center }],
    boundary: { url: `/data/${id}.geojson`, color, attribution: LWK },
    areaLabel: "산지·포도밭 경계", legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: {
      name: "독일 산지", title: "독일 산지 (g.U.)", items: [[color, latin]],
      note: "라인란트-팔츠 농업회의소 명부(2021-10-06)에 등록된 밭을 합친 범위입니다. 색상은 품질 등급을 뜻하지 않습니다.",
    },
    geographicalBoundaries: {
      id: `${id}-einzellagen`, url: `/data/${id}-einzellagen.geojson`, attribution: LWK, compactLabels: true, fillOpacity: 0.18,
      legend: {
        name: "Einzellage", title: `${latin} · Einzellage`,
        items: bereiche.map((bereich, i) => [colors[i], `Bereich ${bereich}`]),
        note: "명부에 등록된 단일 포도밭의 경계이며 색은 소속 베라이히(Bereich)를 구분합니다. 품질 등급이나 소유 경계가 아닙니다.",
      },
    },
  };
}

export const GERMANY_REGIONS = {
  mosel: rhineland("mosel", "모젤", "Mosel", [6.35, 49.54, 7.57, 50.36], P.slate, [6.95, 49.9], "left",
    ["Burg Cochem", "Bernkastel", "Ruwer", "Saar", "Obermosel"]),
  pfalz: rhineland("pfalz", "팔츠", "Pfalz", [7.94, 49.03, 8.42, 49.68], P.terracotta, [8.17, 49.35], "bottom",
    ["Mittelhaardt/Deutsche Weinstraße", "Südliche Weinstraße"]),
  rheinhessen: rhineland("rheinhessen", "라인헤센", "Rheinhessen", [7.86, 49.58, 8.39, 50.01], P.gold, [8.15, 49.82], "right",
    ["Bingen", "Nierstein", "Wonnegau"]),
  nahe: rhineland("nahe", "나헤", "Nahe", [7.53, 49.67, 7.96, 49.97], P.sage, [7.77, 49.82], "left", ["Nahetal"]),
  ahr: rhineland("ahr", "아르", "Ahr", [6.98, 50.5, 7.21, 50.56], P.wine, [7.09, 50.53], "top", ["Walporzheim/Ahrtal"]),
  mittelrhein: rhineland("mittelrhein", "미텔라인", "Mittelrhein", [7.22, 49.98, 7.87, 50.61], P.clay, [7.64, 50.21], "right", ["Loreley"]),
  // The seven regions outside Rheinland-Pfalz: no open vineyard register, so municipality outlines only.
  germany: {
    ...SHARED, id: "germany", name: "그 외 독일 산지", box: [7.5, 47.5, 15, 52.5], catchAll: true, overviewLabels: [],
    elevation: terrain("germany-terrain", GERMANY_BOUNDS, 11),
    boundary: {
      url: "/data/germany.geojson", color: P.stone, byOrigin: true, approx: true, maxzoom: 12,
      attribution: '<a href="https://doi.org/10.1038/s41597-022-01513-0">Candiago et al. 2022 · EU wine PDO inventory</a> · simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
    },
    areaLabel: "산지 참고 범위", legendLayers: ["germany-boundary-fill", "germany-boundary-outline"],
    areaLegend: {
      name: "독일 산지 참고 범위", title: "독일 산지 (g.U.) · 참고 범위",
      items: [[P.pine, "Rheingau"], [P.mutedWine, "Hessische Bergstraße"], [P.ochre, "Franken"], [P.clay, "Württemberg"],
        [P.slate, "Baden"], [P.olive, "Saale-Unstrut"], [P.mauve, "Sachsen"]],
      note: "2021년까지의 EU 자료를 시·읍·면 단위로 옮긴 참고 범위이며, 확대하면 숨깁니다. 실제 포도밭보다 훨씬 넓고 현재 생산 규정의 경계와 다를 수 있습니다. 색상은 품질 등급을 뜻하지 않습니다.",
    },
  },
} satisfies Record<string, RegionConfig>;
