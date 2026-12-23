import { PALETTE as P } from "../map/cartography";
import { ORIGINS } from "../origins";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

const AUSTRIA_BOUNDS: BBox = [9.3, 46.2, 17.4, 49.2];
const PDO_NOTE = "2021년까지의 EU 자료를 게마인데(시·읍·면) 단위로 그리고 단순화한 참고 경계입니다. 법정 경계나 실제 포도밭이 아니며, 확대하면 숨깁니다. 색상은 품질 등급을 뜻하지 않습니다.";

type Geography = NonNullable<RegionConfig["geographicalBoundaries"]>;
/** Registered single vineyards (Rieden) of one file; NÖ and Burgenland publish separate registers. */
const rieden = (file: string, state: string, page: string, legend: Geography["legend"]): Geography => ({
  id: `${file}-rieden`, url: `/data/${file}-rieden.geojson`, minzoom: 10, compactLabels: true, fillOpacity: 0.18, legend,
  attribution: `<a href="${page}">${state}</a>, simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>`,
});
const lowerAustrianRieden = (file: string) => rieden(file, "Datenquelle: Land Niederösterreich – data.noe.gv.at",
  "https://www.noe.gv.at/noe/OGD_Detailseite.html?id=a22e57c2-bbb0-4fb9-a731-b7f675e48476", {
    name: "Ried", title: "Ried · 니더외스터라이히", items: [[P.ochre, "Wachau"], [P.pine, "Kamptal"], [P.mutedWine, "Kremstal"], [P.gold, "Weinviertel"],
      [P.olive, "Wagram"], [P.slate, "Traisental"], [P.terracotta, "Carnuntum"], [P.mauve, "Thermenregion"]],
    note: "니더외스터라이히주가 공개한 단일 포도밭(Ried) 경계입니다. 색은 와인법이 정한 게마인데별 소속 산지를 나타냅니다. 하위 밭(Subriede)은 따로 그립니다. 품질 등급이나 소유 경계가 아닙니다.",
  });

/** Wine PDOs drawn by municipality (scripts/build_austria.py); every outline is approximate. */
function austrianRegion(id: RegionId, name: string, box: BBox, color: string, items: [string, string][], more: Partial<RegionConfig>): RegionConfig {
  return {
    id, name, box,
    boundary: {
      url: `/data/${id}.geojson`, color, approx: true, maxzoom: 12, byOrigin: items.length > 1,
      attribution: '<a href="https://doi.org/10.1038/s41597-022-01513-0">Candiago et al. 2022 · EU wine PDO inventory</a> · simplified · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
    },
    areaLabel: "산지 참고 범위", areaHint: "", legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`],
    areaLegend: { name: "오스트리아 산지", title: "오스트리아 산지 (g.U.)", items, note: PDO_NOTE },
    planBackground: {
      id: "austria-plan", tiles: "/ign/maps/austria-plan/{z}/{x}/{y}", bounds: AUSTRIA_BOUNDS, maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    },
    satelliteBackground: {
      id: "austria-imagery", tiles: "/ign/maps/at-imagery/{z}/{x}/{y}", bounds: [9.5, 46.35, 17.2, 49.05], maxzoom: 19,
      attribution: '© <a href="https://basemap.at">basemap.at</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
    },
    // One archive for the wine-growing east; Austria's alpine west has no relief.
    elevation: {
      tiles: "/tiles/austria-terrain/{z}/{x}/{y}.png", bounds: [14.7, 46.5, 17.3, 49.0],
      encoding: "terrarium", maxzoom: 13, tileSize: 256,
      attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">© offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich · European Union, Copernicus EU-DEM · USGS SRTM/GMTED2010 · NOAA ETOPO1</a>',
    },
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
    overlays: [], chips: ["origin"], appellationKind: "none", features: [],
    ...more,
  };
}

const core = (id: RegionId, name: string, latin: string, box: BBox, color: string, center: [number, number], overviewAnchor: RegionConfig["overviewAnchor"]) =>
  austrianRegion(id, name, box, color, [[color, latin]], {
    geographicalBoundaries: lowerAustrianRieden(id),
    overviewAnchor, overviewLabels: [{ id: "origin", name, center }], originClassification: ORIGINS[id],
  });

export const AUSTRIA_REGIONS = {
  wachau: core("wachau", "바하우", "Wachau", [15.25, 48.26, 15.62, 48.45], P.ochre, [15.4228, 48.3544], "left"),
  kamptal: core("kamptal", "캄프탈", "Kamptal", [15.52, 48.38, 15.8, 48.6], P.pine, [15.6757, 48.4896], "top"),
  kremstal: core("kremstal", "크렘스탈", "Kremstal", [15.46, 48.31, 15.76, 48.51], P.mutedWine, [15.6347, 48.4092], "right"),
  // Every PDO outside the named regions, from Weinviertel to the federal states that contain them.
  austria: austrianRegion("austria", "그 외 오스트리아 산지", [9.5, 46.35, 17.2, 49.05], P.stone, [
    [P.gold, "Weinviertel"], [P.olive, "Wagram"], [P.slate, "Traisental"], [P.terracotta, "Carnuntum"], [P.mauve, "Thermenregion"],
    [P.wine, "Wien"], [P.clay, "Leithaberg"], [P.pine, "Neusiedlersee"], [P.mutedWine, "Mittelburgenland"], [P.bronze, "Eisenberg"],
    [P.sage, "Vulkanland Steiermark"], [P.ochre, "Südsteiermark"], [P.slate, "Weststeiermark"], [P.stone, "연방주 단위 원산지 · 외곽선만"],
  ], {
    catchAll: true, overviewLabels: [],
    geographicalBoundaries: lowerAustrianRieden("niederoesterreich"),
    moreGeographicalBoundaries: [rieden("burgenland", "© Amt der Burgenländischen Landesregierung",
      "https://geometadatensuche.inspire.gv.at/metadatensuche/srv/api/records/0d85d834-248b-41d6-b645-b95f57b1e2b3", {
        name: "Ried", title: "Ried · 부르겐란트", items: [[P.stone, "Ried"]],
        note: "부르겐란트주가 공개한 단일 포도밭(Ried) 경계입니다. 원본에 소속 산지가 없어 색으로 구분하지 않습니다. 하위 밭(Subriede)은 상위 밭 위에 겹쳐 그립니다. 품질 등급이나 소유 경계가 아닙니다.",
      })],
  }),
};
