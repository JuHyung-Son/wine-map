import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { translate, useLocale } from "../locale";
import {
  formatSeasonDate, formatSunTime, SEASON_DATES, solarPosition, sunCompass,
  SUN_MAX, SUN_MIN, SUN_STEP, type SunlightState,
} from "../map/sunlight";
import "./SunlightControl.css";

interface Props {
  state: SunlightState;
  onChange: Dispatch<SetStateAction<SunlightState>>;
  bearing: number;
  lat: number;
  lng: number;
  narrow: boolean;
}

export function SunlightControl({ state, onChange, bearing, lat, lng, narrow }: Props) {
  const locale = useLocale();
  const [playing, setPlaying] = useState(false);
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

  const time = formatSunTime(state.minutes);
  const { azimuth, elevation } = solarPosition(lat, lng, state.date, state.minutes);
  const { direction, screenAngle } = sunCompass(azimuth, bearing);
  const night = elevation <= 0;
  return (
    <div className={narrow ? "sunlight narrow" : "sunlight"}>
      <button type="button" className="sunlight-toggle" aria-pressed={state.on}
        title={translate("태양 방향에 따른 경사면 음영")}
        onClick={() => { setPlaying(false); onChange({ ...state, on: !state.on }); }}>
        <span aria-hidden="true">☀</span> {translate("일조")}
      </button>
      {state.on && (
        <div className="sunlight-card">
          <div className={night ? "sunlight-readout sunlight-hint" : "sunlight-readout"}
            title={translate("태양 방위 · 고도")}>
            <svg className="sunlight-compass" viewBox="0 0 48 48" width="46" height="46"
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
          <div role="radiogroup" aria-label={translate("날짜")}>
            {SEASON_DATES.map(date => (
              <label key={date}>
                <input type="radio" name="sunlight-date" checked={state.date === date}
                  onChange={() => onChange({ ...state, date })} />
                {formatSeasonDate(date, locale)}
              </label>
            ))}
          </div>
          <div className="sunlight-time">
            <label htmlFor="sunlight-slider">{translate("현지 태양시")} <strong aria-hidden="true">{time}</strong></label>
            {!reduced && (
              <button type="button" onClick={() => setPlaying(!playing)}>
                <span aria-hidden="true">{playing ? "Ⅱ" : "▶"}</span>{" "}
                {playing ? translate("일시 정지") : translate("재생")}
              </button>
            )}
          </div>
          <input id="sunlight-slider" type="range" min={SUN_MIN} max={SUN_MAX} step={SUN_STEP}
            value={state.minutes} aria-valuetext={time}
            onChange={e => { setPlaying(false); onChange({ ...state, minutes: e.currentTarget.valueAsNumber }); }} />
        </div>
      )}
    </div>
  );
}
