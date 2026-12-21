import { api, type ClimatDetail } from "../api";
import { atlasStyle, climatSources, idsFilter, TERRAIN_EXAGGERATION } from "../map/style";

const wines = [
  { id: "gevrey-chambertin-premier-cru-champeaux", vintage: 2021, cuvee: "L’Aube" },
  { id: "morey-saint-denis-premier-cru-clos-des-ormes", vintage: 2022, cuvee: "Clairière" },
  { id: "chambolle-musigny-premier-cru-aux-beaux-bruns", vintage: 2022, cuvee: "La Soie" },
  { id: "vosne-romanee-premier-cru-aux-malconsorts", vintage: 2020, cuvee: "Le Soir" },
];

export type Site = Pick<ClimatDetail, "id" | "name" | "village" | "center" | "elev_min" | "elev_max" | "aspect" | "geology">
  & { vintage: number; cuvee: string; index: number };

export function loadSites(): Promise<Site[]> {
  return Promise.all(wines.map(async (wine, index) => {
    const {name, village, center, elev_min, elev_max, aspect, geology} = await api.climat(wine.id);
    return { ...wine, index, name, village, center, elev_min, elev_max, aspect, geology };
  }));
}

export const terrain = {source: "terrain", exaggeration: TERRAIN_EXAGGERATION};

export function estateStyle(origin: string) {
  const style = atlasStyle();
  // The estate draws its own terrain and hillshade, so keep only the atlas background.
  style.layers = style.layers.filter(layer => layer.type === "background");
  style.sources = climatSources(origin);
  style.terrain = terrain;
  const aoc = {source: "climats", "source-layer": "aoc"};
  style.layers.push(
    {id: "sun", type: "hillshade", source: "hillshade", paint: {
      "hillshade-illumination-anchor": "map", "hillshade-exaggeration": 0.72,
      "hillshade-shadow-color": "#504a37", "hillshade-highlight-color": "#fff9dc",
    }},
    {...aoc, id: "vineyards", type: "fill", paint: {
      "fill-color": ["match", ["get", "g"], 3, "#a45b48", 2, "#c49a52", "#899066"],
      "fill-opacity": 0.32, "fill-antialias": false,
    }},
    {...aoc, id: "outlines", type: "line", paint: {
      "line-color": "#614633", "line-opacity": 0.46, "line-width": 0.85,
    }},
    {...aoc, id: "selected", type: "fill", filter: idsFilter(wines.map(wine => wine.id)),
      paint: {"fill-color": "#811f39", "fill-opacity": 0.68}},
  );
  return style;
}
