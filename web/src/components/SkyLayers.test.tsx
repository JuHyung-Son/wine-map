import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import type { Cyclone } from "../map/cyclones";
import { SkyLayers } from "./SkyLayers";
import type { Cyclones } from "./useCyclones";

afterEach(() => { setLocale("ko"); });
const at = Date.parse("2023-02-13T00:00:00Z");
const gabrielle: Cyclone = { id: "g", name: "GABRIELLE", provisional: true, time: [at / 1000 - 21600, at / 1000 + 21600], lat: [-36, -38], lon: [176, 178], wind: [100, 60] };
const render = (cyclones: Cyclones, instant = at) => renderToStaticMarkup(<SkyLayers wind windStatus="far" onWind={() => {}} tracks cyclones={cyclones}
  onTracks={() => {}} instant={instant} lat={-39.6} lng={176.8} km={50} onPickTime={() => {}} onZoomOut={() => {}} />);
const season = (storms: Cyclone[], through = "2026-12-16"): Cyclones => ({ status: "ready", data: { season: 2023, updated: "2026-12-20", through: Date.parse(through) / 1000, storms } });

it.each([
  ["ko", "3등급", "2023 시즌에 이 주변을 지난 태풍", "최근 경로는 잠정값", "지도를 확대하면"],
  ["en", "Category 3", "Passed through this area in the 2023 season", "recent tracks are provisional", "Zoom in to see the wind."],
  ["ja", "カテゴリー3", "2023年シーズンにこの周辺を通った台風", "最近の経路は暫定値", "地図を拡大すると"],
] as const)("names nearby storms in %s", async (locale, ...labels) => {
  await setLocale(locale);
  const html = render(season([gabrielle]));
  for (const label of ["GABRIELLE", "NOAA IBTrACS", ...labels]) expect(html).toContain(label);
  if (locale !== "ko") expect(html).not.toMatch(/[가-힣]/);
});

it("says when there are none, before the record, and after its last day", () => {
  setLocale("en");
  expect(render(season([]))).toContain("No storms nearby on this date.");
  expect(render(season([]))).toContain("No storms passed through this area in the 2023 season.");
  expect(render({ status: "early" })).toContain("Storm records start in 1980.");
  expect(render(season([], "2023-02-10"))).toContain("The record ends on 2023-02-10");
});

it("judges nearness by what the map shows", () => {
  setLocale("en");
  const wide = (km: number) => renderToStaticMarkup(<SkyLayers wind={false} windStatus="ready" onWind={() => {}} tracks cyclones={season([gabrielle])}
    onTracks={() => {}} instant={at} lat={-30} lng={145} km={km} onPickTime={() => {}} onZoomOut={() => {}} />);
  expect(wide(50)).toContain("No storms nearby");
  expect(wide(3500)).not.toContain("No storms");
});
