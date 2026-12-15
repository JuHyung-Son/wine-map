import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { sceneQuery } from "./contract.mjs";
import { launch } from "../browser.mjs";
import { cameraAt, smoothElevation } from "./camera.mjs";

const timeout = 60_000;
const selectionLayer = {
  climat: "aoc-selected", bx: "bx-pick", ava: "ava-pick",
  priorat: "priorat-pick", fr: "france-pick-fill",
};

function failure(publicMessage) {
  return Object.assign(new Error(publicMessage), { publicMessage });
}

async function openScene(context, mapUrl, scene, camera) {
  const page = await context.newPage();
  await page.addInitScript(({ origin, query }) => {
    if (window === top && location.origin === origin) history.replaceState(null, "", query);
  }, { origin: new URL(mapUrl).origin, query: sceneQuery(scene, camera) });
  await page.goto(mapUrl, { waitUntil: "domcontentloaded" });
  if (new URL(page.url()).origin !== new URL(mapUrl).origin) throw failure("Unexpected map redirect");
  if (!scene.showUI) await page.addStyleTag({ content: `
    .app > :not(.map), .maplibregl-control-container, .maplibregl-popup {visibility:hidden!important}
    .app > .map {inset:0!important}
  ` });
  await page.waitForFunction(() => window.__map || document.querySelector(".map-webgl-fallback"), null, { timeout });
  await page.evaluate(() => {
    window.__map?.on("error", () => { window.mapFailed = true; });
  });
  const { lang, terrain, terrainExaggeration, selectAppellation: id, selectionKind, annotations } = scene;
  await page.waitForFunction(({ lang, terrain, id, layer, pins }) => {
    const map = window.__map;
    if (!map || window.mapFailed || document.querySelector(".library-error")) return true;
    return document.documentElement.lang === lang && map.loaded() && !!map.getTerrain() === terrain &&
      document.querySelectorAll(".annotation-marker").length === pins &&
      (!id || (map.getLayer(layer) && JSON.stringify(map.getFilter(layer)).includes(JSON.stringify(id))));
  }, { lang, terrain, id, layer: selectionLayer[selectionKind], pins: annotations.length }, { timeout });
  if (await page.evaluate(() => !window.__map || !!document.querySelector(".library-error"))) {
    throw failure("Check WebGL, scene URL and appellation ID");
  }
  if (terrainExaggeration) await page.evaluate(exaggeration => {
    window.__map.setTerrain({ source: "terrain", exaggeration });
  }, terrainExaggeration);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  return page;
}

async function position(page, camera) {
  await page.evaluate(camera => {
    const map = window.__map;
    window.frameIdle = false;
    map.once("idle", () => { window.frameIdle = true; });
    map.jumpTo(camera);
    map.triggerRepaint();
  }, camera);
  const ready = await page.waitForFunction(() => {
    const map = window.__map;
    if (window.mapFailed || map.getCanvas().getContext("webgl2")?.isContextLost()) return "error";
    return window.frameIdle && map.loaded() && map.areTilesLoaded() && !map.isMoving() && "ready";
  }, null, { timeout });
  if (await ready.jsonValue() !== "ready") throw failure("Map tile or WebGL error");
  await ready.dispose();
}

async function warmFlight(page, scene) {
  const last = scene.path.at(-1);
  const smooth = scene.terrain && scene.cameraElevation === "smooth";
  const stops = scene.path.slice(1, 5);
  if (smooth && stops.at(-1) !== last) stops.push(last);
  let end;
  for (const stop of stops.reverse()) {
    await position(page, cameraAt(scene, stop.t));
    if (smooth && stop === last) end = await page.evaluate(() => window.__map.getCenterElevation());
  }
  if (!smooth) return;
  await position(page, cameraAt(scene, 0));
  const start = await page.evaluate(() => window.__map.getCenterElevation());
  return t => smoothElevation(start, end, last.t, t);
}

async function* frames(context, mapUrl, request, onFrame) {
  const { scene, duration } = request;
  const state = { ...scene };
  let event = 0, page, elevationAt;
  const count = duration ? Math.round(duration * 30) : 1;
  for (let i = 0; i < count; i++) {
    const t = i / 30;
    const camera = cameraAt(scene, t);
    const previous = event;
    while (scene.events[event]?.t <= t) {
      const change = scene.events[event++];
      if (change.setLayers) state.layers = { ...state.layers, ...change.setLayers };
      else if (change.clearSelection) delete state.selectAppellation;
      else state.selectAppellation = change.selectAppellation;
    }
    try {
      if (!page || previous !== event) {
        await page?.close();
        page = await openScene(context, mapUrl, state, camera);
        if (!i && scene.path.length > 1) elevationAt = await warmFlight(page, scene);
        // MapLibre re-clamps during render, even after an explicit jumpTo elevation.
        // Each event opens a fresh map, but the reference curve spans the whole flight.
        if (elevationAt) await page.evaluate(() => window.__map.setCenterClampedToGround(false));
      }
      if (elevationAt) camera.elevation = elevationAt(t);
      await position(page, camera);
      if (process.env.MEDIA_CAMERA_DEBUG === "1") {
        const sample = await page.evaluate(() => {
          const map = window.__map;
          return {
            altitude: map._camera.transform.getCameraAltitude(),
            elevation: map.getCenterElevation(), ground: map.queryTerrainElevation(map.getCenter()),
            center: map.getCenter().toArray(), zoom: map.getZoom(),
            pitch: map.getPitch(), bearing: map.getBearing(),
          };
        });
        console.log(JSON.stringify({ frame: i, t, ...sample }));
      }
      yield await page.screenshot({ type: "png", timeout });
      onFrame(i + 1);
    } catch (error) {
      throw error.publicMessage ? error : failure("Frame " + (i + 1) +
        (error.name === "TimeoutError" ? ": map, selection or tiles timed out (60s)" : ": check local WineGIS server and WebGL"));
    }
  }
}

export async function render(request, file, onFrame, mapUrl) {
  if (!process.env.CHROME) throw failure("Set CHROME to a Chromium executable");
  const browser = await launch().catch(() => { throw failure("Cannot launch Chromium. Check CHROME"); });
  try {
    const context = await browser.newContext({
      viewport: { width: request.width / 2, height: request.height / 2 },
      deviceScaleFactor: 2, locale: request.scene.lang,
    });
    const images = frames(context, mapUrl, request, onFrame);
    if (request.format === "png") {
      for await (const image of images) await writeFile(file, image);
      return;
    }
    const encoder = spawn("ffmpeg", [
      "-nostdin", "-f", "image2pipe", "-framerate", "30", "-i", "pipe:0",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-movflags", "+faststart", file,
    ], { stdio: ["pipe", "ignore", "ignore"] });
    try {
      const [[code]] = await Promise.all([once(encoder, "close"), pipeline(images, encoder.stdin)]);
      if (code !== 0) throw failure("ffmpeg encoding failed");
    } catch (error) {
      encoder.kill();
      throw error.publicMessage ? error : failure("Check ffmpeg and libx264");
    }
  } finally {
    await browser.close();
  }
}
