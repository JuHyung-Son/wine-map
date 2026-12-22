import { useCallback, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { cellarURL, estate, overviewURL, regions, type Vineyard, type Wine } from "./data";
import { VineyardMap, type View } from "./Map";
import { PoweredBy } from "../PoweredBy";
import "./style.css";

const embed = new URLSearchParams(location.search).get("embed") === "1";
const tabs = ["Cellar Door", "Overview", ...regions] as const;

const icons = {
  external: "M5 19 19 5M6 5h13v13",
  location: "M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  next: "m9 5 7 7-7 7",
  up: "m5 15 7-7 7 7",
  down: "m5 9 7 7 7-7",
};

function Icon({name}: {name: keyof typeof icons}) {
  return <svg className="icon" aria-hidden width="18" height="18" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}

function Link({url, children, className}: {url: string; children: ReactNode; className?: string}) {
  return <a className={className} href={url} target="_blank" rel="noopener noreferrer">
    {children} <Icon name="external" />
  </a>;
}

function WineLink({wine}: {wine: Wine}) {
  const [failed, setFailed] = useState(false);
  return <Link className="wine" url={wine.productUrl}>
    <span className="bottle">
      {failed ? <svg aria-hidden viewBox="0 0 40 100" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M16 5h8v25c0 9 9 8 9 19v44q0 2-2 2H9q-2 0-2-2V49c0-11 9-10 9-19ZM16 13h8M7 55h26M7 80h26" />
      </svg> : <img src={wine.bottleImage} alt="" onError={() => setFailed(true)} />}
    </span>
    <span className="wine-copy">
      <span className="wine-meta"><span>{wine.vintage}</span><span>{wine.priceLabel}</span></span>
      <strong>{wine.name}</strong>
      <span className="wine-note">{wine.note}</span>
    </span>
  </Link>;
}

function Card({pin, active, focus}: {pin: Vineyard; active: boolean; focus: () => void}) {
  return <article>
    <button aria-pressed={active} onClick={focus}>
      <strong>{pin.name} <Icon name="location" /></strong>
      <small>{pin.isApproximate
        ? "Approximate subregion pin, not the exact vineyard location"
        : "Exact estate location · 90 Walter Road, Denmark"}</small>
    </button>
    {pin.wines.map(wine => <WineLink key={wine.productUrl} wine={wine} />)}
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
      if (selected && embed && panel.current) {
        const offset = selected.getBoundingClientRect().top - panel.current.getBoundingClientRect().top;
        panel.current.scrollBy(0, offset);
      } else if (selected) selected.scrollIntoView({block: "start"});
      else panel.current?.scrollTo(0, 0);
      nav.current?.querySelector("[aria-pressed=true]")?.scrollIntoView({inline: "nearest", block: "nearest"});
    });
  }, []);
  const {tab} = view;
  const title = tab === "Cellar Door" ? "Denmark Cellar Door" : tab === "Overview" ? "Great Southern" : tab.name;
  return <>
    <header>
      <div>Singlefile Wines<small>Great Southern · Preview Demo</small></div>
      <nav ref={nav}>{tabs.map(t => {
        const label = typeof t === "string" ? t : t.name;
        return <button key={label} aria-pressed={t === tab} onClick={() => select({tab: t})}>{label}</button>;
      })}</nav>
    </header>
    <VineyardMap embed={embed} view={view} select={select} />
    <aside className={collapsed ? "collapsed" : ""}>
      <button className="handle" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
        {collapsed ? title : "Map details"} <Icon name={collapsed ? "up" : "down"} />
      </button>
      <div className="content" ref={panel}>
        <div className="eyebrow">{tab === "Cellar Door" ? "Welcome to Singlefile" : tab === "Overview" ? "Western Australia" : "Great Southern · Subregion"}</div>
        <h1>{title}</h1>
        {tab === "Cellar Door" ? <>
          {!embed && <>
            <p>90 Walter Road, Denmark WA 6333<br />Open seven days, 11am to 5pm</p>
            <Link url={cellarURL}>Visit the Cellar Door</Link>
          </>}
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
          {tab === "Cellar Door" && <h2>Explore the subregions</h2>}
          <div className="jumps">
            {regions.map(region => <button key={region.name} onClick={() => select({tab: region})}>{region.name} <Icon name="next" /></button>)}
            {tab === "Cellar Door" && <button onClick={() => select({tab: "Overview"})}>Overview <Icon name="next" /></button>}
          </div>
        </>}
        {!embed && <footer><PoweredBy /></footer>}
      </div>
    </aside>
  </>;
}

const root = document.getElementById("root")!;
if (embed) root.classList.add("embedded");
createRoot(root).render(<Demo />);
