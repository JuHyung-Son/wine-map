import type { Map as MLMap } from "maplibre-gl";
import { track } from "../analytics";
import { getLocale } from "../locale";

let started = false;

/**
 * Sends one `map_perf` event per page load, timed from navigation start to the map's first `load` and `idle`.
 * Background tabs pause rendering, so a page hidden before the first idle is not measured.
 */
export function trackMapPerf(map: Pick<MLMap, "on" | "off" | "getLayersOrder">, regionId: string) {
  if (started) return;
  started = true;
  // The entries (Chromium only) also cover a tab that was hidden while the map chunk downloaded.
  if (document.visibilityState === "hidden" || performance.getEntriesByType("visibility-state").some(e => e.name === "hidden")) return;
  let loadMs: number | undefined;
  // The plan basemap starts from an empty style while its real style downloads. Its load and idle are not a visible map.
  const hasLayers = () => map.getLayersOrder().length > 0;
  const onLoad = () => { if (hasLayers()) loadMs = Math.round(performance.now()); };
  const onIdle = () => {
    if (!hasLayers()) return;
    const idleMs = Math.round(performance.now());
    stop();
    track("map_perf", {
      map_first_load_ms: loadMs,
      map_first_idle_ms: idleMs,
      region_id: regionId,
      page_lang: getLocale(),
      non_interaction: true,
    });
  };
  const onVisibility = () => { if (document.visibilityState === "hidden") stop(); };
  const stop = () => {
    map.off("load", onLoad);
    map.off("idle", onIdle);
    document.removeEventListener("visibilitychange", onVisibility);
  };
  map.on("load", onLoad);
  map.on("idle", onIdle);
  document.addEventListener("visibilitychange", onVisibility);
}
