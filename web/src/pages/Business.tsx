import { useRef, useState, type FormEvent } from "react";
import copy from "./businessCopy.json";
import { businessInquiry, fields, support } from "./businessInquiry";

export const previews = [
  {
    name: "Winery Plan", path: "/w/demo", title: "Domaine Valclair · Sample Winery",
    caption: "Select a parcel to explore its wines.",
    note: "Domaine Valclair · Sample Winery · Côte de Nuits, Burgundy. The estate and wines are fictional.",
  },
  {
    name: "Importer Portfolio", path: "/p/demo", title: "Meridian Wine Imports · Sample Portfolio",
    caption: "Filter the portfolio by region, grape or style.",
    note: "Importer Portfolio · $99 / month. This public sample uses real producers and wines, not actual distribution agreements.",
  },
];

function LivePreview() {
  const [active, setActive] = useState(0);
  const preview = previews[active];
  return <section id="live-map">
    <figure>
      <div className="business-frame">
        <h2>{copy.mapLabel}</h2>
        <div role="tablist" aria-label="Service preview">
          {previews.map(({name}, index) => <button key={name} role="tab" id={`service-${index}`}
            aria-selected={index === active} aria-controls="service-preview" tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
              document.getElementById(`service-${next}`)?.focus();
              setActive(next);
            }}>{name}</button>)}
        </div>
        <a href={preview.path} target="_blank" rel="noopener">Open full preview</a>
      </div>
      <div role="tabpanel" id="service-preview" aria-labelledby={`service-${active}`}>
        <iframe key={preview.path} src={preview.path + "?embed=1"} loading="lazy" title={preview.title} allowFullScreen />
      </div>
      <figcaption><span>{preview.caption}</span><span>{preview.note}</span></figcaption>
    </figure>
  </section>;
}

function PreviewForm() {
  const [draft, setDraft] = useState<ReturnType<typeof businessInquiry>>();
  const details = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = businessInquiry(new FormData(event.currentTarget));
    setDraft(message);
    setStatus("");
    window.location.href = message.href;
  }

  async function copyDetails(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const selection = window.getSelection();
      if (!details.current) return;
      details.current.hidden = false;
      selection?.selectAllChildren(details.current);
      try {
        if (!selection || !document.execCommand("copy")) throw new Error();
      } catch {
        setStatus("Select and copy the inquiry details below.");
        return;
      }
      selection?.removeAllRanges();
      details.current.hidden = true;
    }
    setStatus("Copied.");
  }

  return <>
    <form onSubmit={submit} action={`mailto:${support}`} method="post">
      {fields.map(field => <label key={field.name}>
        <span>{field.label}{"required" in field && <strong aria-hidden="true"> *</strong>}</span>
        {field.type === "select" ?
          <select name={field.name} defaultValue="">
            <option value=""></option>
            {field.options.map(option => <option key={option}>{option}</option>)}
          </select> : field.type === "textarea" ?
          <textarea name={field.name} rows={4} /> :
          <input type={field.type} name={field.name} required={"required" in field} />}
      </label>)}
      <button className="btn primary" type="submit">{copy.primary}</button>
    </form>
    {draft && <div aria-live="polite">
      <p>Your email app should open with the message ready. Send it to <a href={draft.href}>{support}</a>.</p>
      <button type="button" className="btn" onClick={() => copyDetails(draft.text)}>Copy inquiry details</button> {status}
      <pre hidden ref={details}>{draft.text}</pre>
    </div>}
  </>;
}

const stepDiagrams = [
  <table>
    <thead><tr><th>Wine</th><th>Vintage</th></tr></thead>
    <tbody>
      <tr><td>Pinot Noir</td><td>2022</td></tr>
      <tr><td>Chardonnay</td><td>2023</td></tr>
    </tbody>
  </table>,
  <code>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
    </svg>
    winegis.com/w/demo
  </code>,
  <code>&lt;iframe<br /> src="https://winegis.com/w/demo"<br />&gt;&lt;/iframe&gt;</code>,
];

export function Business() {
  return <div className="page business">
    <header>
      <a className="brand" href="/?lang=en">
        <img src="/brand/winegis-mark.svg" width="32" height="32" alt="" />
        WineGIS
      </a>
      <em>{copy.eyebrow}</em>
      <nav aria-label="Business">
        <a href="/?lang=en">Map</a>
        <a href="#live-map">Live preview</a>
        <a href="#plans">Pricing</a>
        <a href="#preview">Request a preview</a>
      </nav>
    </header>
    <main>
      <section className="business-hero">
        <h1>{copy.headline}</h1>
        <div>
          <p>{copy.subhead}</p>
          <div className="business-actions">
            <a className="btn primary" href="#preview">{copy.primary}</a>
            <a href="#live-map">{copy.secondary}</a>
          </div>
        </div>
      </section>
      <ul className="business-proof">
        {copy.proof.map(([title, caption]) => <li key={title}>
          <strong>{title.split(/(\$?\d[\d,]*\+?)/).map((part, i) =>
            i % 2 ? <span key={i}>{part}</span> : part
          )}</strong>{caption}
        </li>)}
      </ul>
      <LivePreview />
      <section>
        <h2>{copy.placesHeading}</h2>
        <p>{copy.placesSubhead}</p>
        <div className="business-columns">
          {copy.places.map(([title, body], index) => {
            const device = ["website", "tablet", "phone"][index];
            return <div key={title}>
              <div className="business-device">
                <div className={device}>
                  <img src={`/images/business/${device}.webp`} alt="" loading="lazy" />
                </div>
                {device === "phone" && <a href="/p/demo">
                  <img src="/images/business/portfolio.svg" width="88" height="88" alt="Open the importer portfolio demo" loading="lazy" />
                </a>}
              </div>
              <h3>{title}</h3><p>{body}</p>
            </div>;
          })}
        </div>
      </section>
      <section>
        <h2>{copy.terrainHeading}</h2>
        <div className="business-columns">
          {copy.terrain.map(([title, body], index) => {
            const view = ["satellite", "atlas", "sunlight"][index];
            return <div key={title}>
              <div className="business-landscape">
                <img src={`/images/business/${view}.webp`} alt="" loading="lazy" />
                {view === "sunlight" && <svg viewBox="0 0 210 40" aria-hidden="true">
                  <g fill="none" stroke="currentColor" strokeWidth="1.5">
                    <circle cx="20" cy="20" r="5" />
                    <path d="M20 9v4m0 14v4M9 20h4m14 0h4M12 12l3 3m10 10 3 3m0-16-3 3M15 25l-3 3M40 20h55" />
                    <path d="M110 30l9-4 10 1 12-8 6 1 15-10 14 4 8 7 14 4v5z" fill="var(--wine-soft)" />
                  </g>
                  <circle cx="76" cy="20" r="4" fill="currentColor" />
                </svg>}
              </div>
              <h3>{title}</h3><p>{body}</p>
            </div>;
          })}
        </div>
        <small>Map views: INAO · IGN BD ORTHO® &amp; RGE ALTI® · OpenFreeMap · OpenMapTiles · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></small>
      </section>
      <section>
        <h2>{copy.stepsHeading}</h2>
        <ol className="business-columns business-flow">
          {copy.steps.map(([title, body], index) => <li key={title}>
            <div aria-hidden="true">
              {stepDiagrams[index]}
            </div>
            <h3>{title}</h3><p>{body}</p>
          </li>)}
        </ol>
      </section>
      <section id="plans">
        <h2>{copy.pricingHeading}</h2>
        <p>{copy.value}</p>
        <div className="business-plans">
          {copy.plans.slice(1).map((plan, index) => <article key={plan} style={{gridRow: `span ${copy.rows.length + 1}`}}>
            <h3>{plan}</h3>
            <dl>
              {copy.rows.map(([feature, ...values]) => <div key={feature}>
                <dt>{feature}</dt>
                <dd>{values[index]}</dd>
              </div>)}
            </dl>
          </article>)}
        </div>
        <p>{copy.addons}</p>
        <small>{copy.footnote}</small>
      </section>
      <section className="business-split">
        <h2>{copy.faqHeading}</h2>
        <div>{copy.faq.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary><p>{answer}</p>
        </details>)}</div>
      </section>
      <section className="business-split" id="preview">
        <div><h2>{copy.formHeading}</h2><p>{copy.formLead}</p></div>
        <div><PreviewForm /></div>
      </section>
    </main>
    <footer>
      <div>
        <a className="brand" href="/?lang=en">WineGIS</a>
        <nav aria-label="WineGIS">
          <a href="/?lang=en">Live map</a>
          <a href="/about">About</a>
          <a href="/contact">Contact</a>
          <a href="/privacy">Privacy policy</a>
        </nav>
        <a href={`mailto:${support}`}>{support}</a>
      </div>
      <small>© 2026 WineGIS · Burgundy boundaries: INAO · Elevation: IGN RGE ALTI 5 m</small>
    </footer>
  </div>;
}
