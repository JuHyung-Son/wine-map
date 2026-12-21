import { expect, it } from "vitest";
import catalog from "../../../content/producers.json?raw";
import { book, matches } from "./book";
import { REGIONS } from "../regions";
import { estate } from "../singlefile/data";
import html from "../../p/demo.html?raw";

it("uses real producer coordinates and linked wines for the public sample only", () => {
  expect(html).toContain('name="robots" content="noindex, nofollow"');
  const producers = JSON.parse(catalog) as {name: string; region: string; lonlat: number[]; wines: unknown[]}[];
  expect(new Set(book.map(item => item.region)).size).toBe(8);
  for (const item of book) {
    const [west, south, east, north] = REGIONS[item.region].box;
    const [x,y] = item.lonlat;
    expect(x >= west && x <= east && y >= south && y <= north, item.name).toBe(true);
    if (item.name === "Singlefile Wines") {
      expect(item.lonlat).toEqual(estate.coordinates);
      expect(item.source).toBe(estate.wines[0].productUrl);
      continue;
    }
    const producer = producers.find(p => p.name === item.name && p.region === item.region);
    expect(producer?.lonlat).toEqual(item.lonlat);
    expect(producer?.wines).toContainEqual(expect.objectContaining({name: item.wine, source_url: item.source}));
  }
});

it("combines territory, grape and style filters including blends and empty results", () => {
  expect(book.filter(item => matches(item, {}))).toHaveLength(8);
  expect(book.filter(item => matches(item, {Country: "France", Grape: "Chardonnay", Style: "Sparkling"})))
    .toMatchObject([{name: "Louis Brochet"}]);
  expect(book.filter(item => matches(item, {Region: "Rhône Valley", Grape: "Viognier", Style: "Red"})))
    .toMatchObject([{name: "E. Guigal"}]);
  expect(book.filter(item => matches(item, {Country: "Italy", Style: "White"}))).toEqual([]);
});
