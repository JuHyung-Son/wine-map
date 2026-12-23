import { expect, it } from "vitest";
import type { FeatureCollection } from "geojson";
import { MAX_BOUNDS } from "../map/style";
import { SOURCE_COLORS } from "../map/cartography";
import { SOUTH_AMERICA_BOUNDS, SOUTH_AMERICA_REGIONS } from "./south-america";
import maipo from "../../public/data/maipo.geojson?raw";
import maipoAreas from "../../public/data/maipo-areas.geojson?raw";
import colchagua from "../../public/data/colchagua.geojson?raw";
import colchaguaAreas from "../../public/data/colchagua-areas.geojson?raw";
import chile from "../../public/data/chile-wine.geojson?raw";
import chileAreas from "../../public/data/chile-wine-areas.geojson?raw";
import mendoza from "../../public/data/mendoza.geojson?raw";
import uco from "../../public/data/uco-valley.geojson?raw";
import argentina from "../../public/data/argentina-wine.geojson?raw";

const FILES = {
  maipo: [maipo, 1, maipoAreas, 13], colchagua: [colchagua, 1, colchaguaAreas, 12], "chile-wine": [chile, 27, chileAreas, 53],
  mendoza: [mendoza, 1, null, 0], "uco-valley": [uco, 1, null, 0], "argentina-wine": [argentina, 10, null, 0],
} as const;
const polygons = (raw: string) => (JSON.parse(raw) as FeatureCollection).features.filter(f => f.geometry.type !== "Point");
const holds = ([w, s, e, n]: readonly number[], [x0, y0, x1, y1]: readonly number[]) => w <= x0 && s <= y0 && e >= x1 && n >= y1;

it.each(Object.entries(FILES))("draws every %s outline once, in a legend colour, inside the camera limits", (id, [raw, count, areas, units]) => {
  const region = SOUTH_AMERICA_REGIONS[id as keyof typeof FILES];
  const outlines = polygons(raw);
  expect(new Set(outlines.map(f => f.properties!.id)).size).toBe(count);
  const legend = region.areaLegend.items.map(([color]) => color);
  for (const { properties: p } of outlines) {
    expect(holds(MAX_BOUNDS, p!.bbox), p!.name).toBe(true);
    expect(holds(SOUTH_AMERICA_BOUNDS, p!.bbox), p!.name).toBe(true);
    expect(legend, p!.name).toContain(SOURCE_COLORS[p!.color]);
    // Rapa Nui and the Copiapó highlands are the only parts outside a camera box.
    if (!["cl-rapa-nui", "cl-copiapo", "cl-huasco"].includes(p!.id)) expect(holds(region.box, p!.bbox), p!.name).toBe(true);
    if (p!.id !== "cl-rapa-nui") expect(holds(region.elevation!.bounds, p!.bbox), p!.name).toBe(true);
  }
  expect(!!region.geographicalBoundaries).toBe(areas !== null);
  if (areas) {
    const ids = new Set(outlines.map(f => f.properties!.id));
    const rows = polygons(areas);
    expect(rows).toHaveLength(units);
    for (const { properties: p } of rows) expect(ids.has(p!.origin_id), p!.name).toBe(true);
  }
});
