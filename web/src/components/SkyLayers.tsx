import { useEffect, useRef } from "react";
import { translate, useLocale } from "../locale";
import { CATEGORIES, closestApproaches, cycloneAt, cycloneCategory, cycloneLabel, distanceKm, recordedInstant, type Cyclone } from "../map/cyclones";
import { FIRST_WEATHER_DATE, solarClock } from "../map/sunlight";
import type { Cyclones } from "./useCyclones";
import type { WindStatus } from "./WindFlow";

interface Props {
  wind: boolean;
  windStatus: WindStatus;
  onWind: (on: boolean) => void;
  tracks: boolean;
  cyclones: Cyclones;
  onTracks: (on: boolean) => void;
  instant: number;
  lat: number;
  lng: number;
  /** From the map centre to its corner. */
  km: number;
  onPickTime: (instant: number) => void;
  onZoomOut: () => void;
}

// At least this far around the centre, and as far as the map shows; a tilted map reaches the horizon.
const ACTIVE_KM = 2000, SEASON_KM = 500, FARTHEST_KM = 5000, SEASON_COUNT = 6;
const WIND_NOTES: Record<WindStatus, string> = {
  loading: "바람 불러오는 중…",
  ready: "넓은 격자의 바람을 이어 그린 흐름입니다. 골짜기 바람은 나타나지 않습니다.",
  missing: "이 시각의 바람 자료는 아직 없습니다.",
  error: "바람을 불러올 수 없습니다.",
  far: "지도를 확대하면 바람이 표시됩니다.",
};

/** Wind flow and cyclone tracks for a dated hour. */
export function SkyLayers({ wind, windStatus, onWind, tracks, cyclones, onTracks, ...place }: Props) {
  useLocale();
  const section = useRef<HTMLDivElement>(null);
  // What a toggle reveals can be below the card's fold.
  const revealing = useRef(false);
  useEffect(() => {
    if (!revealing.current) return;
    section.current?.scrollIntoView({ block: "nearest" });
    revealing.current = tracks && cyclones.status === "loading";
  }, [wind, tracks, cyclones.status]);
  return (
    <div className="sunlight-sky" ref={section}>
      <div className="sunlight-sky-toggles">
        <button type="button" aria-pressed={wind} onClick={() => { revealing.current = !wind; onWind(!wind); }}>{translate("바람 흐름")}</button>
        <button type="button" aria-pressed={tracks} onClick={() => { revealing.current = !tracks; onTracks(!tracks); }}>{translate("태풍 경로")}</button>
      </div>
      {wind && <p role="status">{translate(WIND_NOTES[windStatus])}</p>}
      {tracks && <Tracks cyclones={cyclones} {...place} />}
    </div>
  );
}

function Tracks({ cyclones, instant, lat, lng, km: visible, onPickTime, onZoomOut }: Pick<Props, "cyclones" | "instant" | "lat" | "lng" | "km" | "onPickTime" | "onZoomOut">) {
  const locale = useLocale();
  if (cyclones.status !== "ready") {
    return <p role="status">{translate(cyclones.status === "error" ? "태풍 경로를 불러올 수 없습니다." : "태풍 경로 불러오는 중…")}</p>;
  }
  const { data } = cyclones;
  const within = (least: number) => Math.min(FARTHEST_KM, Math.max(least, visible));
  const shown = recordedInstant(data, instant);
  const active = data.storms.flatMap(storm => cycloneAt(storm, shown) ?? [])
    .map(position => ({ ...position, km: distanceKm(lat, lng, position.lat, position.lng) }))
    .filter(position => position.km <= within(ACTIVE_KM)).sort((a, b) => a.km - b.km);
  const season = closestApproaches(data.storms, lat, lng, within(SEASON_KM)).slice(0, SEASON_COUNT);
  const name = (storm: Cyclone) => cycloneLabel(storm.name) || translate("이름 없음");
  const day = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <div className="sunlight-tracks">
      {shown < instant && <p>{translate(`기록이 ${new Date(data.through * 1000).toISOString().slice(0, 10)}까지라서 그날의 위치를 표시합니다.`)}</p>}
      {active.length ? (
        <ul>
          {active.map(({ storm, wind, km }) => (
            <li key={storm.id}><i style={{ background: cycloneCategory(wind).color }} />
              <strong>{name(storm)}</strong> {translate(cycloneCategory(wind).label)} · {Math.round(km).toLocaleString(locale)} km</li>
          ))}
        </ul>
      ) : <p role="status">{translate("이 날짜에는 주변에 태풍이 없습니다.")}</p>}
      {season.length > 0 ? <>
        <p>{translate(`${data.season} 시즌에 이 주변을 지난 태풍`)}</p>
        <div className="sunlight-events">
          {season.map(({ storm, time, km }) => (
            <button key={storm.id} type="button" title={`${Math.round(km)} km`} disabled={solarClock(time, lng).date < FIRST_WEATHER_DATE}
              onClick={() => onPickTime(time)}>{name(storm)} {day.format(time)}</button>
          ))}
        </div>
      </> : <p>{translate(`${data.season} 시즌에 이 주변을 지난 태풍이 없습니다.`)}</p>}
      <div className="sunlight-scale" role="img" aria-label={translate("색은 최대풍속 등급입니다. TD 열대저압부, TS 열대폭풍, 1~5 허리케인 등급")}>
        {CATEGORIES.map(({ short, color }) => <span key={short}><i style={{ background: color }} />{short}</span>)}
        <button type="button" onClick={onZoomOut}>{translate("넓게 보기")}</button>
      </div>
      <p className="sunlight-credit">
        <a href="https://www.ncei.noaa.gov/products/international-best-track-archive" target="_blank" rel="noopener noreferrer">NOAA IBTrACS</a>
        {" · "}{data.updated}{data.storms.some(s => s.provisional) && ` · ${translate("최근 경로는 잠정값")}`}
      </p>
    </div>
  );
}
