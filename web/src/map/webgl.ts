let probed: boolean | undefined;

/** Test hook: forget the cached probe result. */
export function resetWebgl2Probe(): void {
  probed = undefined;
}

/**
 * True when this browser can create a WebGL2 context, which MapLibre 6 requires.
 * The probe runs once per page; the throwaway context is released right away so
 * it neither counts against the browser's context limit nor competes with the
 * map for GPU memory.
 */
export function webgl2Available(): boolean {
  if (probed !== undefined) return probed;
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = document.createElement("canvas").getContext("webgl2");
  } catch { /* treated as unavailable */ }
  probed = !!gl;
  try {
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { /* the probe result stands even if the context cannot be released */ }
  return probed;
}
