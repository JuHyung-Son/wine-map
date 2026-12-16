import type { Map } from "maplibre-gl";
import type { LookAt } from "../api";

export function moveTourCamera(map: Map, view: LookAt) {
  const { longitude, latitude, range, tilt, heading } = view;
  const { clientWidth, clientHeight } = map.getCanvas();
  // Fit the vertical span of the original KML view (35°) on the short
  // axis too, so the coastline stays in frame on a portrait phone.
  const span = 2 * range * Math.tan(35 * Math.PI / 360);
  const metresPerPixel = span / Math.min(clientWidth, clientHeight);
  const zoom = Math.log2(40075016.686 * Math.cos(latitude * Math.PI / 180) / (512 * metresPerPixel));
  map.stop();
  map.easeTo({
    center: [longitude, latitude],
    zoom,
    pitch: tilt,
    bearing: Math.min(map.getZoom(), zoom) >= 10 ? heading : map.getBearing(),
    freezeElevation: true,
    duration: 1100,
  });
}
