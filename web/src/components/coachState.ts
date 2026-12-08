/** localStorage flag: the tour was finished or skipped once. */
export const GUIDE_KEY = "winegis.guide.v1";

export const guideSeen = () => {
  try {
    return localStorage.getItem(GUIDE_KEY) === "done";
  } catch {
    return true; // storage blocked: never nag
  }
};

export const markGuideSeen = () => {
  try {
    localStorage.setItem(GUIDE_KEY, "done");
  } catch {
    /* storage blocked */
  }
};

/** The first-visit tour mounts only once the map has actually loaded. A WebGL
 *  fallback, or a map that never loads, holds it back without calling markGuideSeen,
 *  so it can still appear later in a browser that supports WebGL2. */
export function showCoach(opts: {
  requested: boolean;
  catalogReady: boolean;
  hasSelection: boolean;
  webglFallback: boolean;
  mapLoaded: boolean;
}): boolean {
  return opts.requested && opts.catalogReady && !opts.hasSelection && !opts.webglFallback && opts.mapLoaded;
}
