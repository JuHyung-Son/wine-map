import type { CustomLayerInterface, Map as MLMap } from "maplibre-gl";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { cloudLayer } from "../map/cloudLayer";
import { rainLayer } from "../map/rainLayer";
import type { CellWeather, RainField } from "../map/regionRain";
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

/** Keeps a weather layer on the map, also after a basemap switch rebuilt the style. `below` names the layer to put it under. */
export function attachLayer(map: MLMap, layer: CustomLayerInterface, below?: () => string | undefined): () => void {
  let removed = false;
  const sync = () => { if (map.getLayer("aoc-fill") && !map.getLayer(layer.id)) map.addLayer(layer, below?.()); };
  const onRemove = () => { removed = true; };
  sync();
  map.on("styledata", sync);
  map.on("remove", onRemove);
  return () => {
    map.off("styledata", sync);
    map.off("remove", onRemove);
    if (!removed && map.getLayer(layer.id)) map.removeLayer(layer.id);
  };
}

/** Rain and snow over the wine regions. Reduced motion leaves them to the numbers in the panel. */
export function RainFx({ map, rain, wind, level }: Props) {
  const reduced = useReducedMotion();
  const layer = useRef<ReturnType<typeof rainLayer>>(null);
  useEffect(() => {
    if (reduced) return;
    const own = layer.current = rainLayer(() => wind.current ?? undefined);
    const detach = attachLayer(map, own);
    return () => { layer.current = null; detach(); };
  }, [map, wind, reduced]);
  useEffect(() => { layer.current?.update(rain, level); }, [map, reduced, rain, level]);
  return null;
}

/** The first of the labels and pins on top of the map, so that clouds never hide them. */
function firstLabel(map: MLMap): string | undefined {
  const order = map.getLayersOrder();
  let first = order.length;
  while (first > 0 && ["symbol", "circle", "custom"].includes(map.getLayer(order[first - 1])!.type)) first--;
  return order[first];
}

interface CloudProps {
  map: MLMap;
  sky: CellWeather[];
  wind: RefObject<GroundWind | undefined>;
  azimuth: number;
  elevation: number;
  basemap: Basemap;
  level: "on" | "lite";
}

/** Clouds over the wine regions and their shadows, in 3D on satellite imagery. Reduced motion holds them still. */
export function CloudFx({ map, sky, wind, azimuth, elevation, basemap, level }: CloudProps) {
  const still = useReducedMotion();
  const layer = useMemo(() => cloudLayer(() => wind.current ?? undefined), [wind]);
  useEffect(() => attachLayer(map, layer, () => firstLabel(map)), [map, layer]);
  useEffect(() => { layer.update({ field: sky, sun: { azimuth, elevation }, basemap, level, still }); },
    [layer, sky, azimuth, elevation, basemap, level, still]);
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
