import { useEffect, useState } from "react";
import { isSeasonDate, solarInstant, type SunView } from "../map/sunlight";
import { fetchWeather, weatherAt, weatherURL, type WeatherHours, type WeatherSample } from "../map/weather";

export type Weather =
  | { status: "none" | "loading" | "error" }
  /** Nobody has data for this moment yet: too recent to be observed or too far ahead to be forecast. */
  | { status: "missing"; instant: number }
  /** For a daily sample `instant` is 00:00 UTC of its date. */
  | { status: "ready"; sample: WeatherSample; timezone: string; instant: number };

const LIVE_REFRESH = 15 * 60_000, RETRY = 20_000;

interface Loaded { url: string; lat: number; lng: number; hours: WeatherHours | null }

/** What the last answer, null hours after a failure, says about the sun's moment. A url of null wants no weather. */
export function currentWeather(loaded: Loaded | null, url: string | null, { date, minutes }: SunView, lat: number, lng: number): Weather {
  if (!url || isSeasonDate(date)) return { status: "none" };
  const current = loaded?.url === url;
  if (current && !loaded.hours) return { status: "error" };
  // While a neighbouring cell loads, its neighbour's weather stands in so panning does not flicker.
  const nearby = loaded && Math.abs(loaded.lat - lat) < 1 && Math.abs(loaded.lng - lng) < 1;
  if (!loaded?.hours || !current && !nearby) return { status: "loading" };
  const { hours } = loaded;
  // A daily entry fits any instant, so it must not stand in for another day.
  if (!current && hours.resolution === "daily" && hours.time[0] !== Date.parse(date) / 1000) return { status: "loading" };
  const instant = hours.resolution === "daily" ? hours.time[0] * 1000 : solarInstant(date, minutes, lng);
  const sample = weatherAt(hours, instant);
  if (!sample) return { status: current ? "error" : "loading" };
  if (!sample.source) return current ? { status: "missing", instant } : { status: "loading" };
  return { status: "ready", sample, instant, timezone: hours.timezone };
}

/** Weather at the sun's date and time; "none" for season presets, which have no year. */
export function useWeather(enabled: boolean, sun: SunView, live: boolean, lat: number, lng: number): Weather {
  const url = enabled && !isSeasonDate(sun.date) ? weatherURL(lat, lng, sun.date) : null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    let timer = 0;
    const load = () => fetchWeather(url, controller.signal).then(
      hours => {
        setLoaded({ url, lat, lng, hours });
        if (live) timer = window.setTimeout(load, LIVE_REFRESH);
      },
      () => {
        if (controller.signal.aborted) return;
        // A failed live refresh keeps the last hours on screen.
        setLoaded(old => old?.url === url && old.hours ? old : { url, lat, lng, hours: null });
        timer = window.setTimeout(load, RETRY);
      },
    );
    // Dragging the map or stepping through dates should not request every stop.
    timer = window.setTimeout(load, 300);
    return () => { controller.abort(); window.clearTimeout(timer); };
    // lat and lng only matter through the grid cell in url.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, live]);

  return currentWeather(loaded, url, sun, lat, lng);
}
