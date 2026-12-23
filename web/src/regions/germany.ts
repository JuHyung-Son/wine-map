import { PALETTE as P } from "../map/cartography";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

const GERMANY_BOUNDS: BBox = [6.2, 47.4, 15.1, 52.6];
const EU = '<a href="https://doi.org/10.1038/s41597-022-01513-0">Candiago et al. 2022 · EU wine PDO inventory</a> · simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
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

/** The two outline sources of scripts/build_germany.py. Rheinland-Pfalz has terrain of its own; the national archive stops at z11 to keep its size down. */
const REGISTER = {
  elevation: terrain("rhineland-terrain", [6.3, 49.0, 8.5, 50.65], 13),
  boundary: { attribution: LWK, labelMaxzoom: 14 },
  areaLabel: "산지 경계", legend: "독일 산지", title: "독일 산지 (g.U.)",
  note: "라인란트-팔츠 농업회의소 명부(2021-10-06)에 등록된 밭을 감싸 단순하게 그린 외곽선입니다. 밭 사이의 틈을 메워 실제 포도밭보다 넓고, 농업회의소가 발표한 경계가 아닙니다. 색상은 품질 등급을 뜻하지 않습니다.",
};
const MUNICIPAL = {
  elevation: terrain("germany-terrain", GERMANY_BOUNDS, 11),
  boundary: { attribution: EU, approx: true, maxzoom: 12 },
  areaLabel: "산지 참고 범위", legend: "독일 산지 참고 범위", title: "독일 산지 (g.U.) · 참고 범위",
  note: "2021년까지의 EU 자료를 시·읍·면 단위로 옮긴 참고 범위이며, 확대하면 숨깁니다. 실제 포도밭보다 훨씬 넓고 현재 생산 규정의 경계와 다를 수 있습니다. 색상은 품질 등급을 뜻하지 않습니다.",
};

function region(source: typeof REGISTER | typeof MUNICIPAL, id: RegionId, name: string, latin: string, box: BBox, color: string,
  center: [number, number], overviewAnchor: RegionConfig["overviewAnchor"]): RegionConfig {
  return {
    ...SHARED, id, name, box, overviewAnchor, elevation: source.elevation,
    overviewLabels: [{ id: "origin", name, center }],
    boundary: { url: `/data/${id}.geojson`, byOrigin: true, color, ...source.boundary },
    areaLabel: source.areaLabel, legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: { name: source.legend, title: source.title, items: [[color, latin]], note: source.note },
  };
}

/** The curated German regions. The first box that contains the camera names the region, and Baden's box reaches over several others, so it comes last. */
export const GERMANY_REGIONS = {
  mosel: region(REGISTER, "mosel", "모젤", "Mosel", [6.35, 49.54, 7.57, 50.36], P.slate, [6.95, 49.9], "left"),
  pfalz: region(REGISTER, "pfalz", "팔츠", "Pfalz", [7.94, 49.03, 8.42, 49.68], P.terracotta, [8.17, 49.35], "bottom"),
  rheinhessen: region(REGISTER, "rheinhessen", "라인헤센", "Rheinhessen", [7.86, 49.58, 8.39, 50.01], P.ochre, [8.15, 49.82], "left"),
  nahe: region(REGISTER, "nahe", "나헤", "Nahe", [7.53, 49.67, 7.96, 49.97], P.mauve, [7.77, 49.82], "right"),
  ahr: region(REGISTER, "ahr", "아르", "Ahr", [6.98, 50.5, 7.21, 50.56], P.mutedWine, [7.09, 50.53], "top"),
  // The outline also has a small part near Kassel, about 150 km to the north-east, which the box leaves out.
  rheingau: region(MUNICIPAL, "rheingau", "라인가우", "Rheingau", [7.76, 49.96, 8.48, 50.16], P.olive, [8.11, 50.06], "bottom"),
  franken: region(MUNICIPAL, "franken", "프랑켄", "Franken", [9.01, 49.31, 10.97, 50.21], P.bronze, [10.0, 49.8], "right"),
  baden: region(MUNICIPAL, "baden", "바덴", "Baden", [7.5, 47.52, 10.17, 49.8], P.sage, [8.17, 48.55], "right"),
} satisfies Record<string, RegionConfig>;
