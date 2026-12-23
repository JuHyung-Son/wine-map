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

it("says when there are none, and after the record's last day", () => {
  setLocale("en");
  expect(render(season([]))).toContain("No storms nearby on this date.");
  expect(render(season([]))).toContain("No storms passed through this area in the 2023 season.");
  expect(render(season([], "2023-02-10"))).toContain("The record ends on 2023-02-10");
});

it.each([
  ["ko", "이 시각의 바람 자료는 아직 없습니다."], ["en", "No wind data for this time yet."], ["ja", "この時刻の風のデータはまだありません。"],
] as const)("says when nobody has wind for the moment in %s", async (locale, note) => {
  await setLocale(locale);
  expect(renderToStaticMarkup(<SkyLayers wind windStatus="missing" onWind={() => {}} tracks={false} cyclones={{ status: "none" }}
    onTracks={() => {}} instant={at} lat={0} lng={0} km={50} onPickTime={() => {}} onZoomOut={() => {}} />)).toContain(note);
});

it("offers no storm from before the first date the panel can show", () => {
  const moved = (iso: string): Cyclone => ({ ...gabrielle, time: gabrielle.time.map((_, i) => Date.parse(iso) / 1000 + i * 21600) });
  expect(render(season([moved("1980-12-20")]))).toMatch(/<button[^>]*disabled[^>]*>GABRIELLE/);
  expect(render(season([moved("1981-01-20")]))).not.toMatch(/<button[^>]*disabled[^>]*>GABRIELLE/);
});

it("judges nearness by what the map shows", () => {
  setLocale("en");
  const wide = (km: number) => renderToStaticMarkup(<SkyLayers wind={false} windStatus="ready" onWind={() => {}} tracks cyclones={season([gabrielle])}
    onTracks={() => {}} instant={at} lat={-30} lng={145} km={km} onPickTime={() => {}} onZoomOut={() => {}} />);
  expect(wide(50)).toContain("No storms nearby");
  expect(wide(3500)).not.toContain("No storms");
});
