import type { Map as MLMap, LightSpecification, SkySpecification } from "maplibre-gl";
import { GEOLOGY_LAYERS } from "../regions";
import { sky, type Basemap } from "./style";
import { hillshadeDirection, solarPosition, sunLightPosition, type SunView } from "./sunlight";

export const SUN_HILLSHADE_ID = "sunlight-hillshade";
const TWILIGHT_ID = "sunlight-twilight";
const previousLight = new WeakMap<MLMap, LightSpecification>();

const clouded = new WeakSet<MLMap>();

const SKY_COLORS = ["sky-color", "horizon-color", "fog-color"] as const;

function mix(from: string, to: string, amount: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return "#" + [1, 3, 5].map(i =>
    Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount).toString(16).padStart(2, "0")).join("");
}

/** The basemap's sky greyed by cloud cover (0-100). */
export function cloudySky(base: Basemap, cloud: number): SkySpecification {
  const clear = sky(base);
  return { ...clear, ...Object.fromEntries(SKY_COLORS.map(key =>
    [key, mix(clear[key] as string, "#949ba3", 0.75 * cloud / 100)])) };
}

function setCloud(map: MLMap, base: Basemap, cloud: number | null) {
  if (cloud !== null) {
    map.setSky(cloudySky(base, cloud));
    clouded.add(map);
  } else if (clouded.delete(map)) map.setSky(sky(base));
}

/** cloud is the cover in percent, or null when the weather is unknown. */
export function applySunlight(map: MLMap, state: SunView, base: Basemap, cloud: number | null = null) {
  if (!state.on) return clearSunlight(map, base);
  setCloud(map, base, cloud);
  const source = base === "atlas" ? "atlas-dem" : "hillshade";
  if (!map.getSource(source)) return;
  const { lat, lng } = map.getCenter();
  const { azimuth, elevation } = solarPosition(lat, lng, state.date, state.minutes);
  const direction = hillshadeDirection(azimuth);
  // MapLibre 6.14's standard_hillshade shader ignores illumination-altitude.
  const night = elevation <= 0;
  // Overcast light is diffuse: slopes keep a faint shade but lose their contrast.
  const direct = 1 - 0.7 * (cloud ?? 0) / 100;
  const strength = night ? 0 : (1 - 0.2 * elevation / 90) * direct;
  const satellite = base === "satellite";
  // On Atlas the sun relief takes the place of the ordinary relief by day.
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
    previousLight.set(map, map.getLight());
  } else {
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-illumination-direction", direction);
    map.setPaintProperty(SUN_HILLSHADE_ID, "hillshade-exaggeration", strength);
  }
  if (!satellite && map.getLayer("hillshade")) map.setLayoutProperty("hillshade", "visibility", night ? "visible" : "none");
  // Twilight would turn the cream Atlas paper grey.
  const twilight = night && satellite;
  if (twilight && !map.getLayer(TWILIGHT_ID)) {
    map.addLayer({
      id: TWILIGHT_ID, type: "fill", source: "wash",
      paint: { "fill-color": "#17254b", "fill-opacity": 0.24 },
    }, before);
  } else if (!twilight && map.getLayer(TWILIGHT_ID)) {
    map.removeLayer(TWILIGHT_ID);
  }
  map.setLight({ anchor: "map", position: sunLightPosition(azimuth, elevation), intensity: night ? 0 : 0.5 * direct });
  map.triggerRepaint();
}

export function clearSunlight(map: MLMap, base: Basemap) {
  setCloud(map, base, null);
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
