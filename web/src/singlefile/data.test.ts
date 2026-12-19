import { expect, it } from "vitest";
import type { FeatureCollection, Point, Polygon, Position } from "geojson";
import raw from "../../public/data/great-southern-subregions.geojson?raw";
import { sitemapXML } from "../../seo";
import { cellarURL, estate, overviewURL, regions } from "./data";

it("keeps the preview out of the generated sitemap", () => {
  expect(sitemapXML()).not.toContain("/demo/singlefile");
});

it("lists five subregions, seven distinct vineyards and twelve product pages", () => {
  expect(regions.map(r => r.name)).toEqual(["Denmark", "Albany", "Mount Barker", "Porongurup", "Frankland River"]);
  const pins = regions.flatMap(r => r.vineyards);
  expect(pins).toHaveLength(7);
  expect(new Set(pins.map(p => p.name)).size).toBe(7);
  expect(new Set(pins.map(p => p.coordinates.join())).size).toBe(7);
  expect(pins.filter(p => !p.isApproximate)).toEqual([estate]);
  expect(estate).toMatchObject({ name: "Singlefile Vineyard", coordinates: [117.302386, -34.937485] });
  const wines = pins.flatMap(p => p.wines);
  expect(wines).toHaveLength(12);
  expect(new Set(wines.map(w => w.productUrl)).size).toBe(12);
  for (const wine of wines) {
    expect(wine.productUrl).toMatch(/^https:\/\/www\.singlefilewines\.com\/products\/.+/);
    expect(wine.productUrl).toContain(`/products/${wine.vintage}-`);
    expect(wine.bottleImage).toMatch(/^https:\/\/cdn\.shopify\.com\/s\/files\//);
    expect(wine.priceLabel).toMatch(/^A\$\d+$/);
    expect(wine.note.trim()).not.toBe("");
  }
  for (const url of [cellarURL, overviewURL, ...regions.map(r => r.story)])
    expect(url).toMatch(/^https:\/\/www\.singlefilewines\.com\/pages\/.+/);
});

function inside(ring: Position[], [x, y]: Position) {
  let result = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) result = !result;
  }
  return result;
}

const boundaries: FeatureCollection<Polygon | Point> = JSON.parse(raw);
for (const region of regions) {
  it(`places every ${region.name} pin inside the Wine Australia polygon`, () => {
    const polygon = boundaries.features.find(f => f.properties?.name === region.name && f.geometry.type === "Polygon");
    if (polygon?.geometry.type !== "Polygon") throw Error("Missing polygon");
    const [outer, ...holes] = polygon.geometry.coordinates;
    for (const pin of region.vineyards) {
      expect(inside(outer, pin.coordinates), pin.name).toBe(true);
      expect(holes.some(h => inside(h, pin.coordinates))).toBe(false);
    }
  });
}
