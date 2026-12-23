import { PALETTE as P } from "../map/cartography";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

/** Keys of the `kind` colours written by scripts/build_italy_national.py. */
const KINDS: Record<"DOCG" | "DOC" | "IGT", [string, string]> = {
  DOCG: [P.mutedWine, "DOCG"], DOC: [P.ochre, "DOC"], IGT: [P.slate, "IGT · 외곽선"],
};
const TOSCANA = '<a href="https://www502.regione.toscana.it/geoscopio/download/tematici/zone_prod_vini/zone_prod_vini.zip">Regione Toscana · Zone di produzione vini · CC BY 4.0</a>';
const PIEMONTE = '<a href="https://www.geoportale.piemonte.it/geonetwork/geonetwork/api/records/r_piemon:bb722e24-ed1e-4b00-8fb0-6a205fbbda67">Regione Piemonte · DOC/DOCG production zones · CC BY 4.0</a>';
const BOLZANO = '<a href="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:DOCAndIGTZones">Provincia autonoma di Bolzano · DOC and IGT zones · CC0</a>';
const EU = '<a href="https://doi.org/10.6084/m9.figshare.c.5877659.v1">Candiago et al. (2022) · EU_PDO · CC BY 4.0</a>';
const NOTE = "색은 DOCG·DOC·IGT 표기를 구분하며 품질 순위가 아닙니다. 주정부 GIS가 없는 산지는 지자체 단위로 옮긴 참고 경계여서 실제 생산 구역보다 넓을 수 있습니다. 포도밭·소유 경계가 아닙니다.";

type Background = NonNullable<RegionConfig["satelliteBackground"]>;
/** Shared by every Tuscan region. The sea and the land beyond the region are transparent. */
export const TOSCANA_IMAGERY: Background = {
  id: "it-toscana-imagery", tiles: "/ign/maps/it-toscana-imagery/{z}/{x}/{y}", bounds: [10.3, 42.9, 12.0, 44.1], maxzoom: 19,
  attribution: '<a href="https://www.regione.toscana.it/-/ortofoto">Regione Toscana · ortofoto 2021, 20 cm · CC BY 4.0</a>',
};
/** Transparent beyond the province. */
const ALTO_ADIGE_IMAGERY: Background = {
  id: "it-alto-adige-imagery", tiles: "/ign/maps/it-alto-adige-imagery/{z}/{x}/{y}", bounds: [10.35, 46.17, 12.53, 47.15], maxzoom: 19,
  attribution: '<a href="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Orthoimagery:Aerial-2023-RGB">Provincia autonoma di Bolzano · Orthofoto 2023, 20 cm</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>',
};
/** The whole country, below the regional orthophotos. Veneto's own are "AGEA, all rights reserved" (docs/italy-sources-2026-12-22.md). */
const ITALY_IMAGERY: Background = {
  id: "italy-imagery", tiles: "/ign/maps/world/{z}/{x}/{y}", bounds: [6.6, 35.4, 18.6, 47.2], maxzoom: 18,
  attribution: "Source: Esri, Microsoft, Vantor, Earthstar Geographics, and the GIS User Community",
};

/**
 * The four new Italian regions and the national layer. `base` is ITALY_EXPLORATION, passed in because
 * regions.ts imports this file. It carries the plan background, context map and italy-terrain, which
 * already cover the whole country.
 */
export function italyRegions(base: Partial<RegionConfig>) {
  const region = (id: RegionId, name: string, box: BBox, attribution: string[], kinds: (keyof typeof KINDS)[], more: Partial<RegionConfig>) => ({
    ...base, id, name, box,
    boundary: { url: `/data/${id}.geojson`, byOrigin: true, overlapping: true, color: P.ochre, attribution: attribution.join(" · "),
      // Most of these zones have no finer units to take over the names from z11.
      ...(id === "alto-adige" ? {} : { labelMaxzoom: 14 }) },
    legendLayers: [`${id}-boundary-fill`, `${id}-boundary-outline`], areaLabel: "산지·지리 구역", areaHint: "",
    areaLegend: { name: "산지 경계", title: "산지 경계", items: kinds.map(k => KINDS[k]), note: NOTE },
    ...more,
  }) as RegionConfig;
  const label = (name: string, center: [number, number]) => ({ overviewLabels: [{ id: "origin", name, center }] });
  // Boxes frame the zones that name the region. A few neighbours run past them: Terratico di Bibbona to the north of
  // Bolgheri, the province-wide Mitterberg IGT around Alto Adige.
  return {
    montalcino: region("montalcino", "몬탈치노", [11.33, 42.94, 11.61, 43.13], [TOSCANA], ["DOCG", "DOC"], { ...label("몬탈치노", [11.488, 43.059]), satelliteBackground: TOSCANA_IMAGERY }),
    bolgheri: region("bolgheri", "볼게리", [10.47, 42.91, 10.81, 43.31], [TOSCANA], ["DOCG", "DOC"], { ...label("볼게리", [10.598, 43.179]), satelliteBackground: TOSCANA_IMAGERY }),
    "alto-adige": region("alto-adige", "알토 아디제", [10.73, 46.11, 11.71, 46.81], [BOLZANO, EU], ["DOC", "IGT"], {
      ...label("알토 아디제", [11.416, 46.696]), satelliteBackground: ALTO_ADIGE_IMAGERY,
      geographicalBoundaries: {
        id: "alto-adige-uga", url: "/data/alto-adige-uga.geojson", compactLabels: true,
        attribution: '<a href="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:AdditionalGeographicalLocations">Provincia autonoma di Bolzano · Additional geographical units · CC0</a>',
        legend: { name: "UGA", title: "UGA · 지리 구분", items: [[P.mauve, "UGA · 지리 구분"]], note: "UGA는 생산 규정에 이름이 오른 추가 지리 단위입니다. 품질 등급이나 소유 경계가 아닙니다." },
      },
      // Most Vigne are 1-5 ha: a few pixels before z12.
      moreGeographicalBoundaries: [{
        id: "alto-adige-vigna", url: "/data/alto-adige-vigna.geojson", minzoom: 12, labelMinzoom: 13, compactLabels: true, color: P.terracotta, labelColor: P.cream, fillOpacity: 0.3,
        attribution: '<a href="https://geonetwork1.civis.bz.it/geonetwork/srv/api/records/p_bz:Agriculture:VineyardMentions">Provincia autonoma di Bolzano · Vigna mentions · CC0</a>',
        legend: { name: "Vigna", title: "Vigna · 등록 포도밭", items: [[P.terracotta, "Vigna · 등록 포도밭"]], note: "Vigna는 볼차노 자치도 목록에 이름이 등록된 포도밭입니다. 2021년 12월 목록이라 이후 등록된 이름은 없습니다. 품질 등급이나 소유 경계가 아닙니다." },
      }],
    }),
    valpolicella: region("valpolicella", "발폴리첼라", [10.79, 45.34, 11.34, 45.70], [EU], ["DOCG", "DOC"], { ...label("발폴리첼라", [10.905, 45.548]), satelliteBackground: ITALY_IMAGERY }),
    "italy-wine": region("italy-wine", "그 외 이탈리아 산지", [6.80, 35.45, 18.55, 46.85], [TOSCANA, PIEMONTE, EU], ["DOCG", "DOC", "IGT"], {
      catchAll: true, overviewLabels: [], satelliteBackground: ITALY_IMAGERY,
      geographicalBoundaries: {
        id: "italy-subzones", url: "/data/italy-subzones.geojson", compactLabels: true, attribution: [TOSCANA, PIEMONTE].join(" · "),
        legendOrigins: { chianti: "Chianti", "val-d-arno-di-sopra": "Valdarno di Sopra", "barbera-d-asti": "Barbera d'Asti" },
        legend: { name: "Sottozona", title: "Sottozona · 하위 구역", items: [[P.pine, "Sottozona"]], note: "Sottozona는 생산 규정에 정해진 하위 구역입니다. 품질 등급이나 소유 경계가 아닙니다." },
      },
    }),
  };
}
