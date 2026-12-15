function arc(angle) {
  return ((angle % 360) + 540) % 360 - 180;
}

const MIN_ROTATION_ZOOM = 12;

export function cameraWarnings(scene) {
  const { path, orbit } = scene;
  const warnings = [];
  const warn = t => warnings.push({
    code: "WIDE_ROTATION", message: `Rotate only at zoom ${MIN_ROTATION_ZOOM} or higher.`, t,
  });
  // Zoom is monotone on each leg. Find the crossing with the same easing as
  // the renderer, including wide intervals shorter than one frame.
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (arc(b.bearing - a.bearing) === 0 || Math.min(a.zoom, b.zoom) >= MIN_ROTATION_ZOOM) continue;
    let start = a.t, end = b.t;
    if (a.zoom > MIN_ROTATION_ZOOM) {
      while (end - start > 1e-6) {
        const mid = (start + end) / 2;
        if (cameraAt(scene, mid).zoom >= MIN_ROTATION_ZOOM) start = mid;
        else end = mid;
      }
    }
    warn(start);
  }
  const last = path.at(-1);
  if (orbit?.bearingPerSecond && last.zoom < MIN_ROTATION_ZOOM) warn(last.t);
  return warnings;
}

// Monotone cubic Hermite: zero velocity at stops and direction changes,
// shared velocity at through-points, even when adjacent durations differ.
function tangent(before, after) {
  if (before * after <= 0) return 0;
  return 2 / (1 / before + 1 / after);
}

export function smoothElevation(start, end, duration, t) {
  if (t >= duration) return end;
  const u = t / duration;
  return start + (end - start) * u * u * (3 - 2 * u);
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
