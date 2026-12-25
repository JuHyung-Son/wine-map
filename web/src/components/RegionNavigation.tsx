import type { ReactNode } from "react";
import { translate, useLocale } from "../locale";

interface Props {
  narrow: boolean;
  name: string;
  lead?: ReactNode;
  children: ReactNode;
  drawerOpen: boolean;
  onExplore: () => void;
}

export function RegionNavigation({ narrow, name, lead, children, drawerOpen, onExplore }: Props) {
  useLocale();
  if (!narrow) return <>{lead}{children}</>;
  return (
    <button className="region-explore" aria-haspopup="dialog" aria-expanded={drawerOpen}
      aria-controls="map-drawer" onClick={onExplore}>
      <strong>{translate(name)}</strong><span className="region-hint">{translate("지역 탐색")}</span><span aria-hidden>›</span>
    </button>
  );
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
