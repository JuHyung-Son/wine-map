import { useEffect, useRef, useState, type ReactNode } from "react";
import { translate, useLocale } from "../locale";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** One navigation tree: inline on desktop, a modal sheet on mobile. */
export function RegionNavigation({ narrow, name, children }: { narrow: boolean; name: string; children: ReactNode }) {
  useLocale();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (open && narrow) el?.showModal();
    else el?.close();
  }, [open, narrow]);
  if (!narrow) return children;
  const close = () => setOpen(false);
  return <>
    <button className="region-explore" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <strong>{translate(name)}</strong><span>{translate("지역 탐색")}</span><span aria-hidden>⌄</span>
    </button>
    <dialog ref={dialog} className="region-sheet" aria-label={translate("지역 탐색")} onCancel={close} onClose={close} onClick={e => {
      if (e.target === e.currentTarget) { const b=e.currentTarget.getBoundingClientRect(); if(e.clientY<b.top || e.clientX<b.left || e.clientX>b.right) close(); }
    }}>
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
