import type { Map } from "maplibre-gl";

export function collapseAttribution(map: Map) {
  const credits = map.getContainer().querySelector<HTMLDetailsElement>(".maplibregl-ctrl-attrib");
  if (!credits) return;
  // MapLibre opens compact credits when it first finds a non-empty attribution.
  credits.classList.add("maplibregl-compact");
  credits.classList.remove("maplibregl-compact-show");
  credits.open = false;
}
