import { useCallback, useEffect, useRef, useState, type CSSProperties, type Dispatch, type PointerEvent, type ReactNode, type SetStateAction } from "react";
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
  const [tab, setTab] = useState<SheetTab>("weather");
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

  const close = useCallback(() => {
    setPlaying(false);
    onChange(s => ({ ...s, on: false }));
  }, [onChange]);
  useEffect(() => {
    if (narrow && state.on && map) return onMapTap(map, close);
  }, [narrow, state.on, map, close]);

  const time = formatSunTime(view.minutes);
  const { azimuth, elevation } = solarPosition(lat, lng, view.date, view.minutes);
  const { direction, screenAngle } = sunCompass(azimuth, bearing);
  const night = elevation <= 0;
  const today = solarClock(now, lng).date, lastDate = lastWeatherDate(today);
  const pick = (next: Partial<SunlightState>) => { setPlaying(false); onChange({ ...state, ...next }); };
  // Moving the clock leaves Live and stays on the day shown.
  const setTime = (minutes: number) => onChange({ ...state, date: view.date, minutes });
  const slot = map?.getContainer().querySelector(".weather-ctrl");
  const liveButton = (
    <button type="button" className="sunlight-live" aria-pressed={state.date === "live"}
      onClick={() => pick({ date: "live" })}>Live</button>
  );
  const dateInput = (
    <input type="date" aria-label={translate("날짜 선택")} min={FIRST_WEATHER_DATE} max={lastDate}
      value={draft ?? (isSeasonDate(view.date) ? "" : view.date)}
      onChange={e => {
        const { value } = e.currentTarget;
        if (!isIsoDate(value) || value > lastDate) return setDraft(value);
        setDraft(null);
        pick({ date: value, minutes: view.minutes });
      }}
      onBlur={() => setDraft(null)} />
  );
  const presets = (
    <div className="sunlight-events" role="group" aria-label={translate("빈티지 날씨")}>
      {vintagePresets(lat, lng, today).map(({ label, date, minutes }) => (
        <button key={date} type="button" title={date} aria-pressed={state.date === date}
          onClick={() => pick({ date, minutes })}>{translate(label)}</button>
      ))}
    </div>
  );
  const readout = (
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
  );
  const seasons = (
    <div role="radiogroup" aria-label={translate("절기")}>
      {SEASON_DATES.map(date => (
        <label key={date}>
          <input type="radio" name="sunlight-date" checked={state.date === date}
            onChange={() => pick({ date, minutes: view.minutes })} />
          {formatSeasonDate(date, locale)}
        </label>
      ))}
    </div>
  );
  const clock = (
    <div className="sunlight-time">
      <label htmlFor="sunlight-slider">{translate("현지 태양시")} <strong aria-hidden="true">{time}</strong></label>
      {!reduced && (
        <button type="button" onClick={() => { if (!playing) setTime(view.minutes); setPlaying(!playing); }}>
          <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>{" "}
          {playing ? translate("일시 정지") : translate("재생")}
        </button>
      )}
    </div>
  );
  const slider = (
    <input id="sunlight-slider" type="range" min={SUN_MIN} max={SUN_MAX} step={SUN_STEP}
      value={view.minutes} aria-valuetext={time}
      style={narrow ? { "--at": (view.minutes - SUN_MIN) / (SUN_MAX - SUN_MIN) } as CSSProperties : undefined}
      onChange={e => { setPlaying(false); setTime(e.currentTarget.valueAsNumber); }} />
  );
  return (
    <div className={narrow ? "sunlight narrow" : "sunlight"}>
      {slot && createPortal(<WeatherToggle on={state.on} onToggle={() => pick({ on: !state.on })} />, slot)}
      {state.on && narrow && (
        <WeatherSheet tab={tab} onTab={setTab} onClose={close} readout={readout}>
          {tab === "weather" ? <>
            <div className="sunlight-day">
              {liveButton}
              <div className="sunlight-date">
                <CalendarIcon />
                <span aria-hidden="true">{isSeasonDate(view.date) ? translate("날짜 선택") : view.date}</span>
                <svg viewBox="0 0 12 8" width="12" height="8" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m1.5 1.5 4.5 4.5 4.5-4.5" /></svg>
                {dateInput}
              </div>
            </div>
            {presets}
            <WeatherSummary weather={weather} now={now} compact />
          </> : <>
            {seasons}
            {clock}
            {slider}
          </>}
        </WeatherSheet>
      )}
      {state.on && !narrow && (
        <div className="sunlight-card" role="region" aria-labelledby="sunlight-title">
          <h2 id="sunlight-title">{translate("날씨")}</h2>
          <div className="sunlight-day">
            {liveButton}
            {dateInput}
          </div>
          {presets}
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
              {readout}
            </div>
            {seasons}
            {clock}
            {slider}
          </section>
        </div>
      )}
    </div>
  );
}

type SheetTab = "weather" | "sun";
const TABS: [SheetTab, string][] = [["weather", "날씨"], ["sun", "태양광"]];

/** Runs on a tap on the map, not on a pan or zoom. Nothing covers the map to catch it. */
export function onMapTap(map: Pick<MLMap, "on" | "off">, run: () => void): () => void {
  const tap = () => {
    // The pin editor hides the sheet and takes map taps itself.
    if (!document.querySelector(".annotation-panel")) run();
  };
  map.on("click", tap);
  return () => { map.off("click", tap); };
}

/** The phone layout: a sheet along the bottom edge that shows one tab at a time. */
export function WeatherSheet({ tab, onTab, onClose, readout, children }: {
  tab: SheetTab; onTab: (tab: SheetTab) => void; onClose: () => void; readout: ReactNode; children: ReactNode;
}) {
  return (
    <div className="sunlight-card sunlight-sheet" role="region" aria-label={translate("날씨")}>
      <SheetHead onClose={onClose}>
        <div className="sunlight-tabs" role="tablist">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" id={`sunlight-tab-${id}`} aria-selected={tab === id}
              aria-controls="sunlight-panel" onClick={() => onTab(id)}>{translate(label)}</button>
          ))}
        </div>
        {tab === "sun" && readout}
        <button type="button" className="sunlight-close" aria-label={translate("닫기")} onClick={onClose}>
          <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m3 3 12 12M15 3 3 15" /></svg>
        </button>
      </SheetHead>
      <div id="sunlight-panel" role="tabpanel" aria-labelledby={`sunlight-tab-${tab}`}>{children}</div>
    </div>
  );
}

const CLOSE_DRAG = 60;
/** Handle and header row. Dragging it down moves the sheet with the finger and closes it past CLOSE_DRAG. */
function SheetHead({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const start = useRef<number | null>(null);
  const move = (e: PointerEvent<HTMLElement>) => {
    if (start.current === null) return;
    e.currentTarget.parentElement!.style.transform = `translateY(${Math.max(0, e.clientY - start.current)}px)`;
  };
  const end = (e: PointerEvent<HTMLElement>) => {
    if (start.current === null) return;
    const far = e.type === "pointerup" && e.clientY - start.current > CLOSE_DRAG;
    start.current = null;
    if (far) onClose();
    else e.currentTarget.parentElement!.style.transform = "";
  };
  return (
    <header className="sunlight-head"
      onPointerDown={e => {
        if (!e.isPrimary || (e.target as Element).closest("button")) return;
        start.current = e.clientY;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}>{children}</header>
  );
}

function CalendarIcon() {
  return (
    <svg className="sunlight-calendar" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1.5" y="3" width="13" height="11.5" rx="2" /><path d="M1.5 6.8h13M5 1.2v3M11 1.2v3" />
    </svg>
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

function WeatherSummary({ weather, now, compact }: { weather: Weather; now: number; compact?: boolean }) {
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
  const when = <span title={daily ? undefined : translate("현지 시각")}>{clock}{instant > now && ` · ${translate("예보")}`}</span>;
  const dailyNote = daily && translate("2001년 1월 1일까지는 하루 평균과 합계만 있습니다.");
  const source = credit && <>
    <a href={credit.url} target="_blank" rel="noopener noreferrer">{credit.name}</a>
    {" · "}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>
  </>;
  if (compact) return (
    <div className="sunlight-weather">
      <p className="sunlight-line">
        {condition && <span aria-hidden="true">{condition.icon}</span>}
        <strong>{show(sample.temperature, "°C", 1)}</strong>
        {condition && <span className="sunlight-condition">{translate(condition.label)}</span>}
        <span title={translate("강수")}>{(sample.snowfall ?? 0) > 0 ? show(sample.snowfall, " cm", 1) : show(sample.precipitation, " mm", 1)}</span>
        <span title={translate("바람")}>{sample.wind_direction !== null && `${translate(sunCompass(sample.wind_direction, 0).direction)} `}{show(sample.wind_speed, " km/h")}</span>
      </p>
      <p className="sunlight-credit">{when}{dailyNote && <> · {dailyNote}</>}{source && <> · {source}</>}</p>
    </div>
  );
  return (
    <div className="sunlight-weather">
      <div className="sunlight-weather-head">
        {condition && <span role="img" aria-label={translate(condition.label)} title={translate(condition.label)}>{condition.icon}</span>}
        <strong>{show(sample.temperature, "°C", 1)}</strong>
        {when}
      </div>
      <dl>
        <div><dt>{translate("강수")}</dt><dd>{(sample.snowfall ?? 0) > 0
          ? `${translate("눈")} ${show(sample.snowfall, " cm", 1)}` : show(sample.precipitation, " mm", 1)}</dd></div>
        <div><dt>{translate("바람")}</dt><dd>{sample.wind_direction !== null &&
          <span className="sunlight-wind" aria-hidden="true" style={{ transform: `rotate(${sample.wind_direction}deg)` }}>↓</span>}
          {show(sample.wind_speed, " km/h")}</dd></div>
        <div><dt>{translate("구름양")}</dt><dd>{show(sample.cloud_cover, "%")}</dd></div>
      </dl>
      {dailyNote && <p className="sunlight-daily">{dailyNote}</p>}
      {source && <p className="sunlight-credit">{source}</p>}
    </div>
  );
}
