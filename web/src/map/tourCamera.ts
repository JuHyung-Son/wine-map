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
  const bearing = Math.min(map.getZoom(), zoom) >= 10 ? heading : map.getBearing();
  // When the original heading cannot be used, fit the rotated frame too.
  // Otherwise the Rías Baixas coastline falls off the edge of a portrait map.
  const angle = (heading - bearing) * Math.PI / 180;
  const aspect = Math.max(clientWidth, clientHeight) / Math.min(clientWidth, clientHeight);
  const extent = Math.abs(Math.cos(angle)) + aspect * Math.abs(Math.sin(angle));
  map.stop();
  map.easeTo({
    center: [longitude, latitude],
    zoom: zoom - Math.log2(extent),
    pitch: tilt,
    bearing,
    freezeElevation: true,
    duration: 1100,
  });
}
