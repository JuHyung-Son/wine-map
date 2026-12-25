import type { ReactNode } from "react";
import { translate, useLocale } from "../locale";
import type { Weather } from "./useWeather";
import "./WeatherPill.css";

interface Props {
  /** The present weather at the map centre. Anything but "ready" leaves the icon and the label. */
  weather: Weather;
  /** Whether the weather panel is open. */
  on: boolean;
  onToggle: () => void;
}

/** Opens and closes the weather panel, and shows the temperature of the region in view. */
export function WeatherPill({ weather, on, onToggle }: Props) {
  useLocale();
  const sample = weather.status === "ready" ? weather.sample : null;
  const temperature = sample && Number.isFinite(sample.temperature) ? Math.round(sample.temperature!) : null;
  return (
    <button type="button" className="weather-pill" aria-pressed={on} aria-expanded={on}
      aria-description={translate("날씨와 태양 방향에 따른 경사면 음영")} onClick={onToggle}>
      <WeatherIcon code={sample?.weather_code ?? null} />
      {temperature !== null && <>
        <span className="weather-pill-temp">{`${temperature}°C`}</span>{" "}
        <span className="weather-pill-dot" aria-hidden="true" />
      </>}
      <span className="weather-pill-label">{translate("날씨")}</span>
      {temperature !== null && <span className="weather-pill-live" aria-hidden="true" />}
    </button>
  );
}

const SUN = <>
  <circle cx="10" cy="10" r="4.2" fill="#e59a24" />
  <path d="M10 3v1.8M10 15.2V17M3 10h1.8M15.2 10H17M5.05 5.05l1.27 1.27M13.68 13.68l1.27 1.27M14.95 5.05l-1.27 1.27" stroke="#e59a24" strokeWidth="1.8" />
</>;
const CLOUD = <path d="M12.5 19.5h6a3 3 0 0 0 .4-5.97 4 4 0 0 0-7.73-1.03A2.75 2.75 0 0 0 12.5 19.5Z" fill="#fff" stroke="#5b534c" strokeWidth="1.5" />;
/** The same cloud, larger and higher, with room for what falls from it. */
const over = (below?: ReactNode) => <>
  <g transform={below ? "translate(-9.2 -9.2) scale(1.35)" : "translate(-9.2 -6.4) scale(1.35)"}>{CLOUD}</g>
  {below}
</>;

/** WMO weather codes, grouped as in map/weather.ts. Without one: sun and cloud. */
function picture(code: number | null): ReactNode {
  if (code === 0) return <g transform="translate(-1 -1) scale(1.3)">{SUN}</g>;
  if (code === null || code < 3) return <>{SUN}{CLOUD}</>;
  if (code === 3) return over();
  if (code < 51) return over(<path d="M5 19.5h14M8 22.5h9" stroke="#8b8178" strokeWidth="1.6" />);
  if (code >= 95) return over(<path d="m12.5 17-2.5 3.2h3.5L11.5 23" stroke="#e59a24" strokeWidth="1.8" />);
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return over(<path d="M8 19.5v.01M12.5 19.5v.01M17 19.5v.01M10.2 22.5v.01M14.8 22.5v.01" stroke="#6f9cc4" strokeWidth="2.2" />);
  return over(<path d="m8.5 19-1.2 3M13 19l-1.2 3M17.5 19l-1.2 3" stroke="#3f7fb5" strokeWidth="1.8" />);
}

function WeatherIcon({ code }: { code: number | null }) {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {picture(code)}
    </svg>
  );
}
