import { useCallback, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { cellarURL, estate, overviewURL, regions, type Vineyard } from "./data";
import { VineyardMap, type View } from "./Map";
import "./style.css";

const tabs = ["Cellar Door", "Overview", ...regions] as const;

function Link({url, children}: {url: string; children: string}) {
  return <a href={url} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden>↗</span></a>;
}

function Card({pin, active, focus}: {pin: Vineyard; active: boolean; focus: () => void}) {
  return <article>
    <button aria-pressed={active} onClick={focus}>
      <strong>{pin.name} <span aria-hidden>⌖</span></strong>
      <small>{pin.isApproximate
        ? "Approximate subregion pin — exact vineyard coordinates or block boundaries can be added"
        : "Exact estate location · 90 Walter Road, Denmark"}</small>
    </button>
    {pin.wines.map(([name, url]) => <Link key={url} url={url}>{name}</Link>)}
  </article>;
}

function Demo() {
  const [view, setView] = useState<View>({tab: "Cellar Door"});
  const [collapsed, collapse] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const select = useCallback((next: View) => {
    setView(next);
    collapse(false);
    requestAnimationFrame(() => {
      const selected = panel.current?.querySelector("article button[aria-pressed=true]");
      if (selected) selected.closest("article")?.scrollIntoView({block: "nearest"});
      else panel.current?.scrollTo(0, 0);
      nav.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({inline: "nearest", block: "nearest"});
    });
  }, []);
  const {tab} = view;
  const title = tab === "Cellar Door" ? "Denmark Cellar Door" : tab === "Overview" ? "Great Southern" : tab.name;
  return <>
    <header>
      <div>Singlefile Wines · Great Southern<small>Interactive Vineyard Map · Preview Demo</small></div>
      <nav ref={nav}>{tabs.map(t => {
        const label = typeof t === "string" ? t : t.name;
        return <button key={label} aria-pressed={t === tab} onClick={() => select({tab: t})}>{label}</button>;
      })}</nav>
    </header>
    <VineyardMap view={view} select={select} />
    <aside className={collapsed ? "collapsed" : ""}>
      <button className="handle" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
        {collapsed ? title : "Map details"} <span>{collapsed ? "⌃" : "⌄"}</span>
      </button>
      <div className="content" ref={panel}>
        <div className="eyebrow">{tab === "Cellar Door" ? "Welcome to Singlefile" : tab === "Overview" ? "Western Australia" : "Great Southern · Subregion"}</div>
        <h1>{title}</h1>
        {tab === "Cellar Door" ? <>
          <p>90 Walter Road, Denmark WA 6333<br />Open seven days, 11am to 5pm</p>
          <Link url={cellarURL}>Visit the Cellar Door</Link>
          <Card pin={estate} active={view.pin === estate} focus={() => select({tab, pin: estate})} />
        </> : tab === "Overview" ? <>
          <p>Follow Singlefile’s vineyards from the cool Southern Ocean coast through the granite slopes of Porongurup to the warmer valleys of Frankland River.</p>
          <Link url={overviewURL}>Read Singlefile's Great Southern Story</Link>
          <h2>5 subregions · 7 vineyards</h2>
          <p>Gold marks the estate. The other six pins show approximate locations within each subregion.</p>
        </> : <>
          <p>{tab.summary}</p>
          <Link url={tab.story}>{`Read Singlefile's ${tab.name} Story`}</Link>
          {tab.vineyards.map(pin => <Card key={pin.name} pin={pin} active={pin === view.pin} focus={() => select({tab, pin})} />)}
        </>}
        {typeof tab === "string" && <>
          {tab === "Cellar Door" && <h2>Explore the 5 Great Southern Subregions</h2>}
          <div className="jumps">
            {regions.map(region => <button key={region.name} onClick={() => select({tab: region})}>{region.name} <span>›</span></button>)}
            {tab === "Cellar Door" && <button onClick={() => select({tab: "Overview"})}>Overview <span>›</span></button>}
          </div>
        </>}
      </div>
      <footer>Powered by WineGIS · Demo Preview</footer>
    </aside>
  </>;
}

createRoot(document.getElementById("root")!).render(<Demo />);
