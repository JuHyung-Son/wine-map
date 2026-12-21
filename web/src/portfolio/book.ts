import type { FeatureCollection, Point } from "geojson";
import type { RegionId } from "../regions";

export interface Listing {
  name: string;
  region: RegionId;
  area: string;
  country: string;
  lonlat: [number, number];
  wine: string;
  source: string;
  grapes: string[];
  style: "Red" | "White" | "Sparkling";
  note: string;
}

// A small editorial selection from content/producers.json, checked against the
// catalog in book.test.ts. Coordinates are producer locations, not vineyard pins.
export const book: Listing[] = [
  {
    name: "Domaine de la Romanée-Conti",
    region: "burgundy",
    area: "Burgundy",
    country: "France",
    lonlat: [4.95525, 47.161596],
    wine: "Échézeaux",
    source: "https://www.romanee-conti.fr/fr/9-grand-crus/2/echezeaux",
    grapes: ["Pinot Noir"],
    style: "Red",
    note: "Compare the slope and aspect of neighbouring climats along the Côte de Nuits.",
  },
  {
    name: "Louis Brochet",
    region: "champagne",
    area: "Champagne",
    country: "France",
    lonlat: [3.957073, 49.187632],
    wine: "Les Plantes Blanc de Blancs",
    source: "https://www.champagne-brochet.com/collection/signature/",
    grapes: ["Chardonnay"],
    style: "Sparkling",
    note: "Trace the slopes around Écueil on the Montagne de Reims.",
  },
  {
    name: "E. Guigal",
    region: "rhone",
    area: "Rhône Valley",
    country: "France",
    lonlat: [4.806858, 45.488181],
    wine: "Côte-Rôtie Château d'Ampuis",
    source: "https://www.guigal.com/vin/cote-rotie-chateau-dampuis/",
    grapes: ["Syrah", "Viognier"],
    style: "Red",
    note: "The steep slopes of the northern Rhône follow a narrow river valley.",
  },
  {
    name: "Vietti",
    region: "barolo",
    area: "Barolo",
    country: "Italy",
    lonlat: [7.979310000000001, 44.6241622],
    wine: "Barolo",
    source: "https://www.vietti.com/en/wines",
    grapes: ["Nebbiolo"],
    style: "Red",
    note: "The Langhe hillsides of Barolo rise from 170 to 540 metres south of Alba.",
  },
  {
    name: "Stag’s Leap Wine Cellars",
    region: "napa",
    area: "Napa Valley",
    country: "United States",
    lonlat: [-122.326, 38.3993],
    wine: "S.L.V. Cabernet Sauvignon",
    source: "https://www.stagsleapwinecellars.com/collection/slv-cabernet-sauvignon-collection/",
    grapes: ["Cabernet Sauvignon"],
    style: "Red",
    note: "Compare the valley floor with the steeper slopes on its eastern side.",
  },
  {
    name: "Kistler",
    region: "sonoma",
    area: "Sonoma",
    country: "United States",
    lonlat: [-122.86, 38.46],
    wine: "Durell Vineyard Chardonnay",
    source: "https://kistlervineyards.com/press/",
    grapes: ["Chardonnay"],
    style: "White",
    note: "Follow the Russian River Valley towards the Pacific to see where coastal and inland terrain meet.",
  },
  {
    name: "Cristom Vineyards",
    region: "willamette",
    area: "Willamette Valley",
    country: "United States",
    lonlat: [-123.120539, 45.034775],
    wine: "Eileen Vineyard Pinot Noir",
    source: "https://cristomvineyards.com/wp-content/uploads/2024/03/Cristom-Vineyards-Single-Vineyard-Pinot-Noir-Sell-Sheet-3.20.24.pdf",
    grapes: ["Pinot Noir"],
    style: "Red",
    note: "Explore the Eola-Amity Hills above the Willamette Valley floor.",
  },
];

export const filters = ["Country", "Region", "Grape", "Style"] as const;
export type Filters = Partial<Record<typeof filters[number], string>>;

export function matches(item: Listing, filter: Filters) {
  return (!filter.Country || item.country === filter.Country)
    && (!filter.Region || item.area === filter.Region)
    && (!filter.Grape || item.grapes.includes(filter.Grape))
    && (!filter.Style || item.style === filter.Style);
}

export function portfolioView(filter: Filters, selected?: Listing) {
  const results = book.filter(item => matches(item, filter));
  const pins: FeatureCollection<Point, {name: string; highlighted: boolean}> = {
    type: "FeatureCollection",
    features: (selected ? [selected] : results).map(item => ({
      type: "Feature",
      properties: {name: item.name, highlighted: !!selected},
      geometry: {type: "Point", coordinates: item.lonlat},
    })),
  };
  return {results, pins, destination: selected ?? results[0] ?? book[0]};
}
