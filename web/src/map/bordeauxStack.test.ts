import { expect, it } from "vitest";
import { bordeauxStack } from "./bordeauxStack";

it("lists every appellation on a point from the village up to the regional name", () => {
  expect(bordeauxStack([
    { id: "bx-haut-medoc", tier: 1, areaHa: 4600 },
    { id: "bx-pauillac", tier: 2, areaHa: 1200 },
    { id: "bx-pauillac", tier: 2, areaHa: 1200 },
    { id: "bx-bordeaux", tier: 0, areaHa: 50000 },
    { id: "bx-medoc", tier: 1, areaHa: 5800 },
  ]).map(hit => hit.id)).toEqual(["bx-pauillac", "bx-haut-medoc", "bx-medoc", "bx-bordeaux"]);
});

it("keeps overlapping peers of the same tier instead of dropping one", () => {
  expect(bordeauxStack([
    { id: "bx-sauternes", tier: 2, areaHa: 2200 },
    { id: "bx-barsac", tier: 2, areaHa: 600 },
  ]).map(hit => hit.id)).toEqual(["bx-barsac", "bx-sauternes"]);
});

it("returns nothing for an empty click", () => {
  expect(bordeauxStack([])).toEqual([]);
});
