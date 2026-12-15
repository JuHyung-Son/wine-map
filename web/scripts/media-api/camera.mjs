function arc(angle) {
  return ((angle % 360) + 540) % 360 - 180;
}

// Monotone cubic Hermite: zero velocity at stops and direction changes,
// shared velocity at through-points, even when adjacent durations differ.
function tangent(before, after) {
  if (before * after <= 0) return 0;
  return 2 / (1 / before + 1 / after);
}

function pose({ center, zoom, pitch, bearing }) {
  return { center, zoom, pitch, bearing };
}

export function cameraAt({ path, orbit }, t) {
  if (t <= 0) return pose(path[0]);
  const i = path.findIndex(point => point.t >= t);
  if (i < 0) {
    const last = path.at(-1);
    const camera = pose(last);
    if (orbit) camera.bearing += orbit.bearingPerSecond * (t - last.t);
    return camera;
  }
  if (path[i].t === t) return pose(path[i]);

  const a = path[i - 1], b = path[i];
  const duration = b.t - a.t;
  const u = (t - a.t) / duration;
  function interpolate(value, angular = false) {
    const delta = (p, q) => angular ? arc(value(q) - value(p)) : value(q) - value(p);
    const d = delta(a, b);
    if (a.ease === "linear") return value(a) + d * u;
    const velocity = (p, q) => delta(p, q) / (q.t - p.t);
    const prev = path[i - 2], next = path[i + 1];
    const smooth = (p) => p && (!p.ease || p.ease === "smooth");
    const start = smooth(a) && smooth(prev) ? tangent(velocity(prev, a), d / duration) : 0;
    const end = smooth(a) && smooth(b) && next ? tangent(d / duration, velocity(b, next)) : 0;
    return value(a) + d * u * u * (3 - 2 * u)
      + duration * u * (1 - u) * ((1 - u) * start - u * end);
  }

  return {
    center: [interpolate(p => p.center[0]), interpolate(p => p.center[1])],
    zoom: interpolate(p => p.zoom),
    pitch: interpolate(p => p.pitch),
    bearing: interpolate(p => p.bearing, true),
  };
}
