import { useEffect, useState } from "react";
import { FIRST_CYCLONE_DATE, cycloneSeason, fetchCyclones, type CycloneSeason } from "../map/cyclones";
import { isSeasonDate, type SunDay } from "../map/sunlight";

export type Cyclones =
  | { status: "none" | "loading" | "error" | "early" }
  | { status: "ready"; data: CycloneSeason };

/** The storm season around the chosen date where the map is; "early" before the record starts. */
export function useCyclones(enabled: boolean, date: SunDay, lat: number): Cyclones {
  const dated = enabled && !isSeasonDate(date) ? date : null;
  const season = dated && dated >= FIRST_CYCLONE_DATE ? cycloneSeason(dated, lat) : null;
  const [loaded, setLoaded] = useState<{ season: number; data: CycloneSeason | null } | null>(null);
  useEffect(() => {
    if (season === null) return;
    const controller = new AbortController();
    let next = 0;
    const load = () => fetchCyclones(season, controller.signal).then(
      data => {
        setLoaded({ season, data });
        // The server may still have been downloading newer tracks; HTTP caching keeps this cheap.
        next = window.setTimeout(load, 10 * 60_000);
      },
      () => {
        if (controller.signal.aborted) return;
        setLoaded(old => old?.season === season && old.data ? old : { season, data: null });
        next = window.setTimeout(load, 20_000);
      },
    );
    load();
    return () => { controller.abort(); window.clearTimeout(next); };
  }, [season]);

  if (!dated) return { status: "none" };
  if (season === null) return { status: "early" };
  if (loaded?.season !== season) return { status: "loading" };
  return loaded.data ? { status: "ready", data: loaded.data } : { status: "error" };
}
