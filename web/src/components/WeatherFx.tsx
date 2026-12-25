import type { Map as MLMap } from "maplibre-gl";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { RAIN_LAYER_ID, rainLayer } from "../map/rainLayer";
import type { RainField } from "../map/regionRain";
import type { Basemap } from "../map/style";
import { hazeAlpha, type FxEffect } from "../map/weather";
import type { GroundWind } from "../map/windField";
import "./WeatherFx.css";

interface Props {
  map: MLMap;
  rain: RainField;
  /** Written by WindFlow, read whenever a drop starts to fall. */
  wind: RefObject<GroundWind | undefined>;
  level: "on" | "lite";
}

function useReducedMotion(): boolean {
  const [motion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [reduced, setReduced] = useState(motion.matches);
  useEffect(() => {
    const update = () => setReduced(motion.matches);
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, [motion]);
  return reduced;
}

/** Keeps the rain layer on the map, also after a basemap switch rebuilt the style. */
export function attachRain(map: MLMap, layer: ReturnType<typeof rainLayer>): () => void {
  let removed = false;
  const sync = () => { if (map.getLayer("aoc-fill") && !map.getLayer(RAIN_LAYER_ID)) map.addLayer(layer); };
  const onRemove = () => { removed = true; };
  sync();
  map.on("styledata", sync);
  map.on("remove", onRemove);
  return () => {
    map.off("styledata", sync);
    map.off("remove", onRemove);
    if (!removed && map.getLayer(RAIN_LAYER_ID)) map.removeLayer(RAIN_LAYER_ID);
  };
}

/** Rain and snow over the wine regions. Reduced motion leaves them to the numbers in the panel. */
export function RainFx({ map, rain, wind, level }: Props) {
  const reduced = useReducedMotion();
  const layer = useRef<ReturnType<typeof rainLayer>>(null);
  useEffect(() => {
    if (reduced) return;
    const own = layer.current = rainLayer(() => wind.current ?? undefined);
    const detach = attachRain(map, own);
    return () => { layer.current = null; detach(); };
  }, [map, wind, reduced]);
  useEffect(() => { layer.current?.update(rain, level); }, [map, reduced, rain, level]);
  return null;
}

/** Cloud and mist at the map centre, as a thin veil over satellite imagery. It would grey the cream Atlas paper. */
export function WeatherHaze({ basemap, effect, pitch, night }: { basemap: Basemap; effect: FxEffect; pitch: number; night: boolean }) {
  if (basemap === "atlas") return null;
  const alpha = hazeAlpha(effect, pitch, night);
  const cloud = `rgba(${night ? "44,52,68" : "112,120,132"},${alpha.cloud})`, mist = night ? "140,150,168" : "232,236,240";
  return (
    <div className="weather-haze" aria-hidden="true" style={{
      "--cloud": cloud, "--top": `rgba(${mist},${alpha.top})`, "--bottom": `rgba(${mist},${alpha.bottom})`,
      "--puff": `rgba(${mist},${alpha.puff})`,
    } as CSSProperties}>
      {alpha.puff > 0 && <div />}
    </div>
  );
}
