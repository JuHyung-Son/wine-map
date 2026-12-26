import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap, type MapSourceDataEvent } from "maplibre-gl";
import { CLOUDS, cloudDrift, cloudLevels, cloudOpacity, cloudPuffs, cloudReach, cloudsAround, cloudShadow, maxPuffs, smooth } from "./cloudField";
import { FRAME_MS, link } from "./rainLayer";
import { MAX_STEP } from "./rainParticles";
import { skyAt, type CellWeather } from "./regionRain";
import type { Basemap } from "./style";
import { groundView, screenToLngLat, windAt, type GroundView, type GroundWind } from "./windField";

export const CLOUD_LAYER_ID = "weather-clouds";
/** centre xyz, radius, alpha, height in the cloud, wet, turn of the noise. */
const FLOATS = 8;
const NOISE = 128, SHADOW_MAP = 512;
/** CSS pixels between the points of the sheet that carries the shadows over the ground, and how far it hangs past the screen. */
const SHEET = 28, HANG = 4;

const VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec2 u_viewport;
uniform float u_pixel;    // one CSS pixel on the ground at the map centre, in mercator units
uniform float u_distance; // clip w at the map centre
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 a_ball;
layout(location = 2) in vec4 a_look;
out vec2 v_uv;
out vec2 v_noise;
out float v_alpha;
flat out float v_height, v_wet;

void main() {
  gl_Position = u_matrix * vec4(a_ball.xyz, 1.0);
  float near = u_distance / gl_Position.w;
  // A cloud right in front of the camera would hide the map.
  v_alpha = a_look.x * (1.0 - smoothstep(1.7, 3.0, near));
  if (gl_Position.w <= 0.0 || v_alpha <= 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position.xy += a_corner * a_ball.w / u_pixel * near * 2.0 / u_viewport * gl_Position.w;
  v_uv = a_corner;
  float c = cos(a_look.w), s = sin(a_look.w);
  v_noise = mat2(c, s, -s, c) * a_corner * 0.22 + a_look.w;
  v_height = a_look.y;
  v_wet = a_look.z;
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_noise;
uniform vec3 u_sun; // right, up and toward the camera
uniform vec3 u_lit, u_shade;
in vec2 v_uv;
in vec2 v_noise;
in float v_alpha;
flat in float v_height, v_wet;
out vec4 color;

void main() {
  float r = length(v_uv), n = texture(u_noise, v_noise).r;
  float a = (1.0 - smoothstep(0.35, 0.95, r + (n - 0.5) * 0.9)) * (1.0 - smoothstep(0.85, 1.0, r)) * v_alpha;
  if (a < 0.004) discard;
  vec3 normal = vec3(v_uv, sqrt(max(0.0, 1.0 - r * r)));
  float sun = 0.5 + 0.5 * dot(normal, u_sun);
  float light = clamp(sun * 0.55 + (v_height + v_uv.y * 0.18) * 0.6 + (n - 0.5) * 0.35, 0.0, 1.0);
  vec3 base = mix(u_shade, u_lit, smoothstep(0.1, 1.05, light));
  color = vec4(base * mix(vec3(1.0), vec3(0.42, 0.45, 0.50), v_wet) * a, a);
}`;

// The clouds as the sun sees them, laid on the plane at the height of the map centre.
const CAST_VERTEX = `#version 300 es
uniform vec2 u_middle, u_offset;
uniform float u_reach, u_level;
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 a_ball;
layout(location = 2) in vec4 a_look;
out vec2 v_uv;
flat out float v_alpha;
void main() {
  vec2 at = a_ball.xy + u_offset * (a_ball.z - u_level) + a_corner * a_ball.w;
  gl_Position = vec4((at - u_middle) / u_reach, 0.0, 1.0);
  v_uv = a_corner;
  v_alpha = a_look.x;
}`;
const CAST_FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
flat in float v_alpha;
out vec4 color;
void main() { color = vec4((1.0 - smoothstep(0.3, 1.0, length(v_uv))) * v_alpha * 0.75); }`;

// A sheet that follows the ground and takes its shade from the texture above.
const SHEET_VERTEX = `#version 300 es
uniform mat4 u_matrix;
uniform vec2 u_middle, u_offset;
uniform float u_reach, u_level, u_pixel, u_distance;
layout(location = 0) in vec3 a_place;
out vec2 v_uv;
void main() {
  gl_Position = u_matrix * vec4(a_place, 1.0);
  // Its points are further apart than those of the terrain, so it is compared with the hills as if it were a little higher.
  float lift = 14.0 * u_pixel * max(gl_Position.w / u_distance, 0.5);
  vec4 above = u_matrix * vec4(a_place + vec3(0.0, 0.0, lift), 1.0);
  if (above.w > 0.0 && gl_Position.w > 0.0) gl_Position.z = above.z / above.w * gl_Position.w;
  v_uv = (a_place.xy - u_offset * (a_place.z - u_level) - u_middle) / u_reach * 0.5 + 0.5;
}`;
const SHEET_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_cast;
uniform float u_strength;
in vec2 v_uv;
out vec4 color;
void main() {
  if (any(lessThan(v_uv, vec2(0.0))) || any(greaterThan(v_uv, vec2(1.0)))) discard;
  float a = texture(u_cast, v_uv).a * u_strength;
  color = vec4(vec3(0.02, 0.04, 0.09) * a, a);
}`;

/** Tiling noise from a few octaves of smoothed random lattices. */
function noise(): Uint8Array {
  const sum = new Float32Array(NOISE * NOISE);
  for (let cells = 4, weight = 0.5; cells <= 64; cells *= 2, weight /= 2) {
    const lattice = Float32Array.from({ length: cells * cells }, Math.random), step = NOISE / cells;
    const at = (col: number, row: number) => lattice[row % cells * cells + col % cells];
    for (let i = 0; i < sum.length; i++) {
      const x = i % NOISE / step, y = Math.floor(i / NOISE) / step, col = Math.floor(x), row = Math.floor(y);
      const fx = smooth(0, 1, x - col), fy = smooth(0, 1, y - row);
      sum[i] += weight * ((at(col, row) * (1 - fx) + at(col + 1, row) * fx) * (1 - fy) + (at(col, row + 1) * (1 - fx) + at(col + 1, row + 1) * fx) * fy);
    }
  }
  return Uint8Array.from(sum, value => Math.min(255, Math.max(0, (value - 0.5) * 1.6 + 0.5) * 255));
}

type Rgb = [number, number, number];
const mix = (from: Rgb, to: Rgb, share: number) => from.map((value, i) => value + (to[i] - value) * share) as Rgb;

/** Colours of the bright and the shaded side: white by day, warm when the sun is low, and dim at night. `height` is that of the light in degrees. */
function cloudLight(elevation: number): { lit: Rgb; shade: Rgb; height: number } {
  const day = smooth(-6, 6, elevation), low = 1 - smooth(4, 22, elevation);
  return {
    lit: mix([0.5, 0.55, 0.67], mix([1, 1, 0.99], [1, 0.84, 0.68], low), day),
    shade: mix([0.22, 0.26, 0.36], mix([0.45, 0.51, 0.61], [0.42, 0.4, 0.51], low), day),
    height: 60 + (elevation - 60) * day, // at night a faint light from above
  };
}

export interface CloudScene {
  field: CellWeather[];
  sun: { azimuth: number; elevation: number };
  basemap: Basemap;
  level: keyof typeof CLOUDS;
  /** Reduced motion: the clouds stand still. */
  still: boolean;
}

interface Gpu {
  puffs: WebGLProgram; cast: WebGLProgram; sheet: WebGLProgram;
  noise: WebGLTexture; shade: WebGLTexture; frame: WebGLFramebuffer;
  corners: WebGLBuffer; instances: WebGLBuffer; places: WebGLBuffer; faces: WebGLBuffer;
  ball: WebGLVertexArrayObject; ground: WebGLVertexArrayObject;
}

function createGpu(gl: WebGL2RenderingContext): Gpu {
  const texture = (size: number, inner: number, format: number, data: Uint8Array | null, wrap: number) => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, size, size, 0, format, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return made;
  };
  gl.activeTexture(gl.TEXTURE0);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  const gpu: Gpu = {
    puffs: link(gl, "clouds", VERTEX, FRAGMENT), cast: link(gl, "cloud shadows", CAST_VERTEX, CAST_FRAGMENT), sheet: link(gl, "shadow sheet", SHEET_VERTEX, SHEET_FRAGMENT),
    noise: texture(NOISE, gl.R8, gl.RED, noise(), gl.REPEAT), shade: texture(SHADOW_MAP, gl.RGBA8, gl.RGBA, null, gl.CLAMP_TO_EDGE), frame: gl.createFramebuffer(),
    corners: gl.createBuffer(), instances: gl.createBuffer(), places: gl.createBuffer(), faces: gl.createBuffer(),
    ball: gl.createVertexArray(), ground: gl.createVertexArray(),
  };
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gpu.shade, 0);
  gl.bindVertexArray(gpu.ball);
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.instances);
  for (const index of [1, 2]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 4, gl.FLOAT, false, FLOATS * 4, (index - 1) * 16);
    gl.vertexAttribDivisor(index, 1);
  }
  gl.bindVertexArray(gpu.ground);
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.places);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.faces);
  gl.bindVertexArray(null);
  return gpu;
}

/** Ground heights in mercator units on a lattice, each point read from the terrain once. 0 without terrain. */
function heights(map: MLMap) {
  const points = new Map<number, number>();
  /** The point of a lattice with this step that is nearest to a place, all in mercator units. */
  const at = (level: number, x: number, y: number) => {
    const step = 1 / 2 ** level, col = Math.round(x / step), row = Math.round(y / step), key = (col * 2 ** level + row) * 32 + level;
    let z = points.get(key);
    if (z === undefined) {
      const place = new MercatorCoordinate(col * step, row * step).toLngLat();
      points.set(key, z = MercatorCoordinate.fromLngLat(place, map.queryTerrainElevation(place) ?? 0).z);
    }
    return { x: col * step, y: row * step, z };
  };
  /** Changes slowly along the way of a cloud, unlike the ground itself. */
  const gentle = (level: number, x: number, y: number) => {
    const size = 2 ** level, left = Math.floor(x * size), top = Math.floor(y * size), fx = x * size - left, fy = y * size - top;
    const z = (col: number, row: number) => at(level, (left + col) / size, (top + row) / size).z;
    return (z(0, 0) * (1 - fx) + z(1, 0) * fx) * (1 - fy) + (z(0, 1) * (1 - fx) + z(1, 1) * fx) * fy;
  };
  return { at, gentle, clear: () => points.clear() };
}

/** Clouds in the map's own 3D space, metres above the ground, and their shadows on it. */
export function cloudLayer(windNow: () => GroundWind | undefined): CustomLayerInterface & { update: (scene: CloudScene) => void } {
  let map: MLMap | undefined, gpu: Gpu | undefined, scene: CloudScene | undefined;
  let ground: ReturnType<typeof heights>;
  let sheet: { count: number } | undefined; // unset when the camera or the ground changed
  let drift = { x: 0, y: 0 }, last = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let count = 0, shade: ReturnType<typeof cloudShadow> = null;
  let matrix = new Float32Array(16), view: GroundView, middle = { x: 0, y: 0 }, reach = 1, level = 0, distance = 1;
  let data = new Float32Array(0);

  const onMove = () => { sheet = undefined; };
  const onTerrain = () => { ground.clear(); sheet = undefined; };
  const onSource = (event: MapSourceDataEvent) => { if (event.sourceId === map?.getTerrain()?.source) onTerrain(); };
  const set = (gl: WebGL2RenderingContext, program: WebGLProgram, values: Record<string, number | readonly number[]>) => {
    for (const [name, value] of Object.entries(values)) {
      const at = gl.getUniformLocation(program, "u_" + name);
      if (typeof value === "number") gl.uniform1f(at, value);
      else if (value.length === 2) gl.uniform2fv(at, value);
      else gl.uniform3fv(at, value);
    }
  };

  const drawSheet = (gl: WebGL2RenderingContext, gpu: Gpu, centre: MercatorCoordinate) => {
    gl.bindVertexArray(gpu.ground);
    if (!sheet) {
      const cols = Math.ceil(view.width / SHEET) + 2 * HANG + 1, top = view.top + 12, rows = Math.ceil((view.height - top) / SHEET) + HANG + 1;
      const places = new Float32Array(cols * rows * 3), faces = new Uint16Array((cols - 1) * (rows - 1) * 6);
      const detail = Math.min(23, Math.floor(Math.log2(view.worldSize)) - 3); // points 8 to 16 pixels apart
      for (let i = 0; i < cols * rows; i++) {
        const { lng, lat } = screenToLngLat(view, (i % cols - HANG) * SHEET, top + Math.floor(i / cols) * SHEET);
        const place = MercatorCoordinate.fromLngLat([lng, lat]), { x, y, z } = ground.at(detail, place.x, place.y);
        places.set([x - centre.x, y - centre.y, z], i * 3);
      }
      let at = 0;
      for (let row = 0; row < rows - 1; row++) for (let col = 0; col < cols - 1; col++) {
        const i = row * cols + col;
        faces.set([i, i + 1, i + cols, i + 1, i + cols + 1, i + cols], at);
        at += 6;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.places);
      gl.bufferData(gl.ARRAY_BUFFER, places, gl.DYNAMIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.DYNAMIC_DRAW);
      sheet = { count: faces.length };
    }
    gl.drawElements(gl.TRIANGLES, sheet.count, gl.UNSIGNED_SHORT, 0);
  };

  /** Moves the clouds on and lists their puffs from far to near, relative to the map centre. */
  const step = (map: MLMap, scene: CloudScene, args: CustomRenderMethodInput, opacity: number) => {
    const now = performance.now(), seconds = last && !scene.still ? Math.min(MAX_STEP, (now - last) / 1000) : 0;
    last = now;
    const { lng, lat } = map.getCenter(), centre = MercatorCoordinate.fromLngLat([lng, lat]), metre = centre.meterInMercatorCoordinateUnits();
    const { effect } = scene.field[0], toward = effect.windToward * Math.PI / 180, wind = windNow();
    const pace = cloudDrift((wind && windAt(wind, lng, lat)) ?? { u: effect.windSpeed * Math.sin(toward), v: effect.windSpeed * Math.cos(toward) });
    drift = { x: drift.x + pace.x * seconds / view.worldSize, y: drift.y + pace.y * seconds / view.worldSize };

    // Mercator units need more digits than a float has, so everything is relative to the map centre.
    const exact = Float64Array.from(args.defaultProjectionData.mainMatrix);
    for (let i = 0; i < 4; i++) exact[12 + i] += exact[i] * centre.x + exact[4 + i] * centre.y;
    matrix = Float32Array.from(exact);
    level = ground.gentle(Math.floor(Math.log2(view.worldSize)) - 6, centre.x, centre.y);
    distance = exact[11] * level + exact[15];

    const { clouds: cap, puffs } = CLOUDS[scene.level], balls: number[][] = [];
    const ahead = { x: Math.sin(view.bearing), y: -Math.cos(view.bearing) };
    const sky = (x: number, y: number) => {
      const place = new MercatorCoordinate(x, y).toLngLat();
      return skyAt(scene.field, place.lng, place.lat);
    };
    reach = 0;
    for (const { level: detail, weight } of cloudLevels(map.getZoom())) {
      const far = cloudReach(detail, cap);
      reach = Math.max(reach, far);
      for (const cloud of cloudsAround({ x: centre.x + ahead.x * far * 0.4, y: centre.y + ahead.y * far * 0.4 }, detail, cap, drift, sky)) {
        const base = ground.gentle(detail + 1, cloud.x, cloud.y) + cloud.base * metre;
        cloudPuffs(cloud.seed, puffs).forEach((puff, i) => {
          const x = cloud.x - centre.x + puff.x * cloud.width, y = cloud.y - centre.y + puff.y * cloud.width, z = base + puff.z * cloud.width;
          balls.push([x, y, z, puff.radius * cloud.width, cloud.alpha * weight * opacity * 0.9, Math.min(1, puff.z / 0.36), Math.sqrt(cloud.wet), cloud.seed % 7 + i,
            exact[3] * x + exact[7] * y + exact[11] * z + exact[15]]);
        });
      }
    }
    balls.sort((a, b) => b[FLOATS] - a[FLOATS]);
    count = Math.min(balls.length, maxPuffs(scene.level));
    if (data.length < count * FLOATS) data = new Float32Array(count * FLOATS);
    for (let i = 0; i < count; i++) for (let k = 0; k < FLOATS; k++) data[i * FLOATS + k] = balls[i][k];
    middle = { x: ahead.x * reach * 0.4, y: ahead.y * reach * 0.4 };
    reach *= 1.15;
    shade = count ? cloudShadow(scene.sun.azimuth, scene.sun.elevation, sky(centre.x, centre.y).cover) : null;
  };

  return {
    id: CLOUD_LAYER_ID, type: "custom", renderingMode: "3d",
    update(next) {
      scene = next;
      map?.triggerRepaint();
    },
    onAdd(added) {
      map = added;
      ground = heights(map);
      map.on("move", onMove);
      map.on("resize", onMove);
      map.on("terrain", onTerrain);
      map.on("sourcedata", onSource);
    },
    prerender(gl, args) {
      count = 0;
      if (!map || !scene?.field.length) return;
      const { clientWidth: width, clientHeight: height } = map.getCanvas(), opacity = cloudOpacity(scene.basemap, map.getPitch(), map.getZoom());
      if (!width || !height || !opacity) { last = 0; return; }
      view = groundView(map, width, height);
      step(map, scene, args, opacity);
      if (!count) return;
      // Not in onAdd: MapLibre only expects changes of its GL state from the render methods.
      gpu ??= createGpu(gl);
      gl.bindVertexArray(gpu.ball);
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.instances);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
      if (shade) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.frame);
        gl.viewport(0, 0, SHADOW_MAP, SHADOW_MAP);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.STENCIL_TEST);
        gl.disable(gl.SCISSOR_TEST);
        gl.disable(gl.CULL_FACE);
        gl.colorMask(true, true, true, true);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(gpu.cast);
        set(gl, gpu.cast, { middle: [middle.x, middle.y], offset: [shade.x, shade.y], reach, level });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.bindVertexArray(null);
    },
    render(gl) {
      if (!map || !gpu || !count || !scene) return;
      const { lng, lat } = map.getCenter(), pixel = 1 / view.worldSize;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE0);
      if (shade) {
        gl.useProgram(gpu.sheet);
        gl.uniformMatrix4fv(gl.getUniformLocation(gpu.sheet, "u_matrix"), false, matrix);
        set(gl, gpu.sheet, { middle: [middle.x, middle.y], offset: [shade.x, shade.y], reach, level, pixel, distance, strength: shade.strength });
        gl.bindTexture(gl.TEXTURE_2D, gpu.shade);
        drawSheet(gl, gpu, MercatorCoordinate.fromLngLat([lng, lat]));
      }
      const { azimuth, elevation } = scene.sun, { lit, shade: dark, height } = cloudLight(elevation);
      const turn = azimuth * Math.PI / 180 - view.bearing, up = Math.sin(height * Math.PI / 180), flat = Math.cos(height * Math.PI / 180);
      const sin = Math.sin(view.pitch), cos = Math.cos(view.pitch), ahead = Math.cos(turn) * flat;
      gl.useProgram(gpu.puffs);
      gl.uniformMatrix4fv(gl.getUniformLocation(gpu.puffs, "u_matrix"), false, matrix);
      set(gl, gpu.puffs, { viewport: [view.width, view.height], pixel, distance, lit, shade: dark,
        sun: [Math.sin(turn) * flat, ahead * cos + up * sin, up * cos - ahead * sin] });
      gl.bindTexture(gl.TEXTURE_2D, gpu.noise);
      gl.bindVertexArray(gpu.ball);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      gl.bindVertexArray(null);

      if (scene.still) return;
      // Counted from the start of this frame like the rain, so that both ask for the same next one.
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
      if (gpu) {
        for (const program of [gpu.puffs, gpu.cast, gpu.sheet]) gl.deleteProgram(program);
        for (const texture of [gpu.noise, gpu.shade]) gl.deleteTexture(texture);
        for (const buffer of [gpu.corners, gpu.instances, gpu.places, gpu.faces]) gl.deleteBuffer(buffer);
        for (const vao of [gpu.ball, gpu.ground]) gl.deleteVertexArray(vao);
        gl.deleteFramebuffer(gpu.frame);
      }
      map = gpu = sheet = undefined;
      last = count = 0;
    },
  };
}
