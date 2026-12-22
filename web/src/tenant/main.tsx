import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import { setLocale, translate, useLocale, type Locale } from "../locale";
import { tenantCopy } from "../locales/tenant";
import { EMPTY_FC } from "../map/style";
import { PoweredBy } from "../PoweredBy";
import { REGIONS } from "../regions";
import { fetchSite, showsBadge, type Site } from "./site";
import "maplibre-gl/dist/maplibre-gl.css";
import "../styles.css";
import "../map-design.css";
import "./style.css";

const slug = location.pathname.split("/")[2] ?? "";
const requested = new URLSearchParams(location.search).get("lang");
const lang: Locale = requested === "ko" || requested === "ja" ? requested : "en";
// setLocale rewrites the URL later, so the owner view is decided from the address that was opened.
const owner = showsBadge(location.search, window.self !== window.top);

function Live({ site }: { site: Extract<Site, { at: "live" }> }) {
  const copy = tenantCopy[useLocale()];
  const [map] = useState(() => ({ destination: { region: site.region }, pins: EMPTY_FC }));
  useEffect(() => { document.title = `${site.name} · WineGIS`; }, [site]);
  return <main className="tenant">
    <header>
      <h1>{site.name}</h1>
      <PoweredBy className="powered" />
      <small>{translate(REGIONS[site.region].name)} · {copy.boundaries}</small>
    </header>
    {owner && site.status === "template" && <p className="tenant-badge" role="note">{copy.badge}</p>}
    <App portfolio={map} />
  </main>;
}

function Tenant() {
  const copy = tenantCopy[useLocale()];
  const [site, setSite] = useState<Site>({ at: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetchSite(slug, controller.signal).then(found => { if (!controller.signal.aborted) setSite(found); });
    return () => controller.abort();
  }, [attempt]);
  if (site.at === "live") return <Live site={site} />;
  return <main className="tenant-message">
    {site.at === "loading" ? <p role="status">{copy.loading}</p> : <>
      <h1>{copy[site.at].title}</h1>
      <p>{copy[site.at].body}</p>
      {site.at === "failed" && <button className="btn primary" onClick={() => { setSite({ at: "loading" }); setAttempt(attempt + 1); }}>{copy.retry}</button>}
    </>}
    <PoweredBy className="powered" />
  </main>;
}

void setLocale(lang, false).then(() => createRoot(document.getElementById("root")!).render(<Tenant />));
