import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { translate, useLocale } from "../locale";
import {
  formatSeasonDate, formatSunTime, SEASON_DATES, solarPosition,
  SUN_MAX, SUN_MIN, SUN_STEP, type SunlightState,
} from "../map/sunlight";
import "./SunlightControl.css";

interface Props {
  state: SunlightState;
  onChange: Dispatch<SetStateAction<SunlightState>>;
  lat: number;
  lng: number;
  narrow: boolean;
}

export function SunlightControl({ state, onChange, lat, lng, narrow }: Props) {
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
  return (
    <div className={narrow ? "sunlight narrow" : "sunlight"}>
      <button type="button" className="sunlight-toggle" aria-pressed={state.on}
        title={translate("태양 방향에 따른 경사면 음영")}
        onClick={() => { setPlaying(false); onChange({ ...state, on: !state.on }); }}>
        <span aria-hidden="true">☀</span> {translate("일조")}
      </button>
      {state.on && (
        <div className="sunlight-card">
          {solarPosition(lat, lng, state.date, state.minutes).elevation <= 0 &&
            <div className="sunlight-hint">{translate("해가 지평선 아래")}</div>}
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
