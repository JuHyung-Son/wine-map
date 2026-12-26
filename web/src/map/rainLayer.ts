import { MercatorCoordinate, type CustomLayerInterface, type Map as MLMap, type MapSourceDataEvent } from "maplibre-gl";
import type { RainField } from "./regionRain";
import { dropCount, dropPhase, rainScale, rainSpots, sized, stepDrops, type DROPS, type Drop, type Ground, type RainSpots } from "./rainParticles";
import { groundView, type GroundWind } from "./windField";

export const RAIN_LAYER_ID = "weather-rain";
/** Every step of the rain draws the whole map again. The 4 ms slack keeps display jitter from turning 30 fps into 20. */
export const FRAME_MS = 1000 / 30 - 4;
/** land xyz, sky xyz, phase, strength, snow, streak, size, slope xy. */
const FLOATS = 13;
/** Pixels between the points of the elevation grid. Drops land on its points. */
const GRID = 8;
/** From this zoom on every drop reads the ground where it lands, as steps between grid points would show on a slope. */
const EXACT_ZOOM = 14;
/** Half the widths of the finest and the largest streaks, ripples and flakes: CSS pixels on wide maps, metres close up. */
const SIZES = {
  width: { pixels: [0.4, 0.85], metres: [0.18, 0.4] },
  ripple: { pixels: [7, 12], metres: [5, 8.5] },
  flake: { pixels: [2.2, 3.4], metres: [1.8, 2.8] },
};

const VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec2 u_viewport; // CSS pixels
uniform float u_pixel;   // one CSS pixel on the ground at the map centre, in mercator units
uniform float u_distance; // clip w at the map centre
uniform float u_close;    // 0 on wide maps, 1 where sizes are metres
uniform vec2 u_width, u_ripple, u_flake; // finest and largest, CSS pixels at the map centre
layout(location = 0) in vec2 a_corner; // -1..1 across, 0..1 along
layout(location = 1) in vec3 a_land;
layout(location = 2) in vec3 a_sky;
layout(location = 3) in vec4 a_state;
layout(location = 4) in vec3 a_ground; // drop size, slope of the ground
out vec2 v_uv;
out float v_alpha;
flat out int v_shape;
flat out float v_radius; // half the quad's width in CSS pixels
flat out float v_landed;

const vec4 NOWHERE = vec4(2.0, 2.0, 2.0, 1.0);

void main() {
  float phase = a_state.x, strength = a_state.y;
  bool snow = a_state.z > 0.5;
  // Drops over a region that is small on screen are drawn smaller too.
  float a_size = a_ground.x, size = mix(clamp(a_sky.z / u_pixel / 160.0, 0.55, 1.0), 1.0, u_close);
  float landed = phase - 1.0;
  v_landed = max(0.0, landed);

  if (landed >= 0.0 && !snow) { // a ripple that widens on the ground, fast at first
    vec2 across = vec2(a_corner.x, a_corner.y * 2.0 - 1.0);
    float widest = mix(u_ripple.x, u_ripple.y, a_size) * size, radius = widest * mix(0.2, 1.0, sqrt(landed));
    vec2 reach = across * radius * u_pixel; // lies on the slope, a little above it
    gl_Position = u_matrix * vec4(a_land + vec3(reach, dot(reach, a_ground.yz) + 0.12 * widest * u_pixel), 1.0);
    float near = gl_Position.w > 0.0 ? u_distance / gl_Position.w : 0.0;
    v_uv = across;
    v_shape = 1;
    v_radius = radius * near;
    // Far ripples are only a few pixels wide and would read as specks.
    v_alpha = smoothstep(0.0, 0.12, landed) * pow(1.0 - landed, 1.5) * mix(0.6, 0.95, a_size) * smoothstep(2.0, 6.0, widest * near);
    return;
  }

  float up = max(0.0, 1.0 - phase);
  vec4 head = u_matrix * vec4(a_land + a_sky * up, 1.0);
  vec4 tail = snow ? head : u_matrix * vec4(a_land + a_sky * min(1.0, up + a_state.w), 1.0);
  if (head.w <= 0.0 || tail.w <= 0.0) { gl_Position = NOWHERE; return; }
  // Closer drops are wider and clearer, those on far slopes finer and fainter.
  float near = u_distance / head.w;
  vec2 along = (tail.xy / tail.w - head.xy / head.w) * u_viewport;
  along = !snow && length(along) > 0.01 ? normalize(along) : vec2(0.0, 1.0);
  // In metres this is plain perspective, only never too fine to see, and gone before a drop fills the screen.
  float scale = mix(clamp(near, 0.5, 2.0), near, u_close);
  // Rain leaves a pixel on both sides of the widest part for a soft edge.
  float radius = snow ? mix(u_flake.x, u_flake.y, strength) * scale * max(size, 0.8)
    : max(0.3, mix(u_width.x, u_width.y, a_size) * scale * max(size, 0.8)) + 1.0;
  vec2 offset = vec2(along.y, -along.x) * a_corner.x * radius;
  if (snow) offset.y += (a_corner.y * 2.0 - 1.0) * radius;
  gl_Position = mix(head, tail, a_corner.y);
  gl_Position.xy += offset * 2.0 / u_viewport * gl_Position.w;
  v_uv = vec2(a_corner.x, snow ? a_corner.y * 2.0 - 1.0 : a_corner.y);
  v_shape = snow ? 2 : 0;
  v_radius = radius;
  v_alpha = (snow ? mix(0.45, 1.0, sqrt(strength)) * clamp(near, 0.3, 1.0) : mix(0.55, 0.95, a_size) * mix(0.75, 1.0, strength) * clamp(near, 0.35, 1.0))
    * smoothstep(0.0, 0.2, phase) * (1.0 - v_landed) * (1.0 - smoothstep(4.0, 9.0, near) * u_close)
    * (snow ? 1.0 : 1.0 / (1.0 + 0.22 * (radius - 1.0))); // a wide streak is the same water spread thinner
}`;

// Ice-white where the light catches a drop and steel blue elsewhere, so it shows up on satellite, cream and night maps alike.
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_alpha;
flat in int v_shape;
flat in float v_radius;
flat in float v_landed;
out vec4 color;
const vec3 ICE = vec3(0.88, 0.96, 1.0), SKY = vec3(0.56, 0.75, 0.93), STEEL = vec3(0.24, 0.38, 0.55), RIM = vec3(0.13, 0.20, 0.31);

/** A soft line around r = at. */
float crest(float r, float at, float width) {
  float d = (r - at) / width;
  return exp(-d * d);
}

void main() {
  if (v_shape == 0) { // a teardrop drawn long: pointed below, widest just behind, and thinning out to nothing above
    float y = v_uv.y, body = smoothstep(-0.015, 0.09, y) * pow(1.0 - y, 0.8);
    float across = abs(v_uv.x) * v_radius, width = (v_radius - 1.0) * body;
    float core = 1.0 - smoothstep(max(0.0, width - 0.5), width + 0.6, across);
    float glow = 1.0 - smoothstep(width, width + 1.0, across);
    float fade = smoothstep(0.0, 0.04, y) * pow(1.0 - y, 1.4);
    float light = core * fade, shade = glow * fade * 0.35 * (1.0 - light);
    color = vec4(mix(ICE, SKY, smoothstep(0.0, 0.25, y)) * light + STEEL * shade, light + shade) * v_alpha;
  } else if (v_shape == 1) { // a crest, a fainter one inside it, and the shade between them
    float r = length(v_uv), width = max(0.035, 0.9 / max(v_radius, 1.0));
    float inner = smoothstep(0.25, 0.6, v_landed) * 0.45;
    // Light comes from the far side, so a ripple is not an even circle.
    float light = (crest(r, 0.78, width) + inner * crest(r, 0.4, width)) * (0.6 + 0.4 * v_uv.y / max(r, 0.01)) * 0.75;
    float shade = crest(r, 0.62, width * 1.6) * 0.3 * (1.0 - light);
    color = vec4(mix(SKY, ICE, 0.5) * light + STEEL * shade, light + shade) * v_alpha * (1.0 - smoothstep(0.9, 1.0, r));
  } else {
    float r = length(v_uv), core = 1.0 - smoothstep(0.45, 0.7, r), rim = (1.0 - smoothstep(0.7, 1.0, r)) * 0.4;
    color = vec4(vec3(0.80, 0.91, 1.0) * core + RIM * rim * (1.0 - core), core + rim * (1.0 - core)) * v_alpha;
  }
}`;

export function link(gl: WebGL2RenderingContext, name: string, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ": " + gl.getProgramInfoLog(program));
  return program;
}

/**
 * Ground heights and slopes on a grid over the view, read from the terrain the first time a drop lands on a point,
 * and close up at the very place.
 * Without terrain the ground is at 0 m.
 */
export function elevationGrid(map: Pick<MLMap, "getZoom" | "queryTerrainElevation">) {
  let points = new Map<number, ReturnType<Ground>>(), zoom = NaN;
  const height = (x: number, y: number) => {
    const place = new MercatorCoordinate(x, y).toLngLat();
    return MercatorCoordinate.fromLngLat(place, map.queryTerrainElevation(place) ?? 0).z;
  };
  /** `reach` is about as far as a ripple does. */
  const read = (x: number, y: number, reach: number): ReturnType<Ground> => ({
    x, y, z: height(x, y),
    slope: [(height(x + reach, y) - height(x - reach, y)) / (2 * reach), (height(x, y + reach) - height(x, y - reach)) / (2 * reach)],
  });
  const ground: Ground = (lng, lat) => {
    const level = Math.floor(map.getZoom());
    if (level !== zoom) { points = new Map(); zoom = level; }
    const step = GRID / (512 * 2 ** level), exact = MercatorCoordinate.fromLngLat([lng, lat]);
    if (level >= EXACT_ZOOM) return read(exact.x, exact.y, GRID / (512 * 2 ** EXACT_ZOOM) / 4);
    const col = Math.round(exact.x / step), row = Math.round(exact.y / step), key = col * 2 ** 26 + row;
    let point = points.get(key);
    if (!point) points.set(key, point = read(col * step, row * step, step));
    return point;
  };
  return { ground, clear: () => points.clear() };
}

/** Rain and snow in the map's own 3D space, so that camera, perspective and hills treat them like anything else there. */
export function rainLayer(windNow: () => GroundWind | undefined): CustomLayerInterface & { update: (field: RainField, level: keyof typeof DROPS) => void } {
  let map: MLMap | undefined;
  let field: RainField = [], level: keyof typeof DROPS = "on";
  let grid: ReturnType<typeof elevationGrid>;
  let spots: RainSpots | undefined; // unset when the camera or the rain changed
  let drops: Drop[] = [];
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let program: WebGLProgram, corners: WebGLBuffer, instances: WebGLBuffer, vao: WebGLVertexArrayObject;
  let uniforms: Record<"matrix" | "viewport" | "pixel" | "distance" | "close" | keyof typeof SIZES, WebGLUniformLocation | null>;
  let data = new Float32Array(0);

  const onMove = () => { spots = undefined; };
  const onTerrain = () => grid.clear();
  const onSource = (event: MapSourceDataEvent) => { if (event.sourceId === map?.getTerrain()?.source) grid.clear(); };

  return {
    id: RAIN_LAYER_ID, type: "custom", renderingMode: "3d",
    update(nextField, nextLevel) {
      field = nextField;
      level = nextLevel;
      spots = undefined;
      map?.triggerRepaint();
    },
    onAdd(added, gl) {
      map = added;
      grid = elevationGrid(map);
      program = link(gl, "rain", VERTEX, FRAGMENT);
      const at = (name: string) => gl.getUniformLocation(program, "u_" + name);
      uniforms = { matrix: at("matrix"), viewport: at("viewport"), pixel: at("pixel"), distance: at("distance"), close: at("close"),
        width: at("width"), ripple: at("ripple"), flake: at("flake") };
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      corners = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      instances = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      for (const [index, size, offset] of [[1, 3, 0], [2, 3, 3], [3, 4, 6], [4, 3, 10]]) {
        gl.enableVertexAttribArray(index);
        gl.vertexAttribPointer(index, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
        gl.vertexAttribDivisor(index, 1);
      }
      gl.bindVertexArray(null);
      map.on("move", onMove);
      map.on("resize", onMove);
      map.on("terrain", onTerrain);
      map.on("sourcedata", onSource);
    },
    render(gl, args) {
      if (!map || !field.length && !drops.length) return;
      const now = performance.now(), { clientWidth: width, clientHeight: height } = map.getCanvas();
      if (!width || !height) return;
      spots ??= rainSpots(groundView(map, width, height), field);
      drops = stepDrops(drops, spots, dropCount(spots, level), last ? (now - last) / 1000 : 0, windNow(), grid.ground);
      last = now;
      if (!drops.length) return;

      // Mercator units need more digits than a float has, so everything is relative to the map centre.
      const { lng, lat } = map.getCenter(), centre = MercatorCoordinate.fromLngLat([lng, lat]);
      if (data.length < drops.length * FLOATS) data = new Float32Array(drops.length * FLOATS);
      drops.forEach((drop, i) => {
        const { land: [x, y, z], sky } = drop;
        data.set([x - centre.x, y - centre.y, z, ...sky, dropPhase(drop), drop.strength, drop.snow ? 1 : 0, drop.streak, drop.size, ...drop.slope], i * FLOATS);
      });
      const matrix = Float64Array.from(args.defaultProjectionData.mainMatrix);
      for (let i = 0; i < 4; i++) matrix[12 + i] += matrix[i] * centre.x + matrix[4 + i] * centre.y;
      const { z } = grid.ground(lng, lat);

      gl.useProgram(program);
      gl.uniformMatrix4fv(uniforms.matrix, false, Float32Array.from(matrix));
      gl.uniform2f(uniforms.viewport, width, height);
      gl.uniform1f(uniforms.pixel, 1 / spots.view.worldSize);
      gl.uniform1f(uniforms.distance, matrix[11] * z + matrix[15]);
      const scale = rainScale(spots.view);
      gl.uniform1f(uniforms.close, scale.close);
      for (const name of ["width", "ripple", "flake"] as const) {
        const { pixels, metres } = SIZES[name];
        gl.uniform2f(uniforms[name], sized(scale, pixels[0], metres[0]), sized(scale, pixels[1], metres[1]));
      }
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, instances);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, drops.length * FLOATS), gl.DYNAMIC_DRAW);
      // Hidden by hills and buildings, but not hiding each other.
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drops.length);
      gl.bindVertexArray(null);

      // Counted from the start of this frame, so that the time it took to draw does not delay the next one.
      const spent = performance.now() - Number(document.timeline.currentTime);
      timer ??= setTimeout(() => { timer = undefined; map?.triggerRepaint(); }, Math.max(0, FRAME_MS - spent));
    },
    onRemove(removed, gl) {
      clearTimeout(timer);
      timer = undefined;
      removed.off("move", onMove);
      removed.off("resize", onMove);
      removed.off("terrain", onTerrain);
      removed.off("sourcedata", onSource);
      gl.deleteProgram(program);
      gl.deleteBuffer(corners);
      gl.deleteBuffer(instances);
      gl.deleteVertexArray(vao);
      map = undefined;
      spots = undefined;
      drops = [];
      last = 0;
    },
  };
}
