import type { Map as MLMap, LightSpecification } from "maplibre-gl";
import { GEOLOGY_LAYERS } from "../regions";
import type { Basemap } from "./style";
import { hillshadeDirection, solarPosition, sunLightPosition, type SunlightState } from "./sunlight";

export const SUN_HILLSHADE_ID = "sunlight-hillshade";
const previousLight = new WeakMap<MLMap, LightSpecification>();

export function applySunlight(map: MLMap, state: SunlightState, base: Basemap) {
  if (!state.on) return clearSunlight(map, base);
  const dem = map.getSource("hillshade");
  if (!dem) return;
  const { lat, lng } = map.getCenter();
  const { azimuth, elevation } = solarPosition(lat, lng, state.date, state.minutes);
  const direction = hillshadeDirection(azimuth);
  // MapLibre 6.14's standard_hillshade shader ignores illumination-altitude.
  const strength = 0.35 + 0.45 * (1 - elevation / 90);
  if (!map.getLayer(SUN_HILLSHADE_ID)) {
    const satellite = base === "satellite";
    // Terrain floors its tile zoom. Match it on satellite so the second
    // DEM source reads the same cached tiles instead of fetching finer ones.
    if (satellite) dem.roundZoom = false;
    // compose() places regional geology before boundary fills on both bases.
    map.addLayer({
      id: SUN_HILLSHADE_ID, source: "hillshade", type: "hillshade",
      paint: {
        "hillshade-method": "standard",
        "hillshade-illumination-anchor": "map",
        "hillshade-illumination-direction": direction,
        "hillshade-exaggeration": strength,
        "hillshade-shadow-color": satellite ? "#142138" : "#584237",
        "hillshade-highlight-color": satellite ? "#fff1c5" : "#fffcf2",
        "hillshade-accent-color": "transparent",
      },
    }, GEOLOGY_LAYERS[0]?.id);
    if (!satellite && map.getLayer("hillshade")) map.setLayoutProperty("hillshade", "visibility", "none");
    previousLight.set(map, map.getLight());
  } else {
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-illumination-direction", direction);
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-exaggeration", strength);
  }
  map.setLight({ anchor: "map", position: sunLightPosition(azimuth, elevation), intensity: 0.5 });
  map.triggerRepaint();
}

export function clearSunlight(map: MLMap, base: Basemap) {
  if (map.getLayer(SUN_HILLSHADE_ID)) map.removeLayer(SUN_HILLSHADE_ID);
  const light = previousLight.get(map);
  if (!light) return;
  if (base === "plan" && map.getLayer("hillshade")) map.setLayoutProperty("hillshade", "visibility", "visible");
  // setLight merges properties; getLight omits implicit style defaults.
  map.setLight({ anchor: "viewport", position: [1.15, 210, 30], intensity: 0.5, ...light });
  previousLight.delete(map);
  map.triggerRepaint();
}
