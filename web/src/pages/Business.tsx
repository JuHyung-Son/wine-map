import { useRef, useState, type FormEvent } from "react";
import copies from "./businessCopy.json";
import { businessInquiry, fields, support, type BusinessLang } from "./businessInquiry";
import { businessHref } from "../brand";

export const BUSINESS_COPY = copies;
export type BusinessCopy = (typeof copies)[BusinessLang];
export const businessPath = (lang: BusinessLang) => businessHref(lang);

export const previews = [
  { name: "Winery Plan", path: "/w/demo", title: "Domaine Valclair · Sample Winery" },
  { name: "Importer Portfolio", path: "/p/demo", title: "Meridian Wine Imports · Sample Portfolio" },
];

function LivePreview({copy}: {copy: BusinessCopy}) {
  const [active, setActive] = useState(0);
  const preview = previews[active];
  const [caption, note] = copy.previews[active];
  return <section id="live-map">
    <figure>
      <div className="business-frame">
        <h2>{copy.mapLabel}</h2>
        <div role="tablist" aria-label={copy.tabsLabel}>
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
        <a href={preview.path} target="_blank" rel="noopener">{copy.openPreview}</a>
      </div>
      <div role="tabpanel" id="service-preview" aria-labelledby={`service-${active}`}>
        <iframe key={preview.path} src={preview.path + "?embed=1"} loading="lazy" title={preview.title} allowFullScreen />
      </div>
      <figcaption><span>{caption}</span><span>{note}</span></figcaption>
    </figure>
  </section>;
}

function PreviewForm({copy}: {copy: BusinessCopy}) {
  const lang = copy.lang as BusinessLang;
  const [draft, setDraft] = useState<ReturnType<typeof businessInquiry>>();
  const details = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = businessInquiry(new FormData(event.currentTarget), lang);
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
        setStatus(copy.mail.manual);
        return;
      }
      selection?.removeAllRanges();
      details.current.hidden = true;
    }
    setStatus(copy.mail.copied);
  }

  return <>
    <form onSubmit={submit} action={`mailto:${support}`} method="post">
      {fields(lang).map(field => <label key={field.name}>
        <span>{field.label}{field.required && <strong aria-hidden="true"> *</strong>}</span>
        {field.type === "select" ?
          <select name={field.name} defaultValue="">
            <option value=""></option>
            {field.options.map(option => <option key={option}>{option}</option>)}
          </select> : field.type === "textarea" ?
          <textarea name={field.name} rows={4} /> :
          <input type={field.type} name={field.name} required={field.required} />}
      </label>)}
      <button className="btn primary" type="submit">{copy.submit}</button>
    </form>
    {draft && <div aria-live="polite">
      <p>{copy.mail.before}<a href={draft.href}>{support}</a>{copy.mail.after}</p>
      <button type="button" className="btn" onClick={() => copyDetails(draft.text)}>{copy.mail.copy}</button> {status}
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

export function Business({lang = "en"}: {lang?: BusinessLang}) {
  const copy: BusinessCopy = copies[lang];
  return <div className="page business" lang={lang}>
    <header>
      <a className="brand" href={copy.home}>
        <img src="/brand/winegis-mark.svg" width="32" height="32" alt="" />
        WineGIS
      </a>
      <em>{copy.eyebrow}</em>
      <nav aria-label="Business">
        <a href={copy.home}>{copy.map}</a>
        <a href="#live-map">{copy.nav[0]}</a>
        <a href="#plans">{copy.nav[1]}</a>
        <a href="#preview">{copy.nav[2]}</a>
      </nav>
      <a className="business-language" href={copy.language.href} lang={copy.language.lang} hrefLang={copy.language.lang}>{copy.language.label}</a>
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
          {copy.proofLine && <p className="business-proof-line">{copy.proofLine}</p>}
        </div>
      </section>
      <ul className="business-proof">
        {copy.proof.map(([title, caption]) => <li key={title}>
          <strong>{title.split(/(\$?\d[\d,]*\+?)/).map((part, i) =>
            i % 2 ? <span key={i}>{part}</span> : part
          )}</strong>{caption}
        </li>)}
      </ul>
      <LivePreview copy={copy} />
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
        <small>{copy.mapViews} INAO · IGN BD ORTHO® &amp; RGE ALTI® · OpenFreeMap · OpenMapTiles · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></small>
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
      {copy.faq.length > 0 && <section className="business-split">
        <h2>{copy.faqHeading}</h2>
        <div>{copy.faq.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary><p>{answer}</p>
        </details>)}</div>
      </section>}
      <section className="business-split" id="preview">
        <div><h2>{copy.formHeading}</h2><p>{copy.formLead}</p></div>
        <div><PreviewForm copy={copy} /></div>
      </section>
    </main>
    <footer>
      <div>
        <a className="brand" href={copy.home}>WineGIS</a>
        <nav aria-label="WineGIS">
          {copy.footerNav.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <a href={`mailto:${support}`}>{support}</a>
      </div>
      <small>{copy.credits}</small>
    </footer>
  </div>;
}
