import type { Map as MLMap } from "maplibre-gl";

/**
 * Runs once the map is idle again after the camera, its data or its style changed. "idle" alone also fires after
 * every frame of the falling rain, which is no reason to read the whole map again.
 */
export function onSettled(map: Pick<MLMap, "on" | "off">, run: () => void): () => void {
  let changed = true;
  const mark = () => { changed = true; };
  const idle = () => {
    if (!changed) return;
    changed = false;
    run();
  };
  const events = ["move", "data", "terrain", "resize"] as const;
  for (const event of events) map.on(event, mark);
  map.on("idle", idle);
  return () => {
    for (const event of events) map.off(event, mark);
    map.off("idle", idle);
  };
}
