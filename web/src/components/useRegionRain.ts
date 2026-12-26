import type { Map as MLMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { cellURL, cellWeather, rainOf, visibleCells, type CellWeather, type RainCell, type RainField } from "../map/regionRain";
import type { IsoDate, SunDay } from "../map/sunlight";
import { fetchWeather, weatherEffect, type FxEffect, type WeatherHours } from "../map/weather";
import { groundView, utcDate, viewBounds, windInstant } from "../map/windField";
import type { Weather } from "./useWeather";

const DEBOUNCE = 300, RETRY = 20_000, LIVE_REFRESH = 15 * 60_000;
/** Region days kept, so that going back to a view or a date asks for nothing. */
const KEPT = 200;
const DRY: RainField = [], NO_SKY: CellWeather[] = [];

interface Options {
  map: MLMap | null;
  cells: RainCell[];
  date: SunDay;
  /** UTC, ms. Null while there is no weather to show. */
  instant: number | null;
  live: boolean;
  /** The panel's weather at the map centre. */
  weather: Weather;
  center: { lat: number; lng: number };
}

/** Where it rains over the wine regions in view, their whole weather for the clouds, and whether all of them are known. Each region is its own small request, which browser and server cache. */
export function useRegionRain({ map, cells, date, instant, live, weather, center }: Options): { rain: RainField; sky: CellWeather[]; ready: boolean } {
  const on = map !== null && instant !== null;
  const [visible, setVisible] = useState<RainCell[]>([]);
  const [loaded, setLoaded] = useState<ReadonlyMap<string, WeatherHours>>(new Map());
  const fetched = useRef(new Map<string, number>());

  useEffect(() => {
    if (!map || !on) return;
    const update = () => {
      const { clientWidth, clientHeight } = map.getCanvas();
      if (!clientWidth || !clientHeight) return;
      const next = visibleCells(cells, viewBounds(groundView(map, clientWidth, clientHeight)), map.getCenter());
      setVisible(old => old.length === next.length && old.every((cell, i) => cell === next[i]) ? old : next);
    };
    update();
    map.on("moveend", update);
    map.on("resize", update);
    return () => { map.off("moveend", update); map.off("resize", update); };
  }, [map, on, cells]);

  // Daily means belong to the chosen day, hourly values to the UTC day of the moment.
  const day = instant === null ? null : utcDate(windInstant(date, instant)) as IsoDate;
  const wanted = day ? [...new Set(visible.map(cell => cellURL(cell, day)))].sort().join(" ") : "";
  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    let timer: number;
    const load = async () => {
      const due = wanted.split(" ").filter(url => {
        const at = fetched.current.get(url);
        return at === undefined || live && Date.now() - at >= LIVE_REFRESH;
      });
      const answers = await Promise.all(due.map(url => fetchWeather(url, controller.signal).then(hours => {
        if (controller.signal.aborted) return true;
        fetched.current.set(url, Date.now());
        // Every region appears as soon as it is known.
        setLoaded(old => new Map([...old].filter(([key]) => key !== url).slice(1 - KEPT)).set(url, hours));
        return true;
      }, () => false)));
      if (controller.signal.aborted) return;
      if (answers.includes(false)) timer = window.setTimeout(load, RETRY);
      else if (live) timer = window.setTimeout(load, LIVE_REFRESH);
    };
    timer = window.setTimeout(load, DEBOUNCE);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [wanted, live]);

  // The sample is a new object on every render; the field must only change with its values.
  const effect = weather.status === "ready" ? JSON.stringify(weatherEffect(weather.sample)) : null;
  const sky = useMemo(() => {
    if (!on || !day) return NO_SKY;
    const here = effect ? { ...center, effect: JSON.parse(effect) as FxEffect } : undefined;
    return cellWeather(visible, cell => loaded.get(cellURL(cell, day)), instant, here);
  }, [on, day, instant, visible, loaded, effect, center]);
  const rain = useMemo(() => {
    const field = rainOf(sky);
    return field.length ? field : DRY;
  }, [sky]);
  return { rain, sky, ready: !on || !day || visible.every(cell => loaded.has(cellURL(cell, day))) };
}
