// Node runs without Vite's TS loader. The scene round-trip test checks these
// values against the app's scene reader, regions and layer defaults.
const regions = [
  "burgundy", "bordeaux", "rhone", "champagne", "alsace", "beaujolais", "loire",
  "jura", "languedoc", "roussillon", "provence", "sud-ouest", "savoie", "corse",
  "napa", "sonoma", "willamette", "priorat", "ribera", "rioja", "galicia", "barolo",
  "barbaresco", "chianti-classico", "etna",
];
const defaults = {
  grades: true, vineyards: true, lieuxdits: true, soil: false,
  soilOpacity: 0.6, hydro: false, terroir: false, domaines: true, crus: true,
};

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function fields(obj, name, allowed) {
  check(obj && typeof obj === "object" && !Array.isArray(obj), name + " must be an object");
  check(Object.keys(obj).every(key => allowed.includes(key)), name + " contains an unknown field; allowed: " + allowed.join(", "));
}

function range(n, name, min, max) {
  check(Number.isFinite(n) && n >= min && n <= max, name + " must be a number in [" + min + ", " + max + "]");
}

function choice(value, name, allowed) {
  check(allowed.includes(value), name + " must be one of: " + allowed.join(", "));
}

function position(point, name, [west, south, east, north]) {
  check(Array.isArray(point) && point.length === 2, name + " must be [lng, lat]");
  range(point[0], name + "[0]", west, east);
  range(point[1], name + "[1]", south, north);
}

function camera(point, name, waypoint = false) {
  const keys = ["center", "zoom", "pitch", "bearing"];
  fields(point, name, waypoint ? [...keys, "t", "ease"] : keys);
  position(point.center, name + ".center", [-130, 35, 19.2, 49.7]);
  range(point.zoom, name + ".zoom", 7, 18);
  range(point.pitch, name + ".pitch", 0, 75);
  range(point.bearing, name + ".bearing", -360, 360);
  if (point.ease !== undefined) choice(point.ease, name + ".ease", ["smooth", "easeInOut", "linear"]);
}

function cameraPath(scene, duration) {
  if (scene.path === undefined) {
    camera(scene.camera, "scene.camera");
    const path = [{ ...scene.camera, t: 0 }];
    if (scene.endCamera !== undefined) {
      camera(scene.endCamera, "scene.endCamera");
      path.push({ ...scene.endCamera, t: duration });
    }
    return path;
  }
  check(scene.camera === undefined && scene.endCamera === undefined, "scene.path cannot be combined with camera or endCamera");
  const path = scene.path;
  check(Array.isArray(path) && path.length >= 2 && path.length <= 100, "scene.path must have 2–100 waypoints");
  path.forEach((point, i) => {
    const name = "scene.path[" + i + "]";
    camera(point, name, true);
    range(point.t, name + ".t", 0, duration);
    if (i === 0) check(point.t === 0, "scene.path must start at t=0");
    else check(point.t > path[i - 1].t, name + ".t must increase strictly");
  });
  return path;
}

function validateLayers(layers, name) {
  fields(layers, name, Object.keys(defaults));
  for (const [key, value] of Object.entries(layers)) {
    if (key === "soilOpacity") range(value, name + ".soilOpacity", 0, 1);
    else check(typeof value === "boolean", name + "." + key + " must be boolean");
  }
}

function validateAnnotations(annotations) {
  check(Array.isArray(annotations) && annotations.length <= 50, "scene.annotations must be an array of at most 50 pins");
  const ids = new Set();
  annotations.forEach((pin, i) => {
    const name = "scene.annotations[" + i + "]";
    fields(pin, name, ["id", "title", "memo", "position"]);
    check(typeof pin.id === "string" && pin.id && pin.id.length <= 80 && !ids.has(pin.id), name + ".id must be unique, 1–80 characters");
    ids.add(pin.id);
    check(typeof pin.title === "string" && pin.title.length <= 80, name + ".title must be a string of at most 80 characters");
    check(typeof pin.memo === "string" && pin.memo.length <= 2000, name + ".memo must be a string of at most 2000 characters");
    position(pin.position, name + ".position", [-180, -85, 180, 85]);
  });
}

function appellation(id, name) {
  check(typeof id === "string" && id.trim() && id.length <= 300, name + ".selectAppellation must be an ID of 1–300 characters");
}

function validateEvents(events, duration) {
  check(Array.isArray(events) && events.length <= 100, "scene.events must be an array of at most 100 events");
  events.forEach((event, i) => {
    const name = "scene.events[" + i + "]";
    fields(event, name, ["t", "selectAppellation", "clearSelection", "setLayers"]);
    range(event.t, name + ".t", 0, (Math.round(duration * 30) - 1) / 30);
    if (i) check(event.t >= events[i - 1].t, name + ".t must not precede the previous event");
    check(Object.keys(event).length === 2, name + " must contain exactly one action");
    if ("selectAppellation" in event) appellation(event.selectAppellation, name);
    else if ("setLayers" in event) validateLayers(event.setLayers, name + ".setLayers");
    else check(event.clearSelection === true, name + ".clearSelection must be true");
  });
}

export function parseRequest(input) {
  fields(input, "request", ["format", "width", "height", "duration", "scene"]);
  const { format, width, height, duration, scene } = input;
  choice(format, "format", ["png", "mp4"]);
  check((width === 1080 && height === 1920) || (width === 1920 && height === 1080), "size must be 1080x1920 or 1920x1080");
  const movie = format === "mp4";
  if (movie) {
    range(duration, "duration", 1, 30);
    check(Math.abs(duration * 30 - Math.round(duration * 30)) < 1e-8, "duration must cover whole frames at 30 fps");
  } else check(duration === undefined, "duration is only valid for mp4");

  const keys = ["region", "basemap", "lang", "terrain", "terrainExaggeration", "showUI", "layers",
    "analysis", "annotations", "selectAppellation", "selectionKind", "camera", "cameraElevation"];
  fields(scene, "scene", movie ? [...keys, "endCamera", "path", "orbit", "events"] : keys);
  const { camera: start, endCamera, ...state } = scene;
  const result = {
    region: "burgundy", basemap: "plan", lang: "ko", terrain: false, cameraElevation: "smooth", showUI: false,
    analysis: "none", selectionKind: "climat", annotations: [], layers: {}, events: [], ...state,
    path: cameraPath(scene, duration),
  };
  choice(result.region, "scene.region", regions);
  choice(result.basemap, "scene.basemap", ["plan", "satellite"]);
  choice(result.lang, "scene.lang", ["ko", "en", "ja"]);
  choice(result.analysis, "scene.analysis", ["none", "slope", "aspect"]);
  choice(result.cameraElevation, "scene.cameraElevation", ["smooth", "terrain"]);
  choice(result.selectionKind, "scene.selectionKind", ["climat", "bx", "ava", "priorat", "fr"]);
  check(typeof result.terrain === "boolean", "scene.terrain must be boolean");
  check(typeof result.showUI === "boolean", "scene.showUI must be boolean");
  if ("terrainExaggeration" in result) {
    check(result.terrain, "scene.terrainExaggeration requires terrain:true");
    range(result.terrainExaggeration, "scene.terrainExaggeration", 0.1, 5);
  }
  if ("orbit" in result) {
    fields(result.orbit, "scene.orbit", ["bearingPerSecond"]);
    range(result.orbit.bearingPerSecond, "scene.orbit.bearingPerSecond", -360, 360);
    check(result.path.at(-1).t < duration, "scene.orbit needs a hold after the final waypoint");
  }
  if ("selectAppellation" in result) appellation(result.selectAppellation, "scene");
  validateLayers(result.layers, "scene.layers");
  result.layers = { ...defaults, ...result.layers };
  validateAnnotations(result.annotations);
  validateEvents(result.events, duration);
  return { ...input, scene: result };
}

// Same query as scenes.ts. Install before React starts, without sending pin memos to the server.
export function sceneQuery(scene, camera) {
  const { region, basemap, analysis, layers, annotations, lang, terrain, selectionKind, selectAppellation } = scene;
  const view = [...camera.center, camera.zoom, camera.bearing % 360, camera.pitch].join(",");
  const query = new URLSearchParams({ debug: "1", lang, view,
    scene: JSON.stringify({ v: 1, region, basemap, analysis, layers, annotations }),
  });
  if (terrain) query.set("terrain", "1");
  if (selectAppellation) {
    query.set("kind", selectionKind);
    query.set("id", selectAppellation);
  }
  return "?" + query;
}
