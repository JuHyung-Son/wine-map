import { PALETTE as P } from "../map/cartography";
import type { RegionConfig, RegionId } from "../regions";
import type { BBox } from "../tree";

/**
 * AVA regions whose outlines come from content/us-avas.geojson (UC Davis AVA project, CC0).
 * App.tsx gives a region its own USGS 3DEP archive (ava-elevation.json). Without one, 3D is off unless `elevation` is set.
 */
function avaRegion(id: RegionId, name: string, color: string, box: BBox, more: Partial<RegionConfig> = {}): RegionConfig {
  return {
    id, name, box, avaColor: color, legendLayers: ["ava-fill", "ava-outline"],
    areaLabel: "AVA 구역", areaLegend: { name: "AVA", title: "AVA 구역", items: [[color, name]], note: "색상은 품질 등급을 뜻하지 않습니다." },
    appellationKind: "ava", appellationLabel: "AVA",
    overlays: [], chips: ["appellations"], features: [],
    terrain: { view3d: true, dem: true, analysis: false, profile: false },
    ...more,
  };
}

/** Mapzen relief of the contiguous states: every zoom to z9, z10 around the AVAs (cmd/great-southern-terrain us-ava). */
const CONUS_TERRAIN: NonNullable<RegionConfig["elevation"]> = {
  tiles: "/tiles/us-ava-terrain/{z}/{x}/{y}.png", bounds: [-125, 24.5, -66.9, 49.4], encoding: "terrarium", maxzoom: 10, tileSize: 256,
  attribution: '<a href="https://registry.opendata.aws/terrain-tiles/">Mapzen Terrain Tiles</a> · <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">USGS 3DEP/SRTM/GMTED2010 · NOAA ETOPO1</a>',
};

export const US_REGIONS = {
  "paso-robles": avaRegion("paso-robles", "파소 로블스", P.rose, [-120.98, 35.3, -120.16, 35.82], { parentAVA: "ava-9-84" }),
  "santa-barbara": avaRegion("santa-barbara", "샌타바버라", P.pine, [-120.48, 34.49, -119.9, 35.06]),
  "walla-walla": avaRegion("walla-walla", "왈라왈라 밸리", P.mauve, [-118.78, 45.81, -118.07, 46.23], { parentAVA: "ava-9-91", fillParentAVA: true }),
  "finger-lakes": avaRegion("finger-lakes", "핑거 레이크스", P.slate, [-77.88, 42.24, -76.07, 43.15], { parentAVA: "ava-9-34", fillParentAVA: true }),
  // Every AVA outside the named regions. The box is the contiguous states; Hawaii's one AVA opens from search or the AVA list.
  "us-ava": avaRegion("us-ava", "그 외 미국 AVA", P.sage, [-125, 24.5, -66.9, 49.4], { catchAll: true, overviewLabels: [], elevation: CONUS_TERRAIN }),
};
