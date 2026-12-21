import { useRef, useState, type FormEvent } from "react";
import copy from "./businessCopy.json";
import { businessInquiry, fields, support } from "./businessInquiry";

const previews = [
  {
    name: "Winery Plan", path: "/demo/singlefile", title: "Winery Pro · Singlefile Wines",
    caption: "Embed a branded 3D vineyard map on your website or tasting-room iPad. Explore clickable parcels and wines with no setup fee.",
    note: "Singlefile Wines · Great Southern, Australia. The estate pin is exact; other pins show approximate subregion locations.",
  },
  {
    name: "Importer Portfolio", path: "/p/demo", title: "Meridian Wine Imports · Sample Portfolio",
    caption: "Give your reps a private 3D book at /p/your-company for iPads and trade-tasting QR codes. Filter by region, grape or style and update from a Google Sheet or CSV.",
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
    <p>{copy.proof}</p>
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

export function Business() {
  return <div className="page business">
    <header>
      <a className="brand" href="/?lang=en">
        <img src="/brand/winegis-mark.svg" width="32" height="32" alt="" />
        WineGIS
      </a>
      <em>{copy.eyebrow}</em>
      <nav aria-label="Business">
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
      <LivePreview />
      {([[copy.placesHeading, copy.places], [copy.stepsHeading, copy.steps]] as const).map(([heading, items]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          <div className="business-columns">
            {items.map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
          </div>
        </section>
      ))}
      <section className="business-split">
        <div><h2>{copy.whyHeading}</h2><p>{copy.why}</p></div>
        <ul>{copy.points.map(point => <li key={point}>{point}</li>)}</ul>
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
