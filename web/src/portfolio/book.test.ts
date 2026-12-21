import { expect, it } from "vitest";
import catalog from "../../../content/producers.json?raw";
import { book, matches, portfolioView } from "./book";
import { REGIONS } from "../regions";
import html from "../../p/demo.html?raw";

it("uses real producer coordinates and linked wines for the public sample only", () => {
  expect(html).toContain('name="robots" content="noindex, nofollow"');
  const producers = JSON.parse(catalog) as {name: string; region: string; lonlat: number[]; wines: unknown[]}[];
  expect(new Set(book.map(item => item.region)).size).toBe(7);
  for (const item of book) {
    const [west, south, east, north] = REGIONS[item.region].box;
    const [x,y] = item.lonlat;
    expect(x >= west && x <= east && y >= south && y <= north, item.name).toBe(true);
    const producer = producers.find(p => p.name === item.name && p.region === item.region);
    expect(producer?.lonlat).toEqual(item.lonlat);
    expect(producer?.wines).toContainEqual(expect.objectContaining({name: item.wine, source_url: item.source}));
  }
});

it("combines territory, grape and style filters including blends and empty results", () => {
  expect(book.filter(item => matches(item, {}))).toHaveLength(7);
  expect(book.filter(item => matches(item, {Country: "France", Grape: "Chardonnay", Style: "Sparkling"})))
    .toMatchObject([{name: "Louis Brochet"}]);
  expect(book.filter(item => matches(item, {Region: "Rhône Valley", Grape: "Viognier", Style: "Red"})))
    .toMatchObject([{name: "E. Guigal"}]);
  expect(book.filter(item => matches(item, {Country: "Italy", Style: "White"}))).toEqual([]);
});

it("shows only the filtered portfolio, isolates a selection and restores the list on Back", () => {
  const filter = {Country: "France"};
  const list = portfolioView(filter);
  expect(list.pins.features.map(pin => pin.properties.name)).toEqual([
    "Domaine de la Romanée-Conti", "Louis Brochet", "E. Guigal",
  ]);
  expect(list.pins.features.every(pin => !pin.properties.highlighted)).toBe(true);
  const guigal = list.results.find(item => item.name === "E. Guigal")!;
  const details = portfolioView(filter, guigal);
  expect(details.destination).toBe(guigal);
  expect(details.pins.features).toMatchObject([{
    properties: {name: "E. Guigal", highlighted: true},
    geometry: {coordinates: guigal.lonlat},
  }]);
  expect(portfolioView(filter, undefined).pins).toEqual(list.pins);
  expect(portfolioView({Country: "Italy", Style: "White"}).pins.features).toEqual([]);
});
