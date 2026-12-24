import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LANGUAGES, translate, setLocale, useLocale, type Locale } from "../locale";

const OPTIONS = Object.entries(LANGUAGES) as [Locale, string][];

/** Every language at once: the mobile drawer and content pages. */
export function LanguageSwitcher() {
  const locale = useLocale();
  return <nav className="language-switcher" aria-label={translate("언어 선택")}>
    {OPTIONS.map(([id, name]) =>
      <button key={id} lang={id} aria-pressed={id === locale} onClick={() => setLocale(id)}>{name}</button>)}
  </nav>;
}

/** The current language in the desktop map's top-right row; the others open below it. */
export function LanguageMenu() {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);

  const close = () => { setOpen(false); toggle.current?.focus(); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      return setOpen(true);
    }
    if (event.key === "Tab") return setOpen(false);
    if (event.key === "Escape") {
      // Only this menu closes, not the panel behind it.
      event.stopPropagation();
      return close();
    }
    const items = [...root.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const at = items.indexOf(document.activeElement as HTMLElement), last = items.length - 1;
    const next = { ArrowDown: at < last ? at + 1 : 0, ArrowUp: at > 0 ? at - 1 : last, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[next].focus();
  };

  return (
    <div className="language-menu" ref={root} onKeyDown={onKeyDown}>
      <button ref={toggle} type="button" className="language-toggle" aria-haspopup="menu" aria-expanded={open}
        aria-controls="language-list" aria-label={`${translate("언어 선택")}: ${LANGUAGES[locale]}`} onClick={() => setOpen(!open)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" />
        </svg>
        <span lang={locale}>{LANGUAGES[locale]}</span>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m1.5 3 3.5 4 3.5-4" />
        </svg>
      </button>
      {open && (
        <div className="language-list" id="language-list" role="menu" aria-label={translate("언어 선택")}>
          {OPTIONS.map(([id, name]) => (
            <button key={id} type="button" role="menuitemradio" lang={id} tabIndex={-1} aria-checked={id === locale}
              onClick={() => { close(); void setLocale(id); }}>
              {name}
              {id === locale && (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m2 7.5 3.2 3.2L12 3.5" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
