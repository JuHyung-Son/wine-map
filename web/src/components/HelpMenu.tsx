import { useEffect, useRef, useState } from "react";

interface Props {
  onTour: () => void;
}

/** "?" at the top right: the tour again, and the guide/about/contact pages. */
export function HelpMenu({ onTour }: Props) {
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
      <button className="help-btn" aria-label="도움말" aria-expanded={open} aria-controls="help-menu" title="도움말" onClick={() => setOpen((o) => !o)}>
        ?
      </button>
      {open && (
        <div className="help-menu" id="help-menu" role="menu">
          <button
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onTour();
            }}
          >
            둘러보기 안내
          </button>
          <a role="menuitem" href="/guide">
            사용 가이드
          </a>
          <a role="menuitem" href="/about">
            소개
          </a>
          <a role="menuitem" href={`/contact?from=${encodeURIComponent(location.pathname + location.search)}`}>
            문의
          </a>
        </div>
      )}
    </div>
  );
}
