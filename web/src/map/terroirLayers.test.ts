import { expect, it } from "vitest";
import rawTerroir from "../../public/data/galicia-terroir.geojson?raw";
import type { FeatureCollection } from "geojson";
import { REGIONS } from "../regions";
import { terroirLayers } from "./terroirLayers";

it("loads expert geometry only on request, independent of the navigation region", () => {
  const regions = [REGIONS.rioja, REGIONS.galicia];
  expect(terroirLayers(regions, false)).toEqual({sources: {}, layers: []});
  const { sources, layers } = terroirLayers(regions, true);
  expect(Object.keys(sources)).toEqual(["galicia-terroir"]);
  expect(sources["galicia-terroir"]).toMatchObject({ attribution: expect.stringContaining("https://b2w.wine") });
  for (const layer of layers) {
    const shape = layer.id.includes("-river") ? "LineString" : "Point";
    expect(layer).toMatchObject({filter:["==", ["geometry-type"], shape]});
  }
});

it("matches all seven rivers and eight described viewpoints to the correct cards", () => {
  const data = REGIONS.galicia.terroir!;
  const { features }: FeatureCollection = JSON.parse(rawTerroir);
  expect(features).toHaveLength(15);
  expect(new Set(features.map(f => f.properties!.id))).toEqual(new Set(Object.keys(data.places)));
  const rivers = features.filter(f => f.geometry.type === "LineString");
  expect(rivers).toHaveLength(7);
  for (const {geometry, properties} of features) {
    const place = data.places[properties!.id];
    expect(properties).toMatchObject({name:place.name, source_url:data.source_url, source_type:"secondary"});
    if (geometry.type === "Point" || ["Río Miño","Río Tâmega","Río Umia"].includes(place.name)) {
      expect(place.note?.ko).toMatch(/[가-힣]/);
      expect(place.note?.ja).toMatch(/[ぁ-ん]/);
      expect(place.note?.en).toMatch(/[a-z]/);
    } else expect(place.note).toBeUndefined();
  }
});
