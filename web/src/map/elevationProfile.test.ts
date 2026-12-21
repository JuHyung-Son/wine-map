import {expect, it} from "vitest";
import type {Map as MLMap} from "maplibre-gl";
import {profileStats, terrainProfile} from "./elevationProfile";
import {metricScale, scaleDistance} from "./producerScale";

it("distinguishes total ascent from endpoint slope and rejects a zero length", () => {
  const points = [100, 120, 90, 110].map((elev,i) => ({elev, d: 10*i, lon: 0, lat: 0}));
  expect(profileStats({length:30, points, segments:[]})).toMatchObject({
    lo:90, hi:120, gain:40, grade:expect.closeTo(18.435, 3),
  });
  expect(profileStats({length:0, points, segments:[]})).toBeNull();
});

it("undoes terrain exaggeration without inventing elevations for missing coverage", () => {
  const map = {
    getTerrain: () => ({exaggeration:1.6}), areTilesLoaded: () => true,
    queryTerrainElevation: ([x]:number[]) => x > 1 ? null : 160,
  } as unknown as MLMap;
  const p = terrainProfile(map, [[0,0],[0.001,0]], [-1,-1,2,2]);
  expect(p.length).toBeCloseTo(111.2, 1);
  expect(profileStats(p)).toMatchObject({lo:100, hi:100, gain:0, grade:0});
  expect(terrainProfile(map, [[1,0],[1.001,0]], [-1,-1,2,2]).points).toEqual([]);
});

it("measures the full metric bar width for producer thresholds", () => {
  const map = {
    getContainer: () => ({clientWidth:375,clientHeight:812}),
    unproject: ([x]: number[]) => ({x, distanceTo: (other:{x:number}) => (other.x-x)*5}),
  } as unknown as MLMap;
  expect(metricScale).toEqual({unit:"metric",maxWidth:90});
  expect(scaleDistance(map)).toBe(450);
});
