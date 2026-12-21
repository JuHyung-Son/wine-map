import type { Map as MLMap, LightSpecification } from "maplibre-gl";
import { GEOLOGY_LAYERS } from "../regions";
import type { Basemap } from "./style";
import { hillshadeDirection, solarPosition, sunLightPosition, type SunlightState } from "./sunlight";

export const SUN_HILLSHADE_ID = "sunlight-hillshade";
const TWILIGHT_ID = "sunlight-twilight";
const previousLight = new WeakMap<MLMap, LightSpecification>();

export function applySunlight(map: MLMap, state: SunlightState, base: Basemap) {
  if (!state.on) return clearSunlight(map, base);
  const source = base === "atlas" ? "atlas-dem" : "hillshade";
  if (!map.getSource(source)) return;
  const { lat, lng } = map.getCenter();
  const { azimuth, elevation } = solarPosition(lat, lng, state.date, state.minutes);
  const direction = hillshadeDirection(azimuth);
  // MapLibre 6.14's standard_hillshade shader ignores illumination-altitude.
  const night = elevation <= 0;
  const strength = night ? 0 : 1 - 0.2 * elevation / 90;
  const satellite = base === "satellite";
  // The plan's ordinary relief slot is above its paper wash.
  const before = satellite ? GEOLOGY_LAYERS[0].id : "hillshade";
  if (!map.getLayer(SUN_HILLSHADE_ID)) {
    map.addLayer({
      id: SUN_HILLSHADE_ID, source, type: "hillshade",
      paint: {
        "hillshade-method": "standard",
        "hillshade-illumination-anchor": "map",
        "hillshade-illumination-direction": direction,
        "hillshade-exaggeration": strength,
        "hillshade-exaggeration-transition": { duration: 0 },
        "hillshade-shadow-color": satellite ? "#060d21" : "#251824",
        "hillshade-highlight-color": satellite ? "#ffe99a" : "#fff2ba",
        "hillshade-accent-color": "transparent",
      },
    }, before);
    if (!satellite && map.getLayer("hillshade")) map.setLayoutProperty("hillshade", "visibility", "none");
    previousLight.set(map, map.getLight());
  } else {
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-illumination-direction", direction);
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-exaggeration", strength);
  }
  if (night && !map.getLayer(TWILIGHT_ID)) {
    map.addLayer({
      id: TWILIGHT_ID, type: "fill", source: "wash",
      paint: { "fill-color": "#17254b", "fill-opacity": 0.24 },
    }, before);
  } else if (!night && map.getLayer(TWILIGHT_ID)) {
    map.removeLayer(TWILIGHT_ID);
  }
  map.setLight({ anchor: "map", position: sunLightPosition(azimuth, elevation), intensity: night ? 0 : 0.5 });
  map.triggerRepaint();
}

export function clearSunlight(map: MLMap, base: Basemap) {
  if (map.getLayer(TWILIGHT_ID)) map.removeLayer(TWILIGHT_ID);
  if (map.getLayer(SUN_HILLSHADE_ID)) map.removeLayer(SUN_HILLSHADE_ID);
  const light = previousLight.get(map);
  if (!light) return;
  if (base !== "satellite" && map.getLayer("hillshade")) map.setLayoutProperty("hillshade", "visibility", "visible");
  // setLight merges properties; getLight omits implicit style defaults.
  map.setLight({ anchor: "viewport", position: [1.15, 210, 30], intensity: 0.5, ...light });
  previousLight.delete(map);
  map.triggerRepaint();
}
