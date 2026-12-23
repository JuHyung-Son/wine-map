import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import { TYPE } from "./cartography";
import { cycloneAt, cycloneCategory, cycloneLabel, kilometresPerHour, recordedInstant, seasonFeatures, type CycloneSeason } from "./cyclones";

const TRACKS = "cyclone-tracks", NOW = "cyclone-now";
const LAYERS = ["cyclone-casing", "cyclone-line", "cyclone-active-casing", "cyclone-active", "cyclone-day", "cyclone-name", "cyclone-now", "cyclone-now-label"];
const EMPTY = { type: "FeatureCollection" as const, features: [] };
/** What each map shows, so playback only touches what changed. */
const shown = new WeakMap<MLMap, { data: CycloneSeason; active: string }>();

/** Season tracks with the storms alive at the instant emphasised; null removes everything. */
export function applyCyclones(map: MLMap, view: { data: CycloneSeason; instant: number } | null) {
  if (!view) {
    for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id);
    for (const id of [TRACKS, NOW]) if (map.getSource(id)) map.removeSource(id);
    shown.delete(map);
    return;
  }
  // A style change drops the source, whatever was shown before.
  if (!map.getSource(TRACKS)) {
    addLayers(map);
    shown.delete(map);
  }
  const { data } = view;
  const instant = recordedInstant(data, view.instant);
  const positions = data.storms.flatMap(storm => cycloneAt(storm, instant) ?? []);
  const active = JSON.stringify(positions.map(p => p.storm.id));
  const previous = shown.get(map);
  if (previous?.data !== data) (map.getSource(TRACKS) as GeoJSONSource).setData(seasonFeatures(data.storms));
  if (previous?.active !== active) {
    for (const id of ["cyclone-active-casing", "cyclone-active"]) {
      map.setFilter(id, ["all", ["==", ["get", "kind"], "segment"], ["in", ["get", "id"], ["literal", JSON.parse(active)]]]);
    }
  }
  (map.getSource(NOW) as GeoJSONSource).setData({ type: "FeatureCollection", features: positions.map(({ storm, lat, lng, wind }) => ({
    type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
    properties: { color: cycloneCategory(wind).color, label: [cycloneLabel(storm.name), wind === null ? "" : `${kilometresPerHour(wind)} km/h`].filter(Boolean).join("\n") },
  })) });
  shown.set(map, { data, active });
}

function addLayers(map: MLMap) {
  map.addSource(TRACKS, { type: "geojson", data: EMPTY });
  map.addSource(NOW, { type: "geojson", data: EMPTY });
  const round = { "line-cap": "round", "line-join": "round" } as const;
  const kind = (value: string) => ["==", ["get", "kind"], value] as ["==", ["get", string], string];
  const text = { "text-font": [TYPE.semibold], "text-anchor": "top" as const };
  const halo = { "text-color": "#fff", "text-halo-color": "#221c26", "text-halo-width": 1.5 };
  map.addLayer({ id: "cyclone-casing", type: "line", source: TRACKS, filter: kind("segment"), layout: round,
    paint: { "line-color": "#221c26", "line-width": 3, "line-opacity": 0.25 } });
  map.addLayer({ id: "cyclone-line", type: "line", source: TRACKS, filter: kind("segment"), layout: round,
    paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-opacity": 0.6 } });
  map.addLayer({ id: "cyclone-active-casing", type: "line", source: TRACKS, filter: ["boolean", false], layout: round,
    paint: { "line-color": "#221c26", "line-width": 6.5, "line-opacity": 0.6 } });
  map.addLayer({ id: "cyclone-active", type: "line", source: TRACKS, filter: ["boolean", false], layout: round,
    paint: { "line-color": ["get", "color"], "line-width": 4 } });
  map.addLayer({ id: "cyclone-day", type: "circle", source: TRACKS, filter: kind("day"), minzoom: 3,
    paint: { "circle-radius": 3, "circle-color": ["get", "color"], "circle-stroke-color": "#221c26", "circle-stroke-width": 1 } });
  map.addLayer({ id: "cyclone-name", type: "symbol", source: TRACKS, filter: kind("name"),
    layout: { ...text, "text-field": ["get", "label"], "text-size": 11, "text-offset": [0, 0.5] }, paint: halo });
  map.addLayer({ id: "cyclone-now", type: "circle", source: NOW,
    paint: { "circle-radius": 8, "circle-color": ["get", "color"], "circle-stroke-color": "#fff", "circle-stroke-width": 2.5 } });
  map.addLayer({ id: "cyclone-now-label", type: "symbol", source: NOW,
    layout: { ...text, "text-field": ["get", "label"], "text-size": 14, "text-offset": [0, 0.9], "text-allow-overlap": true }, paint: halo });
}
