import { useEffect, useRef, useState } from "react";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { Map, setWorkerUrl, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Point, Polygon } from "geojson";
import { REGIONS } from "../regions";
import { estate, regions, type Subregion, type Vineyard } from "./data";

setWorkerUrl(workerUrl);
const area = REGIONS["great-southern"];
const imagery = area.satelliteBackground!;
const dem = area.elevation!;
const gi = area.geographicalBoundaries!;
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
      { id: "imagery", type: "raster", source: "satellite", paint: { "raster-saturation": -0.16 } },
      { id: "outline", type: "line", source: "outer", paint: { "line-color": "#f6db97", "line-width": 2 } },
      { id: "areas", type: "fill", source: "regions", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.12 } },
      { id: "edges", type: "line", source: "regions", paint: { "line-color": ["get", "color"], "line-width": 2 } },
      { id: "selected", type: "line", source: "regions", filter: ["==", "name", ""],
        paint: { "line-color": "#fff4c6", "line-width": 4 } },
    ],
  };
}

const pins = regions.flatMap(region => region.vineyards.map(pin => ({ pin, region })));

// Position labels in screen space so terrain, pitch and camera movement cannot
// push text over a neighbouring pin. At overview scale label each GI just once.
function positionPins(map: Map, layer: HTMLElement) {
  const wide = map.getZoom() < labelZoom;
  const labelled = new Set<Subregion>();
  const points = pins.map(({pin}) => map.project(pin.coordinates));
  const occupied = points.map(({x,y}) => ({ left: x-12, right: x+12, top: y-12, bottom: y+12 }));
  const width = layer.clientWidth, height = layer.clientHeight;
  pins.forEach(({region}, i) => {
    const {x, y} = points[i];
    const button = layer.children[i] as HTMLElement;
    button.style.transform = `translate(${x - 22}px,${y - 22}px)`;
    const label = button.firstElementChild as HTMLElement;
    const text = wide ? region.name : button.getAttribute("aria-label")!;
    if (label.textContent !== text) label.textContent = text;
    label.style.visibility = "hidden";
    button.hidden = x < 0 || x > width || y < 0 || y > height;
    if (button.hidden || (wide && labelled.has(region))) return;
    const w = label.offsetWidth, h = label.offsetHeight;
    const centered = Math.max(6, Math.min(width - w - 6, x - w / 2));
    for (const [left, top] of [
      [centered, y - 17 - h], [centered, y + 17],
      [x - 12, y - 17 - h], [x + 12 - w, y - 17 - h],
    ]) {
      const right = left + w, bottom = top + h;
      if (left < 5 || right > width - 5) continue;
      if (top < 5 || bottom > height - 5 || (right > width - 72 && top < 72)) continue;
      if (occupied.some(b => left < b.right + 4 && right > b.left - 4 && top < b.bottom + 4 && bottom > b.top - 4)) continue;
      occupied.push({ left, right, top, bottom });
      labelled.add(region);
      label.style.transform = `translate(${left - x + 22}px,${top - y + 22}px)`;
      label.style.visibility = "visible";
      break;
    }
  });
}

export function VineyardMap({ view, select }: {view: View; select: (v: View) => void}) {
  const container = useRef<HTMLDivElement>(null);
  const markers = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{map: Map; data: Boundaries}>();
  const [three, setThree] = useState(true);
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
        minZoom: 5, maxZoom: 18, dragRotate: false, pitchWithRotate: false, touchPitch: false,
        attributionControl: { compact: true },
      });
      m.touchZoomRotate.disableRotation();
      if (new URLSearchParams(location.search).has("debug")) Object.assign(window, {__map: m});
      m.on("render", () => positionPins(m, markers.current!));
      m.on("click", "areas", event => {
        const region = regions.find(r => r.name === event.features?.[0].properties.name);
        if (region) select({tab: region});
      });
      m.once("load", () => {
        // Keep the coastline visible on phones; sources remain one tap away.
        if (m.getCanvas().clientWidth < 600) {
          m.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show summary")?.click();
        }
      });
      m.on("style.load", () => setReady({map: m, data}));
    }
    start().catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => { abort.abort(); map?.remove(); };
  }, [select]);

  useEffect(() => {
    if (!ready) return;
    const {map, data} = ready;
    const name = typeof view.tab === "string" ? "" : view.tab.name;
    map.setFilter("selected", ["==", "name", name]);
    const box = data.features.find(f => f.properties.name === name)?.properties.bbox ?? area.box;
    const pin = view.pin ?? (view.tab === "Cellar Door" ? estate : null);
    const camera = pin ? {center: pin.coordinates, zoom: view.pin ? 12 : 10.6}
      : map.cameraForBounds(box, {padding: Math.min(78, map.getCanvas().clientWidth * 0.13)});
    map.stop();
    map.easeTo({...camera, pitch: map.getTerrain() ? (pin ? 50 : 32) : 0, bearing: 0, freezeElevation: true, duration: 950});
  }, [ready, view]);

  function toggle() {
    if (!ready) return;
    const {map} = ready;
    map.stop();
    map.setTerrain(three ? null : terrain);
    map.easeTo({pitch: three ? 0 : map.getZoom() > 10 ? 50 : 32, freezeElevation: true, duration: 600});
    setThree(!three);
  }

  return <main>
    <div ref={container} className="map" />
    <div ref={markers} className="markers">
      {pins.map(({pin, region}) => <button key={pin.name}
        className={pin === estate ? "pin estate" : "pin"}
        aria-label={pin === estate ? "Cellar Door & Singlefile Vineyard" : pin.name}
        aria-pressed={view.pin === pin || (view.tab === "Cellar Door" && pin === estate)}
        onClick={event => {
          const areaLabel = event.target !== event.currentTarget && ready && ready.map.getZoom() < labelZoom;
          select(areaLabel ? {tab: region} : {tab: region, pin});
        }}><span /></button>)}
    </div>
    <button className="dimension" disabled={!ready} onClick={toggle}>{three ? "2D" : "3D"}</button>
    {failed && <p role="alert">Map unavailable. Please reload the page.</p>}
  </main>;
}
