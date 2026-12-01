/** True when this browser can create a WebGL2 context, which MapLibre 6 requires. */
export function webgl2Available(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!canvas.getContext("webgl2");
  } catch {
    return false;
  }
}
