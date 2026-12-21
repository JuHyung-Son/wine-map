import { useEffect, useRef, useState } from "react";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Map, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Point, Polygon } from "geojson";
import { solarPosition } from "../map/sunlight";
import { REGIONS } from "../regions";
import { estate, regions, type Subregion, type Vineyard } from "./data";

setWorkerUrl(workerUrl);
const area = REGIONS["great-southern"];
const imagery = area.satelliteBackground!;
const dem = area.elevation!;
const gi = area.geographicalBoundaries!;
const maxPitch = 75;
const labelZoom = 8.6;
const terrain = { source: "terrain", exaggeration: 1.5 };
type Boundaries = FeatureCollection<Point | Polygon, {name: string; bbox: [number, number, number, number]}>;
export type View = { tab: "Cellar Door" | "Overview" | Subregion; pin?: Vineyard };

function style(data: Boundaries): StyleSpecification {
  return {
    version: 8,
    terrain,
    sources: {
      satellite: {
        type: "raster", tiles: [location.origin + imagery.tiles], tileSize: 256,
        bounds: imagery.bounds, maxzoom: imagery.maxzoom, attribution: imagery.attribution,
      },
      terrain: {
        type: "raster-dem", tiles: [location.origin + dem.tiles], tileSize: dem.tileSize,
        bounds: dem.bounds, minzoom: 5, maxzoom: dem.maxzoom, encoding: dem.encoding, attribution: dem.attribution,
      },
      outer: { type: "geojson", data: area.boundary!.url, attribution: gi.attribution },
      regions: { type: "geojson", data },
    },
    layers: [
      { id: "imagery", type: "raster", source: "satellite", paint: { "raster-saturation": 0.12, "raster-contrast": 0.06 } },
      { id: "outline", type: "line", source: "outer", paint: { "line-color": "#e1c481", "line-width": 1.25, "line-opacity": 0.8 } },
      { id: "areas", type: "fill", source: "regions", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.08, "fill-antialias": false } },
      { id: "edges", type: "line", source: "regions", paint: { "line-color": "#f9f5f3", "line-width": 1, "line-opacity": 0.62 } },
      { id: "wash", type: "fill", source: "regions", filter: ["==", "name", ""],
        paint: { "fill-color": "#e2bc72", "fill-opacity": 0.14 } },
      { id: "selected", type: "line", source: "regions", filter: ["==", "name", ""],
        paint: { "line-color": "#ffe1a0", "line-width": 2 } },
    ],
  };
}

const pins = regions.flatMap(region => region.vineyards.map(pin => ({ pin, region })));

// Position labels in screen space so terrain, pitch and camera movement cannot
// push text over a neighbouring pin. At overview scale label each GI just once.
function positionPins(map: Map, layer: HTMLElement, controls: HTMLElement) {
  const wide = map.getZoom() < labelZoom && !layer.dataset.region;
  const labelled = new Set<Subregion>();
  const points = pins.map(({pin}) => map.project(pin.coordinates));
  const width = layer.clientWidth, height = layer.clientHeight;
  const leftEdge = controls.offsetLeft - 6;
  const bottomEdge = controls.offsetTop + controls.offsetHeight + 6;
  const visible = points.map(({x,y}) => x >= 0 && x <= width && y >= 0 && y <= height &&
    (x + 22 <= leftEdge || y - 22 >= bottomEdge));
  // Keep a single marker where two touch targets in the same GI would collide.
  const hidden = points.map(({x,y}, i) => !visible[i] ||
    (wide && points.some((p, j) => j < i && pins[j].region === pins[i].region &&
      visible[j] && Math.abs(p.x-x) < 44 && Math.abs(p.y-y) < 44)));
  const occupied = points.map(({x,y}, i) => {
    const r = pins[i].pin === estate ? 20 : 13;
    return { left: x-r, right: x+r, top: y-r, bottom: y+r };
  }).filter((_, i) => !hidden[i]);
  pins.forEach(({region}, i) => {
    const {x, y} = points[i];
    const button = layer.children[i] as HTMLElement;
    button.style.transform = `translate(${x - 22}px,${y - 22}px)`;
    const label = button.firstElementChild as HTMLElement;
    const text = wide ? region.name : button.getAttribute("aria-label")!;
    if (label.textContent !== text) label.textContent = text;
    label.style.visibility = "hidden";
    button.hidden = hidden[i];
    if (button.hidden || (wide && labelled.has(region))) return;
    const w = label.offsetWidth, h = label.offsetHeight;
    const centered = Math.max(6, Math.min(width - w - 6, x - w / 2));
    const gap = pins[i].pin === estate ? 25 : 18;
    for (const [left, top] of [
      [centered, y - gap - h], [centered, y + gap],
      [x - 12, y - gap - h], [x + 12 - w, y - gap - h],
      [x - 12, y + gap], [x + 12 - w, y + gap],
      [x + gap, y - h/2], [x - gap - w, y - h/2],
    ]) {
      const right = left + w, bottom = top + h;
      if (left < 5 || right > width - 5) continue;
      if (top < 5 || bottom > height - 5 || (right > leftEdge && top < bottomEdge)) continue;
      if (occupied.some(b => left < b.right + 4 && right > b.left - 4 && top < b.bottom + 4 && bottom > b.top - 4)) continue;
      occupied.push({ left, right, top, bottom });
      labelled.add(region);
      label.style.transform = `translate(${left - x + 22}px,${top - y + 22}px)`;
      label.style.visibility = "visible";
      break;
    }
  });
}

export function VineyardMap({ view, select, embed }: {embed: boolean; view: View; select: (v: View) => void}) {
  const container = useRef<HTMLDivElement>(null);
  const markers = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const needle = useRef<SVGSVGElement>(null);
  const [ready, setReady] = useState<{map: Map; data: Boundaries}>();
  const [three, setThree] = useState(true);
  const [hour, setHour] = useState(15);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    let map: Map | undefined;
    async function start() {
      const response = await fetch(gi.url, {signal: abort.signal});
      if (!response.ok) throw Error("Missing subregions");
      const data: Boundaries = await response.json();
      if (abort.signal.aborted) return;
      const m = map = new Map({
        container: container.current!, style: style(data), center: estate.coordinates, zoom: 10.6, pitch: 50,
        minZoom: 5, maxZoom: 18, maxPitch,
        attributionControl: { compact: true },
      });
      m.on("rotate", () => {
        needle.current!.style.transform = `rotate(${-m.getBearing()}deg)`;
      });
      if (new URLSearchParams(location.search).has("debug")) Object.assign(window, {__map: m});
      m.on("render", () => positionPins(m, markers.current!, controls.current!));
      document.fonts.ready.then(() => { if (!abort.signal.aborted) m.triggerRepaint(); });
      m.on("click", "areas", event => {
        const region = regions.find(r => r.name === event.features?.[0].properties.name);
        if (region) select({tab: region});
      });
      // Keep the coastline visible on phones, including after a change of orientation.
      function compactAttribution() {
        if (m.getCanvas().clientWidth < 600) {
          m.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show summary")?.click();
        }
      }
      m.once("load", compactAttribution);
      m.on("resize", compactAttribution);
      m.on("style.load", () => setReady({map: m, data}));
    }
    start().catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => { abort.abort(); map?.remove(); };
  }, [select]);

  useEffect(() => {
    if (!ready) return;
    const {map, data} = ready;
    const name = typeof view.tab === "string" ? "" : view.tab.name;
    for (const id of ["wash", "selected"]) map.setFilter(id, ["==", "name", name]);
    const box = data.features.find(f => f.properties.name === name)?.properties.bbox ?? area.box;
    const pin = view.pin ?? (view.tab === "Cellar Door" ? estate : null);
    map.stop();
    const camera = pin ? {center: pin.coordinates, zoom: view.pin ? 12 : 10.6}
      : map.cameraForBounds(box, {padding: Math.min(78, map.getCanvas().clientWidth * 0.13)});
    // Hold the centre elevation across DEM tile updates and keep the atlas north-up.
    map.easeTo({...camera, pitch: map.getTerrain() ? (pin ? 50 : 32) : 0, bearing: 0, freezeElevation: true, duration: 950});
  }, [ready, view]);

  useEffect(() => {
    if (!embed || !ready) return;
    const {map} = ready;
    if (!three) {
      if (map.getLayer("sun")) map.removeLayer("sun");
      return;
    }
    if (!map.getSource("shade")) {
      map.addSource("shade", {
        type: "raster-dem", tiles: [location.origin + dem.tiles], tileSize: dem.tileSize,
        bounds: dem.bounds, minzoom: 5, maxzoom: dem.maxzoom, encoding: dem.encoding,
      });
    }
    const {azimuth} = solarPosition(estate.coordinates[1], estate.coordinates[0], "1221", hour * 60);
    if (!map.getLayer("sun")) {
      map.addLayer({id: "sun", type: "hillshade", source: "shade", paint: {
        "hillshade-illumination-anchor": "map", "hillshade-exaggeration": 0.55,
      }}, "outline");
    }
    map.setPaintProperty("sun", "hillshade-illumination-direction", azimuth);
  }, [ready, three, embed, hour]);

  function defaultPitch(map: Map) {
    return view.pin || map.getZoom() > 10 ? 50 : 32;
  }

  function resetNorth() {
    if (!ready) return;
    const {map} = ready;
    map.easeTo({bearing: 0, pitch: three ? defaultPitch(map) : 0, freezeElevation: true, duration: 600});
  }

  function toggle() {
    if (!ready) return;
    const {map} = ready;
    map.stop();
    // Constrain every pitch input in 2D, including keyboard and touch.
    map.setMaxPitch(three ? 0 : maxPitch);
    map.setTerrain(three ? null : terrain);
    if (!three) map.easeTo({pitch: defaultPitch(map), freezeElevation: true, duration: 600});
    setThree(!three);
  }

  return <main>
    <div ref={container} className="map" />
    <div ref={markers} className="markers" data-region={typeof view.tab === "string" ? undefined : view.tab.name}>
      {pins.map(({pin, region}) => <button key={pin.name}
        className={pin === estate ? "pin estate" : "pin"}
        aria-label={pin === estate ? "Cellar Door & Singlefile Vineyard" : pin.name}
        aria-pressed={view.pin === pin || (view.tab === "Cellar Door" && pin === estate)}
        onClick={event => {
          const areaLabel = event.target === event.currentTarget.firstElementChild && event.currentTarget.textContent === region.name;
          select(areaLabel ? {tab: region} : {tab: region, pin});
        }}>
        <span />
        {pin === estate ? <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="17" fill="currentColor" stroke="#e6ca8b" strokeWidth="2" />
          <circle cx="18" cy="18" r="14" stroke="#b19458" fill="none" />
          <path d="M8 17 18 10 28 17M11 16v9h14v-9M15 25v-6a3 3 0 0 1 6 0v6" stroke="#f9f5f3" strokeWidth="1.5" fill="none" />
        </svg> : <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 1 23 12 12 23 1 12Z" fill="currentColor" stroke="#f9f5f3" strokeWidth="1.5" />
          <path d="M12 7 17 12 12 17 7 12Z" fill="#e6ca8b" />
        </svg>}
      </button>)}
    </div>
    {embed && three && <label className="estate-sun">
      Summer sun · {hour}:00
      <input type="range" min="6" max="18" value={hour} onChange={event => setHour(event.target.valueAsNumber)} />
    </label>}
    <div className="map-controls" ref={controls}>
      <button className="dimension" disabled={!ready} onClick={toggle}
        aria-label={three ? "2D" : "3D"} aria-pressed={three}>{three ? "2D" : "3D"}</button>
      <button disabled={!ready} aria-label="Zoom in" onClick={() => ready?.map.zoomIn()}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M2 10h16M10 2v16" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      <button disabled={!ready} aria-label="Zoom out" onClick={() => ready?.map.zoomOut()}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M2 10h16" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      <button disabled={!ready} aria-label="Reset north and tilt" onClick={resetNorth}>
        <svg ref={needle} width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="11" fill="none" stroke="var(--gold)" />
          <path d="M14 1 19 14H9Z" fill="currentColor" />
          <path d="M14 27 19 14H9Z" fill="var(--gold)" />
        </svg>
      </button>
    </div>
    {failed && <p role="alert">Map unavailable. Please reload the page.</p>}
  </main>;
}
