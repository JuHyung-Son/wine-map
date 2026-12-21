import { useRef, useState, type FormEvent } from "react";
import { Footer } from "../components/Footer";
import copy from "./businessCopy.json";
import { businessInquiry, fields, support } from "./businessInquiry";

const mapURL = "/?region=burgundy&focus=cote-de-nuits&lang=en&terrain=1&basemap=atlas";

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
    <header className="page-top">
      <a className="brand" href="/?lang=en">
        <img className="mark" src="/brand/winegis-mark.svg" width="32" height="32" alt="" />
        WineGIS
      </a>
    </header>
    <main className="page-body">
      <section>
        <strong>{copy.eyebrow}</strong>
        <h1>{copy.headline}</h1>
        <p className="lead">{copy.subhead}</p>
        <p className="business-actions">
          <a className="btn primary" href="#preview">{copy.primary}</a>
          <a href="#live-map">{copy.secondary}</a>
        </p>
        <small>{copy.proof}</small>
      </section>
      <section>
        <h2 id="live-map">{copy.mapLabel}</h2>
        <p>{copy.mapLead}</p>
        <figure>
          <iframe src={mapURL} loading="lazy" title="Côte de Nuits, Burgundy in 3D" allowFullScreen />
          <figcaption>
            Côte de Nuits, Burgundy · Mapped appellations and climats span 217–486 m elevation · Boundaries: INAO · Elevation: IGN RGE ALTI 5 m
          </figcaption>
        </figure>
        <a href={mapURL} target="_blank" rel="noopener">Open the full map</a>
      </section>
      <section>
        <h2>{copy.placesHeading}</h2>
        {copy.places.map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
      </section>
      <section>
        <h2>{copy.stepsHeading}</h2>
        {copy.steps.map(([title, body]) => <div key={title}><h3>{title}</h3><p>{body}</p></div>)}
      </section>
      <section>
        <h2>{copy.whyHeading}</h2>
        <p>{copy.why}</p>
        <ul>{copy.points.map(point => <li key={point}>{point}</li>)}</ul>
      </section>
      <section>
        <h2 id="plans">{copy.pricingHeading}</h2>
        <p>{copy.value}</p>
        <div className="business-plans" role="region" aria-labelledby="plans" tabIndex={0}>
          <table aria-labelledby="plans">
            <thead><tr>{copy.plans.map(plan => <th key={plan} scope="col">{plan}</th>)}</tr></thead>
            <tbody>{copy.rows.map(([feature, ...values]) => <tr key={feature}>
              <th scope="row">{feature}</th>
              {values.map((value, index) => <td key={copy.plans[index+1]}>{value}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <p>{copy.addons}</p>
        <small>{copy.footnote}</small>
      </section>
      <section>
        <h2>{copy.faqHeading}</h2>
        {copy.faq.map(([question, answer]) => <details key={question}>
          <summary>{question}</summary><p>{answer}</p>
        </details>)}
      </section>
      <section>
        <h2 id="preview">{copy.formHeading}</h2>
        <p>{copy.formLead}</p>
        <PreviewForm />
      </section>
    </main>
    <Footer />
  </div>;
}
