import { translate, useLocale } from "../locale";

export type StoryKind = "tour" | "history";

const LABELS: Record<StoryKind, string> = { tour: "그랑 크뤼 투어", history: "역사" };

/**
 * Entry points to the available tour and history timeline.
 * "chips" sits beside the desktop region controls or in the mobile drawer;
 * "panel" repeats it at the top of a Burgundy detail panel.
 */
export function StoryEntry({ variant, kinds, active, expert, onOpen, onClose }: {
  variant: "chips" | "panel";
  kinds: readonly StoryKind[];
  active?: StoryKind | null;
  expert?: boolean;
  onOpen: (kind: StoryKind) => void;
  onClose?: () => void;
}) {
  useLocale();
  if (kinds.length === 0) return null;
  const buttons = kinds.map((kind) => {
    const on = active === kind;
    return <button key={kind} className={variant === "chips" ? `chip story-chip${on ? " on" : ""}` : "mini-chip story-link"}
      aria-pressed={variant === "chips" ? on : undefined} onClick={() => (on && onClose ? onClose() : onOpen(kind))}>{translate(kind === "tour" && expert ? "전문가 투어" : LABELS[kind])}</button>;
  });
  if (variant === "chips") return <div className="story-entry" role="group" aria-label={translate("투어와 역사")}>{buttons}</div>;
  return <section className="place-sec story-links" aria-label={translate("투어와 역사")}>
    <h3>{translate("이어서 보기")}</h3>
    <p className="story-links-lead">{translate("이 산지의 그랑 크뤼를 지도에서 따라가거나, 역사 연표를 펼쳐 보세요.")}</p>
    <div className="story-links-row">{buttons}</div>
  </section>;
}
