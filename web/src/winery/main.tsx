import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { LngLatBounds, Map, Marker, NavigationControl, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { wineryCopy } from "../locales/winery";
import type { Locale } from "../locale";
import { collapseAttribution } from "../map/attribution";
import { idsFilter } from "../map/style";
import { solarPosition } from "../map/sunlight";
import { estateStyle, loadSites, terrain, type Site } from "./estate";
import { PoweredBy } from "../PoweredBy";
import "./style.css";

setWorkerUrl(workerUrl);
const query = new URLSearchParams(location.search);
const requested = query.get("lang");
const lang = requested && Object.hasOwn(wineryCopy, requested) ? requested as Locale : "en";
document.documentElement.lang = lang;
const copy = wineryCopy[lang];

function Terroir({site}: {site: Site}) {
  const rock = site.geology?.[0];
  return <>
    <h2>{site.name}</h2>
    <dl>
      <dt>{copy.elevation}</dt><dd>{Math.round(site.elev_min)}–{Math.round(site.elev_max)} m</dd>
      <dt>{copy.aspect}</dt><dd>{["N","NE","E","SE","S","SW","W","NW"][Math.round(site.aspect / 45) % 8]} · {Math.round(site.aspect)}°</dd>
      {rock && <><dt>{copy.soil}</dt><dd title={rock.descr}>
        {rock.lith === "limestone" || rock.lith === "scree" ? copy[rock.lith] : rock.descr}
      </dd></>}
    </dl>
    <small>IGN RGE ALTI · BRGM BD Charm-50 · 1:50 000</small>
  </>;
}

function Winery({sites}: {sites: Site[]}) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [selected, select] = useState<Site>();
  const [collapsed, collapse] = useState(false);
  const [three, setThree] = useState(true);
  const [hour, setHour] = useState(15);

  function visit(site?: Site) {
    select(site);
    collapse(false);
  }

  useEffect(() => {
    const element = container.current!;
    const m = new Map({
      container: element, style: estateStyle(location.origin), center: sites[1].center,
      zoom: 12, minZoom: 10, maxZoom: 17, pitch: 38, attributionControl: {compact: true},
    });
    collapseAttribution(m);
    m.addControl(new NavigationControl({visualizePitch: true}));
    for (const site of sites) {
      const button = document.createElement("button");
      button.className = "pin";
      button.textContent = String(site.index + 1);
      button.title = site.village;
      button.setAttribute("aria-label", site.village);
      button.onclick = () => visit(site);
      new Marker({element: button}).setLngLat(site.center).addTo(m);
    }
    if (query.has("debug")) Object.assign(window, {__map: m});
    m.once("style.load", () => setMap(m));
    const observer = new ResizeObserver(() => m.resize());
    observer.observe(element);
    return () => { observer.disconnect(); m.remove(); };
  }, [sites]);

  useEffect(() => {
    if (!map) return;
    const visible = selected ? [selected] : sites;
    map.setFilter("selected", idsFilter(visible.map(site => site.id)));
    map.getContainer().querySelectorAll(".pin").forEach((button, i) =>
      button.setAttribute("aria-pressed", String(selected?.index === i)));
    const bounds = new LngLatBounds();
    sites.forEach(site => bounds.extend(site.center));
    const frame = () => {
      const camera = selected ? {center: selected.center, zoom: 15}
        : map.cameraForBounds(bounds, {padding: Math.min(66, map.getContainer().clientHeight * 0.18)});
      map.easeTo({...camera, bearing: 0, pitch: three ? (selected ? 54 : 34) : 0, duration: 650, freezeElevation: true});
    };
    frame();
    map.on("resize", frame);
    return () => { map.off("resize", frame); };
  }, [map, selected, sites, three]);

  useEffect(() => {
    if (!map) return;
    const [lon, lat] = (selected ?? sites[1]).center;
    map.setPaintProperty("sun", "hillshade-illumination-direction", solarPosition(lat, lon, "0621", hour * 60).azimuth);
  }, [map, selected, sites, hour]);

  function toggle() {
    if (!map) return;
    map.setMaxPitch(three ? 0 : 75);
    map.setTerrain(three ? null : terrain);
    setThree(!three);
  }

  return <main className={query.get("embed") === "1" ? "embedded" : ""}>
    <header><h1>Domaine Valclair</h1><small>Côte de Nuits · {copy.sample}</small><PoweredBy className="powered" /></header>
    <nav aria-label={copy.sites}>
      <button aria-pressed={!selected} onClick={() => visit()}>{copy.overview}</button>
      {sites.map(site => <button key={site.id} aria-pressed={selected === site} onClick={() => visit(site)}>
        <b>0{site.index + 1}</b> {site.village}
      </button>)}
    </nav>
    <section>
      <div className="map" ref={container} />
      <button className="mode" disabled={!map} onClick={toggle}>{three ? "2D" : "3D"}</button>
      <label>{copy.sun}
        <input type="range" min="6" max="19" value={hour} onChange={e => setHour(e.target.valueAsNumber)} />
        <output>{String(hour).padStart(2, "0")}:00</output>
      </label>
    </section>
    <aside>
      <button className="handle" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
        {selected?.village ?? copy.overview}<span>{collapsed ? "+" : "−"}</span>
      </button>
      {!collapsed && <article key={selected?.id}>
        <p>{copy.disclaimer}</p>
        {selected && <Terroir site={selected} />}
        <h3>{copy.wines} · Pinot Noir</h3>
        {(selected ? [selected] : sites).map(site =>
          <button className="wine" key={site.id} onClick={() => visit(site)}>
            <small>0{site.index + 1} · {site.village}</small>
            <strong>{site.vintage} &nbsp; {site.cuvee}</strong>
            {copy.notes[site.index]}
          </button>)}
      </article>}
    </aside>
  </main>;
}

const root = createRoot(document.getElementById("root")!);
loadSites().then(sites => root.render(<Winery sites={sites} />))
  .catch(() => root.render(<p role="alert">{copy.error}</p>));
