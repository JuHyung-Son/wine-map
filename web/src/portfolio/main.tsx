import { useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "../App";
import { setLocale } from "../locale";
import { REGION_GUIDES, guidePath } from "../pages/regionGuides";
import { book, filters, matches, type Filters, type Listing } from "./book";
import "maplibre-gl/dist/maplibre-gl.css";
import "../styles.css";
import "../map-design.css";
import "./style.css";

const options = {
  Country: book.map(item => item.country),
  Region: book.map(item => item.area),
  Grape: book.flatMap(item => item.grapes),
  Style: book.map(item => item.style),
};

function Producer({item, back}: {item: Listing; back: () => void}) {
  const guide = REGION_GUIDES.find(g => g.region === item.region);
  return <article>
    <button className="book-back" autoFocus onClick={back}>Back to producers</button>
    <small>{item.area} · {item.country}</small>
    <h2>{item.name}</h2>
    <a href={item.source} target="_blank" rel="noopener">{item.wine}</a>
    <p>{item.grapes.join(", ")} · {item.style}</p>
    <p>{item.note}</p>
    {guide && <a href={guidePath("en", guide.slug)} target="_blank" rel="noopener">Regional guide &amp; sources</a>}
    <small>Map centred on the producer, not a vineyard boundary.</small>
    <button disabled>Private trade link · Sample only</button>
  </article>;
}

function Portfolio() {
  const [filter, setFilter] = useState<Filters>({});
  const [destination, setDestination] = useState(book[0]);
  const [details, setDetails] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const results = book.filter(item => matches(item, filter));

  return <main className="portfolio">
    <header><h1>Meridian Wine Imports</h1><span>Sample Portfolio</span></header>
    <App destination={destination} />
    <aside>
      <button className="book-handle" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
        {collapsed ? "Show" : "Hide"} {details ? "producer details" : "producers"}
      </button>
      <div className="book-body">
        {details ? <Producer item={destination} back={() => setDetails(false)} /> : <>
          <div className="book-filters">
            {filters.map(key => <select key={key} aria-label={key} value={filter[key] ?? ""}
              onChange={e => setFilter({...filter, [key]: e.target.value})}>
              <option value="">{key}</option>
              {[...new Set(options[key])].sort().map(value => <option key={value}>{value}</option>)}
            </select>)}
          </div>
          <div className="book-count">
            <span aria-live="polite">{results.length} of {book.length} producers</span>
            <button onClick={() => setFilter({})}>Clear filters</button>
          </div>
          {!results.length && <p>No matches. Try a different grape or region.</p>}
          {results.map(item => <button className="book-entry" key={item.name} onClick={() => {
            setDestination({...item});
            setDetails(true);
          }}>
            <small>{item.area} · {item.country}</small>
            <strong>{item.name}</strong>
            {item.wine}
          </button>)}
        </>}
      </div>
    </aside>
  </main>;
}

void setLocale("en", false).then(() => createRoot(document.getElementById("root")!).render(<Portfolio />));
