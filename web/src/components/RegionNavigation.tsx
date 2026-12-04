import { dialogDismiss } from "./dismiss";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { translate, useLocale } from "../locale";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** One navigation tree: inline on desktop, a modal sheet on mobile. */
export function RegionNavigation({ narrow, name, lead, children }: { narrow: boolean; name: string; lead?: ReactNode; children: ReactNode }) {
  useLocale();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (open && narrow) el?.showModal();
    else el?.close();
  }, [open, narrow]);
  // `lead` stays outside the scrolling strip and the sheet so it is always reachable.
  if (!narrow) return <>{lead}{children}</>;
  const close = () => setOpen(false);
  return <>
    <div className="region-row">
      <button className="region-explore" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <strong>{translate(name)}</strong><span>{translate("지역 탐색")}</span><span aria-hidden>⌄</span>
      </button>
      {lead}
    </div>
    <dialog ref={dialog} className="region-sheet" aria-label={translate("지역 탐색")} onCancel={close} onClose={close} {...dialogDismiss(close)}>
      <div className="region-sheet-handle" aria-hidden />
      <header><h2>{translate("지역 탐색")}</h2><button autoFocus aria-label={translate("닫기")} onClick={close}>×</button></header>
      <div onChange={close} onClick={e => {
        const button=(e.target as HTMLElement).closest('button');
        if(button && button.getAttribute('role') !== 'radio') close();
      }}>{children}</div>
      <footer><span>{translate("언어 선택")}</span><LanguageSwitcher /></footer>
    </dialog>
  </>;
}

/** A mouse wheel should scroll the overflowing desktop strip, not the map behind it. */
export function regionChipsRef(node: HTMLElement | null) {
  if (!node) return;
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || node.scrollWidth <= node.clientWidth) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientWidth : 1;
    event.preventDefault();
    node.scrollLeft = Math.max(0, Math.min(node.scrollWidth - node.clientWidth, node.scrollLeft + delta * unit));
  };
  // React delegates wheel events passively; cancellation requires a native listener.
  node.addEventListener("wheel", wheel, { passive: false });
  return () => node.removeEventListener("wheel", wheel);
}
