import { Fragment } from "react";
import { translate, useLocale, type Locale } from "../locale";
import en from "../locales/legal.en.json";
import ja from "../locales/legal.ja.json";
import ko from "../locales/legal.ko.json";
import fr from "../locales/legal.fr.json";
import it from "../locales/legal.it.json";
import es from "../locales/legal.es.json";
import { META } from "./meta";

type LegalId = "terms" | "refund";
type LegalDoc = { lead: string; sections: { title: string; body: string[] }[]; effective: string };
const LEGAL: Record<Locale, Record<LegalId, LegalDoc>> = { fr, it, es, en, ja, ko };

/** Renders `[label](href)` as links; the rest is plain text. */
function Inline({ text }: { text: string }) {
  // split() with two capture groups yields text, label, href, text, label, href, …, text.
  const parts = text.split(/\[([^\]]+)\]\(([^)]+)\)/);
  return parts.map((part, i) => {
    if (i % 3 === 0) return part;
    if (i % 3 === 2) return null;
    const href = parts[i + 1];
    const external = href.startsWith("https://") ? { target: "_blank", rel: "noreferrer" } : {};
    return <a key={i} href={href} {...external}>{part}</a>;
  });
}

export function Legal({ id }: { id: LegalId }) {
  const doc = LEGAL[useLocale()][id];
  return (
    <>
      <h1>{translate(META[id][0])}</h1>
      <p className="lead"><Inline text={doc.lead} /></p>
      {doc.sections.map(({ title, body }) => (
        <Fragment key={title}>
          <h2>{title}</h2>
          {body.map((paragraph) => <p key={paragraph}><Inline text={paragraph} /></p>)}
        </Fragment>
      ))}
      <p className="muted">{doc.effective}</p>
    </>
  );
}
