import { useEffect } from "react";
import { hintDismissOnEscape, quickPickRegions, type QuickPickRegion } from "../firstVisitHint";
import { translate, useLocale } from "../locale";
import type { RegionId } from "../regions";

/** A small first-screen prompt. It sits on the map and does not take pointer events outside its card. */
export function FirstVisitHint({ onDismiss, onPick }: { onDismiss: () => void; onPick: (region: RegionId) => void }) {
  useLocale();
  const picks = quickPickRegions();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = document.activeElement?.tagName ?? "";
      if (!hintDismissOnEscape({
        key: event.key,
        tag,
        helpOpen: !!document.querySelector(".help-menu"),
        dialogOpen: !!document.querySelector("dialog[open]"),
      })) return;
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDismiss]);
  if (picks.length === 0) return null;
  return (
    <aside className="first-visit-hint" aria-labelledby="first-visit-hint-title">
      <div className="first-visit-hint-row">
        <p id="first-visit-hint-title">{translate("산지를 누르면 아펠라시옹을 3D로 살펴볼 수 있습니다")}</p>
        <button type="button" className="first-visit-hint-close" aria-label={translate("산지 안내 닫기")} onClick={onDismiss}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <div className="first-visit-hint-picks" role="group" aria-label={translate("인기 산지")}>
        {picks.map((region: QuickPickRegion) => (
          <button key={region.id} type="button" onClick={() => onPick(region.id)} aria-label={regionPickLabel(region.name)}>
            {translate(region.name)}
          </button>
        ))}
      </div>
    </aside>
  );
}

/** Screen-reader name for a chip. The visible label stays the region name. */
export function regionPickLabel(name: string): string {
  return translate(`${name} 산지 상세 열기`);
}
