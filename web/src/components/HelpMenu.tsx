import { text, translate, useLocale } from "../locale";
import { infoPath } from "../pages/regionGuides";
import { useEffect, useRef, useState } from "react";

interface Props {
  onTour: () => void;
  inDrawer?: boolean;
}

/** Help on the map or in the mobile drawer: the tour again, and the guide/about/contact pages. */
export function HelpMenu({ onTour, inDrawer }: Props) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="help" ref={root}>
      <button className="help-btn" aria-label={translate("도움말")} aria-expanded={open} aria-controls="help-menu" title={translate("도움말")} onClick={() => setOpen((o) => !o)}>
        {inDrawer ? translate("도움말") : "?"}
      </button>
      {text(open && (
        <div className="help-menu" id="help-menu" role="menu">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onTour();
            }}
          >{translate(" 둘러보기 안내 ")}</button>
          <a role="menuitem" href={infoPath(locale, "guide")}>{translate(" 사용 가이드 ")}</a>
          <a role="menuitem" href={`${infoPath(locale, "guide")}#italy`}>{translate("이탈리아 산지 읽기")}</a>
          <a role="menuitem" href={infoPath(locale, "releases")}>{translate("업데이트 내역")}</a>
          <a role="menuitem" href={infoPath(locale, "about")}>{translate(" 소개 ")}</a>
          <a role="menuitem" href={`${infoPath(locale, "contact")}?from=${encodeURIComponent(location.pathname + location.search)}`}>{translate(" 문의 ")}</a>
        </div>
      ))}
    </div>
  );
}
