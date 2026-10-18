import { describe, expect, it } from "vitest";
import { canopyTriangles, readCanopy } from "./canopyData";

const fixture = () => ({version:1,gridSize:200,cellMeters:5,bounds:[4,47,5,48],samples:[[0,4.1,47.1,12],[1,4.2,47.1,13],[200,4.1,47.2,14],[201,4.2,47.2,15]]});
describe("classified canopy grid", () => {
  it("connects adjacent vegetation samples only", () => {
    expect(canopyTriangles(readCanopy(fixture()))).toEqual([0,1,2,1,3,2]);
    const d=fixture(); d.samples.splice(1,1);
    expect(canopyTriangles(readCanopy(d))).toEqual([]);
  });
  it("rejects duplicate indices, invalid heights and coordinates", () => {
    for (const sample of [[0,4.1,47.1,10],[2,4.1,47.1,0],[2,4.1,47.1,NaN],[2,6,47.1,10]]) {
      const d=fixture();d.samples.push(sample);
      expect(()=>readCanopy(d)).toThrow();
    }
  });
  it("does not join the east edge to the next row", () => {
    const d=fixture();d.samples=[[199,4.1,47.1,12],[200,4.2,47.1,13],[399,4.1,47.2,14]];
    expect(canopyTriangles(readCanopy(d))).toEqual([]);
  });
});

const files=import.meta.glob("../../../.data/build/canopy-grand-cru/*.json",{eager:true,import:"default"});
// Generated IGN assets are external build data; validate them when provisioned.
it.skipIf(Object.keys(files).length === 0)("validates all 59 generated grids and their recorded provenance", async () => {
  const index=readCanopyIndex(files["../../../.data/build/canopy-grand-cru/index.json"]);
  expect(index).toHaveLength(59);
  for(const tile of index) {
    const asset=files[`../../../.data/build/canopy-grand-cru/${tile.id}.json`] as {provenance:{classification:number;points:string;points_sha256:string}};
    const data=readCanopy(asset);
    expect(data.samples).toHaveLength(tile.samples);
    expect(data.bounds).toEqual(tile.bounds);
    expect(asset.provenance.classification).toBe(5);
    expect(asset.provenance.points).toMatch(/^https:\/\/data.geopf.fr\//);
    expect(asset.provenance.points_sha256).toMatch(/^[a-f0-9]{64}$/);
  }
});

import { readCanopyIndex, visibleCanopy } from "./canopyData";
it("selects only visible nonempty tiles at the supported zoom and pitch", () => {
  const tiles=readCanopyIndex([{id:"0001-0001",bounds:[4,47,5,48],samples:4},{id:"0002-0001",bounds:[5,47,6,48],samples:0}]);
  expect(visibleCanopy(tiles,[4.2,47.2,4.8,47.8],14,20)).toEqual([tiles[0]]);
  expect(visibleCanopy(tiles,[6,49,7,50],14,20)).toEqual([]);
  expect(visibleCanopy(tiles,[4,47,6,48],13,20)).toEqual([]);
  expect(visibleCanopy(tiles,[4,47,6,48],14,0)).toEqual([]);
  expect(()=>readCanopyIndex([tiles[0],tiles[0]])).toThrow();
  expect(()=>readCanopyIndex([{...tiles[0],id:"../status"}])).toThrow();
});
