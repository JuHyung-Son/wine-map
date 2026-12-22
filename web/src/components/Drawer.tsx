import { text, translate, useLocale } from "../locale";
import { useEffect, useRef, type ReactNode } from "react";
import { BRAND, businessHref } from "../brand";
import { Footer } from "./Footer";

interface Props {
  open: boolean;
  onClose: () => void;
  built?: string;
  children: ReactNode;
}

/** Slide-in navigation drawer over the map (the ≡ menu). */
export function Drawer({ open, onClose, built, children }: Props) {
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    ref.current?.scrollTo(0, 0);
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, [open, onClose]);

  return (
    <>
      <div className={`scrim${open ? " open" : ""}`} onClick={onClose} aria-hidden />
      <div id="map-drawer" ref={ref} className={`drawer${open ? " open" : ""}`} role="dialog" aria-modal="true" aria-label={translate("지역 탐색")} aria-hidden={!open} tabIndex={-1} inert={!open}>
        <header className="drawer-head">
          <span className="brand">
            <img className="mark" src="/brand/winegis-mark.svg" width="32" height="32" alt="" aria-hidden="true" />
            {text(BRAND.name)}
          </span>
          <button className="icon-btn" onClick={onClose} aria-label={translate("탐색 닫기")}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="drawer-body">{open && text(children)}</div>
        <a className="drawer-business" href={businessHref(locale)}>
          {translate("와이너리 · 수입사 안내")}
          {locale === "en" && <small>Embed a 3D map from $39/mo</small>}
        </a>
        <Footer built={built} compact />
      </div>
    </>
  );
}
