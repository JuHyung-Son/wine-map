/** Flat maps and exports: full Retina detail. */
export const fullPixelRatio = () => Math.min(globalThis.devicePixelRatio || 1, 2);

/** 3D shades the whole screen for every frame, so desktops draw it with fewer pixels. Phones and tablets keep 2. */
export const mapPixelRatio = (terrain: boolean) =>
  terrain && !globalThis.matchMedia?.("(pointer: coarse)").matches ? Math.min(fullPixelRatio(), 1.5) : fullPixelRatio();
