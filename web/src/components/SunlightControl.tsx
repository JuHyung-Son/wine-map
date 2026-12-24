import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import type { Map as MLMap } from "maplibre-gl";
import { createPortal } from "react-dom";
import { translate, useLocale } from "../locale";
import {
  FIRST_WEATHER_DATE, formatSeasonDate, formatSunTime, FX_LEVELS, isIsoDate, isSeasonDate, lastWeatherDate, SEASON_DATES,
  solarClock, solarPosition, sunCompass, SUN_MAX, SUN_MIN, SUN_STEP, type SunlightState, type SunView,
} from "../map/sunlight";
import { vintagePresets, weatherCondition } from "../map/weather";
import type { FxLevel } from "../map/weatherParticles";
import type { Weather } from "./useWeather";
import type { WindStatus } from "./WindFlow";
import "./SunlightControl.css";

interface Props {
  /** The button lives in this map's toolbar; the card opens beside it. */
  map: MLMap | null;
  state: SunlightState;
  view: SunView;
  onChange: Dispatch<SetStateAction<SunlightState>>;
  weather: Weather;
  fx: FxLevel;
  now: number;
  bearing: number;
  lat: number;
  lng: number;
  narrow: boolean;
  windStatus: WindStatus;
}

const FX_LABELS: Record<FxLevel, string> = { on: "켬", lite: "라이트", off: "끔" };
const WIND_NOTES: Record<WindStatus, string> = {
  loading: "바람 불러오는 중…",
  ready: "넓은 격자의 바람을 이어 그린 흐름입니다. 골짜기 바람은 나타나지 않습니다.",
  missing: "이 시각의 바람 자료는 아직 없습니다.",
  error: "바람을 불러올 수 없습니다.",
  far: "지도를 확대하면 바람이 표시됩니다.",
};

export function SunlightControl({ map, state, view, onChange, weather, fx, now, bearing, lat, lng, narrow, windStatus }: Props) {
  const locale = useLocale();
  const [playing, setPlaying] = useState(false);
  // Holds a half-typed date; the map keeps the last valid one.
  const [draft, setDraft] = useState<string | null>(null);
  const [motion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [reduced, setReduced] = useState(motion.matches);
  useEffect(() => {
    const update = () => {
      setReduced(motion.matches);
      if (motion.matches) setPlaying(false);
    };
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, [motion]);

  useEffect(() => {
    if (!playing || !state.on || reduced) return;
    const timer = window.setInterval(() => {
      onChange(s => ({ ...s, minutes: s.minutes + SUN_STEP > SUN_MAX ? SUN_MIN : s.minutes + SUN_STEP }));
    }, 80);
    return () => window.clearInterval(timer);
  }, [playing, state.on, reduced, onChange]);

  const time = formatSunTime(view.minutes);
  const { azimuth, elevation } = solarPosition(lat, lng, view.date, view.minutes);
  const { direction, screenAngle } = sunCompass(azimuth, bearing);
  const night = elevation <= 0;
  const today = solarClock(now, lng).date, lastDate = lastWeatherDate(today);
  const pick = (next: Partial<SunlightState>) => { setPlaying(false); onChange({ ...state, ...next }); };
  // Moving the clock leaves Live and stays on the day shown.
  const setTime = (minutes: number) => onChange({ ...state, date: view.date, minutes });
  const slot = map?.getContainer().querySelector(".weather-ctrl");
  return (
    <div className={narrow ? "sunlight narrow" : "sunlight"}>
      {slot && createPortal(<WeatherToggle on={state.on} onToggle={() => pick({ on: !state.on })} />, slot)}
      {state.on && (
        <div className="sunlight-card" role="region" aria-labelledby="sunlight-title">
          <h2 id="sunlight-title">{translate("날씨")}</h2>
          <div className="sunlight-day">
            <button type="button" className="sunlight-live" aria-pressed={state.date === "live"}
              onClick={() => pick({ date: "live" })}>Live</button>
            <input type="date" aria-label={translate("날짜 선택")} min={FIRST_WEATHER_DATE} max={lastDate}
              value={draft ?? (isSeasonDate(view.date) ? "" : view.date)}
              onChange={e => {
                const { value } = e.currentTarget;
                if (!isIsoDate(value) || value > lastDate) return setDraft(value);
                setDraft(null);
                pick({ date: value, minutes: view.minutes });
              }}
              onBlur={() => setDraft(null)} />
          </div>
          <div className="sunlight-events" role="group" aria-label={translate("빈티지 날씨")}>
            {vintagePresets(lat, lng, today).map(({ label, date, minutes }) => (
              <button key={date} type="button" title={date} aria-pressed={state.date === date}
                onClick={() => pick({ date, minutes })}>{translate(label)}</button>
            ))}
          </div>
          <WeatherSummary weather={weather} now={now} />
          {weather.status === "ready" && (
            <div className="sunlight-fx" role="group" aria-label={translate("날씨 효과")}>
              <span>{translate("날씨 효과")}</span>
              {FX_LEVELS.map(level => (
                <button key={level} type="button" aria-pressed={fx === level}
                  onClick={() => onChange({ ...state, fx: level })}>{translate(FX_LABELS[level])}</button>
              ))}
            </div>
          )}
          {!isSeasonDate(view.date) && (
            <div className="sunlight-flow">
              <button type="button" aria-pressed={!!state.wind}
                onClick={() => onChange({ ...state, wind: !state.wind })}>{translate("바람 흐름")}</button>
              {state.wind && <p role="status">{translate(WIND_NOTES[windStatus])}</p>}
            </div>
          )}
          <section className="sunlight-sun" aria-labelledby="sunlight-sun-title">
            <div className="sunlight-sun-head">
              <h3 id="sunlight-sun-title">{translate("태양 위치와 음영")}</h3>
              <div className={night ? "sunlight-readout sunlight-hint" : "sunlight-readout"}
                title={translate("태양 방위 · 고도")}>
                <svg className="sunlight-compass" viewBox="0 0 48 48" width="34" height="34"
                  aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="24" cy="24" r="22" />
                  <path d="M24 2v3M46 24h-3M24 46v-3M2 24h3" />
                  {night ? <path d="M15 25a9 9 0 0 1 18 0M10 25h28M18 30h12M21 35h6" strokeWidth="2" /> : (
                    <g transform={`rotate(${screenAngle} 24 24)`}>
                      <circle cx="24" cy="10" r="4" fill="#ffbf36" />
                      <path d="M17 10h1m12 0h1M19 5l1 1m8 8 1 1M29 5l-1 1m-8 8-1 1" />
                      <path d="M24 16v9m-4-4 4 4 4-4" strokeWidth="2.5" />
                    </g>
                  )}
                </svg>
                <strong>{night ? translate("해가 지평선 아래") : translate(direction)} · {Math.round(elevation)}°</strong>
              </div>
            </div>
            <div role="radiogroup" aria-label={translate("절기")}>
              {SEASON_DATES.map(date => (
                <label key={date}>
                  <input type="radio" name="sunlight-date" checked={state.date === date}
                    onChange={() => pick({ date, minutes: view.minutes })} />
                  {formatSeasonDate(date, locale)}
                </label>
              ))}
            </div>
            <div className="sunlight-time">
              <label htmlFor="sunlight-slider">{translate("현지 태양시")} <strong aria-hidden="true">{time}</strong></label>
              {!reduced && (
                <button type="button" onClick={() => { if (!playing) setTime(view.minutes); setPlaying(!playing); }}>
                  <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>{" "}
                  {playing ? translate("일시 정지") : translate("재생")}
                </button>
              )}
            </div>
            <input id="sunlight-slider" type="range" min={SUN_MIN} max={SUN_MAX} step={SUN_STEP}
              value={view.minutes} aria-valuetext={time}
              onChange={e => { setPlaying(false); setTime(e.currentTarget.valueAsNumber); }} />
          </section>
        </div>
      )}
    </div>
  );
}

export function WeatherToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="sunlight-toggle" aria-pressed={on} aria-label={translate("날씨")}
      aria-description={translate("날씨와 태양 방향에 따른 경사면 음영")} onClick={onToggle}>
      <WeatherIcon />
    </button>
  );
}

function WeatherIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="sunlight-icon-sun" d="M9 2v1.5M3.3 4.3l1 1M1.5 10H3M14.7 4.3l-1 1M5.6 12.4A4 4 0 1 1 12.7 9" />
      <path d="M9 20a3.5 3.5 0 0 1-.3-7 5 5 0 0 1 9.5.8A3.1 3.1 0 0 1 18 20Z" />
    </svg>
  );
}

const CREDITS = {
  met: { name: "Data from MET Norway", url: "https://api.met.no/" },
  nasa: { name: "NASA POWER", url: "https://power.larc.nasa.gov/" },
};

function WeatherSummary({ weather, now }: { weather: Weather; now: number }) {
  const locale = useLocale();
  if (weather.status !== "ready") {
    return <p className="sunlight-weather-note" role="status">{translate(
      weather.status === "none" ? "Live나 날짜를 고르면 그날의 날씨가 표시됩니다."
        : weather.status === "loading" ? "날씨 불러오는 중…"
        : weather.status !== "missing" ? "날씨를 불러올 수 없습니다."
        : weather.instant > now ? "이 시각은 아직 예보되지 않았습니다."
        : "이 시각의 관측 자료는 아직 없습니다. 보통 2~3일 뒤에 들어옵니다.")}</p>;
  }
  const { sample, instant, timezone } = weather;
  const daily = sample.resolution === "daily", credit = sample.source && CREDITS[sample.source];
  const condition = weatherCondition(sample.weather_code);
  const show = (value: number | null, unit: string, digits = 0) => value === null ? "–" : value.toFixed(digits) + unit;
  const clock = new Intl.DateTimeFormat(locale, daily ? { timeZone: "UTC", month: "short", day: "numeric" } : {
    timeZone: timezone, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZoneName: "short",
  }).format(instant);
  return (
    <div className="sunlight-weather">
      <div className="sunlight-weather-head">
        {condition && <span role="img" aria-label={translate(condition.label)} title={translate(condition.label)}>{condition.icon}</span>}
        <strong>{show(sample.temperature, "°C", 1)}</strong>
        <span title={daily ? undefined : translate("현지 시각")}>{clock}{instant > now && ` · ${translate("예보")}`}</span>
      </div>
      <dl>
        <div><dt>{translate("강수")}</dt><dd>{(sample.snowfall ?? 0) > 0
          ? `${translate("눈")} ${show(sample.snowfall, " cm", 1)}` : show(sample.precipitation, " mm", 1)}</dd></div>
        <div><dt>{translate("바람")}</dt><dd>{sample.wind_direction !== null &&
          <span className="sunlight-wind" aria-hidden="true" style={{ transform: `rotate(${sample.wind_direction}deg)` }}>↓</span>}
          {show(sample.wind_speed, " km/h")}</dd></div>
        <div><dt>{translate("구름양")}</dt><dd>{show(sample.cloud_cover, "%")}</dd></div>
      </dl>
      {daily && <p className="sunlight-daily">{translate("2001년 1월 1일까지는 하루 평균과 합계만 있습니다.")}</p>}
      {credit && <p className="sunlight-credit">
        <a href={credit.url} target="_blank" rel="noopener noreferrer">{credit.name}</a>
        {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
      </p>}
    </div>
  );
}
