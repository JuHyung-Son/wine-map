/**
 * Satellite and elevation tiles wait in one MapLibre queue, 16 at a time by default. A 3D view asks for about 16
 * elevation tiles first, which holds back every satellite tile. `touch` is MapView's (pointer: coarse) check;
 * phones and tablets keep 16 because of their smaller memory and slower connections.
 */
export const maxParallelImageRequests = (touch: boolean) => touch ? 16 : 32;
