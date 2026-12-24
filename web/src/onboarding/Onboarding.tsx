import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { countries } from "../components/drawerCountries";
import { LANGUAGES, setLocale, translate, useLocale, type Locale } from "../locale";
import { onboardingCopy, type OnboardingCopy } from "../locales/onboarding";
import businessCopy from "../pages/businessCopy.json";
import { support } from "../pages/businessInquiry";
import { checkoutEmail, type Plan } from "../pages/paddleCheckout";
import type { RegionId } from "../regions";
import { create, FIELDS, lookUp, update, type Answer, type Field, type FieldErrors, type Found, type Key, type Links, type Saved } from "./api";
import { editPath, embedSnippet, findErrors, liveURL, parseDomains, previewPath, SITE, slugOf, type Draft } from "./details";
import "./style.css";

export type Page =
  | { at: "loading" }
  | Found
  | { at: "late" }
  | { at: "done"; links: Links; name: string; email: string; embeds: boolean };

const POLL_MS = 4000;
const POLLS = 30;

/** Looks the link up, and keeps asking for about two minutes while the payment webhook is on its way. */
async function open(key: Key, signal: AbortSignal, show: (page: Page) => void) {
  for (let poll = 0; poll < POLLS; poll++) {
    if (poll) await new Promise(resolve => setTimeout(resolve, POLL_MS));
    if (signal.aborted) return;
    const answer = await lookUp(key, signal);
    if (signal.aborted) return;
    const waiting = answer.at === "pending" || (poll > 0 && answer.at === "failed");
    if (!waiting) return show(answer);
    show({ at: "pending" });
  }
  show({ at: "late" });
}

const plans: Record<Plan, number> = { standard: 1, pro: 2, importer: 3 };

/** The page title. It takes focus when a new step replaces the one the customer was in. */
function Title({ children }: { children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => { document.title = `${children} · WineGIS`; }, [children]);
  return <h1 ref={heading} tabIndex={-1}>{children}</h1>;
}

function Support({ copy }: { copy: OnboardingCopy }) {
  return <p>{copy.support.before}<a href={`mailto:${support}`}>{support}</a>{copy.support.after}</p>;
}

function Message({ copy, title, body, children }: { copy: OnboardingCopy; title: string; body: string; children?: ReactNode }) {
  return <section className="onboarding-message">
    <Title>{title}</Title>
    <p>{body}</p>
    {children && <div className="business-actions">{children}</div>}
    <Support copy={copy} />
  </section>;
}

function CopyField({ copy, id, value }: { copy: OnboardingCopy; id: "live" | "embed" | "edit"; value: string }) {
  const [label, hint] = copy.links[id];
  const box = useRef<HTMLTextAreaElement>(null);
  const [status, setStatus] = useState("");
  async function copyValue() {
    box.current?.select();
    try {
      await navigator.clipboard.writeText(value);
      setStatus(copy.links.copied);
    } catch {
      setStatus(copy.links.manual);
    }
  }
  return <div className="onboarding-copy">
    <label htmlFor={id}>{label}</label>
    <textarea id={id} ref={box} readOnly rows={id === "embed" ? 4 : 1} value={value} spellCheck={false}
      aria-describedby={`${id}-hint`} onFocus={event => event.target.select()} />
    <button type="button" className="btn" aria-label={`${copy.links.copy}: ${label}`} onClick={copyValue}>{copy.links.copy}</button>
    <small id={`${id}-hint`}>{hint}</small>
    <small role="status">{status}</small>
  </div>;
}

function Done({ copy, page }: { copy: OnboardingCopy; page: Extract<Page, { at: "done" }> }) {
  const lang = useLocale();
  const { slug, manage_token, emailed } = page.links;
  const edit = editPath(manage_token, lang);
  return <section className="business-split">
    <div>
      <Title>{copy.done.title}</Title>
      <p>{copy.done.body}</p>
      {emailed ? <p>{copy.done.emailed}<strong>{page.email}</strong></p>
        : <p className="onboarding-notice" role="alert">{copy.done.notEmailed}</p>}
      <div className="business-actions">
        <a className="btn primary" href={previewPath(slug, lang)} target="_blank" rel="noopener">{copy.done.preview}</a>
      </div>
      <Support copy={copy} />
    </div>
    <div>
      <CopyField copy={copy} id="live" value={liveURL(slug)} />
      <CopyField copy={copy} id="embed" value={embedSnippet(slug, page.name)} />
      {!page.embeds && <p className="onboarding-notice">{copy.links.noDomain.before}<a href={edit}>{copy.links.noDomain.link}</a>{copy.links.noDomain.after}</p>}
      <CopyField copy={copy} id="edit" value={SITE + edit} />
    </div>
  </section>;
}

type FormStatus = { at: "idle" } | { at: "sending" } | { at: "problem" | "saved"; message: string };

type FormProps = {
  copy: OnboardingCopy;
  start: Draft;
  /** The address of an existing map, which cannot change. */
  locked?: string;
  labels: { submit: string; sending: string };
  /** Saves the draft. Resolves to what to tell the customer, or to nothing when the page moves on. */
  save: (draft: Draft) => Promise<Extract<Answer, { at: "invalid" }> | FormStatus | void>;
};

function DetailsForm({ copy, start, locked, labels, save }: FormProps) {
  const [draft, setDraft] = useState(start);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<FormStatus>({ at: "idle" });
  const form = useRef<HTMLFormElement>(null);
  // Each refusal sets a new status, so typing, which only clears errors, never moves the focus.
  useEffect(() => {
    if (status.at === "problem") form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [status]);

  function refuse(fields: FieldErrors) {
    setErrors(fields);
    setStatus({ at: "problem", message: copy.checkFields });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status.at === "sending") return;
    const found = findErrors(draft);
    if (Object.keys(found).length) return refuse(found);
    setErrors({});
    setStatus({ at: "sending" });
    const result = await save(draft);
    if (!result) return;
    if (result.at === "invalid") refuse(result.fields);
    else setStatus(result);
  }

  const slug = locked ?? slugOf(draft);
  const control = (field: Field) => {
    const code = errors[field];
    const value = field === "slug" ? slug : draft[field] ?? "";
    const props = {
      id: field, name: field, value, required: field in copy.problems && !!copy.problems[field].required,
      "aria-invalid": code ? true : undefined,
      "aria-describedby": `${field}-hint${code ? ` ${field}-error` : ""}`,
      onChange: (event: { target: { value: string } }) => {
        setDraft({ ...draft, [field]: event.target.value });
        if (code) setErrors({ ...errors, [field]: undefined });
      },
    };
    switch (field) {
      case "region": return <select {...props}>
        <option value="">{copy.chooseRegion}</option>
        {countries.map(country => <optgroup key={country.id} label={translate(country.label)}>
          {country.regions.map(region => <option key={region.id} value={region.id}>{translate(region.name)}</option>)}
        </optgroup>)}
      </select>;
      case "domains": case "website": return <textarea {...props} rows={2} inputMode="url" autoCapitalize="none" spellCheck={false} />;
      case "notes": return <textarea {...props} rows={4} />;
      case "email": return <input {...props} type="email" autoComplete="email" />;
      case "slug": return <input {...props} readOnly={!!locked} autoCapitalize="none" autoComplete="off" spellCheck={false} />;
      case "name": return <input {...props} autoComplete="organization" />;
    }
  };

  return <form ref={form} noValidate onSubmit={submit}>
    {FIELDS.map(field => {
      const [label, hint] = copy.fields[field];
      const code = errors[field];
      return <div className={`onboarding-field ${field}`} key={field}>
        <label htmlFor={field}>{label}{copy.problems[field].required && !(field === "slug" && locked) && <span> ({copy.required})</span>}</label>
        {control(field)}
        <small id={`${field}-hint`}>
          {field !== "slug" ? hint
            : locked ? <>{copy.slugLocked}<a href={`mailto:${support}`}>{support}</a></>
            : <><b>winegis.com/w/{slug || "…"}</b> {hint}</>}
        </small>
        {code && <small id={`${field}-error`} className="onboarding-error">{copy.problems[field][code] ?? copy.problem}</small>}
      </div>;
    })}
    <button className="btn primary" type="submit" aria-disabled={status.at === "sending"}>
      {status.at === "sending" ? labels.sending : labels.submit}
    </button>
    <p role="status" className={status.at === "problem" ? "onboarding-error" : undefined}>
      {"message" in status && status.message}
    </p>
  </form>;
}

function details(draft: Draft) {
  const { name, email, website, notes } = draft;
  // findErrors has already refused an empty region.
  return { name: name.trim().replace(/\s+/g, " "), region: draft.region as RegionId, domains: parseDomains(draft.domains), email: email.trim(), website: website.trim(), notes: notes.trim() };
}

function PlanName({ copy, plan }: { copy: OnboardingCopy; plan: Plan | "" }) {
  return plan && <p>{copy.plan}: <strong>{businessCopy.en.plans[plans[plan]]}</strong></p>;
}

function Setup({ copy, plan, txn, show }: { copy: OnboardingCopy; plan: Plan | ""; txn: string; show: (page: Page) => void }) {
  const lang = useLocale();
  const [start] = useState<Draft>(() => ({ name: "", slug: null, region: "", domains: "", email: checkoutEmail(), website: "", notes: "" }));
  return <section className="business-split">
    <div>
      <Title>{copy.setup.title}</Title>
      <p>{copy.setup.lead} {copy.setup.custom}</p>
      <PlanName copy={copy} plan={plan} />
      <Support copy={copy} />
    </div>
    <DetailsForm copy={copy} start={start} labels={copy.setup} save={async draft => {
      const body = details(draft);
      const answer = await create({ txn, slug: slugOf(draft).trim(), lang, ...body });
      switch (answer.at) {
        case "created": return show({ at: "done", links: answer.links, name: body.name, email: body.email, embeds: body.domains.length > 0 });
        case "exists": case "ended": return show(answer);
        case "invalid": return answer;
        case "pending": return { at: "problem", message: copy.setup.waiting };
        default: return { at: "problem", message: copy.sendFailed };
      }
    }} />
  </section>;
}

function Edit({ copy, saved, token, show }: { copy: OnboardingCopy; saved: Saved; token: string; show: (page: Page) => void }) {
  const lang = useLocale();
  const [start] = useState<Draft>(() => ({ ...saved, domains: saved.domains.join(", ") }));
  return <section className="business-split">
    <div>
      <Title>{copy.edit.title}</Title>
      <p>{copy.edit[saved.status]}</p>
      <PlanName copy={copy} plan={saved.plan} />
      <Support copy={copy} />
    </div>
    <div>
      <DetailsForm copy={copy} start={start} locked={saved.slug} labels={copy.edit} save={async draft => {
        const body = details(draft);
        const answer = await update({ token, ...body });
        switch (answer.at) {
          case "edit": {
            show(answer);
            const requested = answer.saved.status === "custom" && (answer.saved.name !== body.name || answer.saved.region !== body.region);
            return { at: "saved", message: requested ? copy.edit.requested : answer.saved.status === "inactive" ? copy.edit.savedInactive : copy.edit.saved };
          }
          case "invalid": return answer;
          default: return { at: "problem", message: copy.sendFailed };
        }
      }} />
      {saved.status !== "inactive" && <div className="onboarding-links">
        <h2>{copy.edit.links}</h2>
        <CopyField copy={copy} id="live" value={liveURL(saved.slug)} />
        <CopyField copy={copy} id="embed" value={embedSnippet(saved.slug, saved.name)} />
        {!saved.domains.length && <p className="onboarding-notice">{copy.links.noDomainEdit}</p>}
        <div className="business-actions"><a href={previewPath(saved.slug, lang)} target="_blank" rel="noopener">{copy.done.preview}</a></div>
      </div>}
    </div>
  </section>;
}

export function PageView({ page, linkKey, show, retry }: { page: Page; linkKey?: Key; show: (page: Page) => void; retry: () => void }) {
  const copy = onboardingCopy[useLocale()];
  const again = <button type="button" className="btn primary" onClick={retry}>{copy.retry}</button>;
  switch (page.at) {
    case "loading": return <section className="onboarding-message"><p role="status">{copy.loading}</p></section>;
    case "pending": return <Message key="pending" copy={copy} {...copy.pending} />;
    case "late": return <Message key="late" copy={copy} {...copy.late}>{again}</Message>;
    case "failed": return <Message key="failed" copy={copy} {...copy.failed}>{again}</Message>;
    case "exists": return <Message key="exists" copy={copy} {...copy.exists}>
      <a className="btn primary" href={`/w/${page.slug}`}>{copy.exists.open}</a>
    </Message>;
    case "ended": return <Message key="ended" copy={copy} {...copy.ended}>
      <a className="btn primary" href={copy.ended.plans[0]}>{copy.ended.plans[1]}</a>
    </Message>;
    case "missing": return <Message key="missing" copy={copy} {...copy.missing} />;
    case "setup": return linkKey && "txn" in linkKey && <Setup copy={copy} plan={page.plan} txn={linkKey.txn} show={show} />;
    case "edit": return linkKey && "token" in linkKey && <Edit copy={copy} saved={page.saved} token={linkKey.token} show={show} />;
    case "done": return <Done copy={copy} page={page} />;
  }
}

export function Onboarding({ linkKey }: { linkKey?: Key }) {
  const lang = useLocale();
  const copy = onboardingCopy[lang];
  const [page, setPage] = useState<Page>(linkKey ? { at: "loading" } : { at: "missing" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!linkKey) return;
    const controller = new AbortController();
    void open(linkKey, controller.signal, setPage);
    return () => controller.abort();
  }, [linkKey, attempt]);
  return <div className="page business onboarding" lang={lang}>
    <header>
      <a className="brand" href={copy.home}>
        <img src="/brand/winegis-mark.svg" width="32" height="32" alt="" />
        WineGIS
      </a>
      <nav className="business-languages" aria-label={businessCopy[lang].languageLabel}>
        {(Object.entries(LANGUAGES) as [Locale, string][]).map(([id, name]) => <button type="button" key={id} lang={id}
          aria-pressed={id === lang} onClick={() => void setLocale(id, false)}>{name}</button>)}
      </nav>
    </header>
    <main>
      <PageView page={page} linkKey={linkKey} show={setPage} retry={() => { setPage({ at: "loading" }); setAttempt(attempt + 1); }} />
    </main>
    <footer><div>
      <a href={copy.privacy[0]}>{copy.privacy[1]}</a>
      <a href={`mailto:${support}`}>{support}</a>
    </div></footer>
  </div>;
}
