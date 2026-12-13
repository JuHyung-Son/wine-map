import { translate, useLocale } from "../locale";
import { dismissReelsShortcut, reelsShortcutLinks, trackReelsShortcut } from "../reelsShortcuts";

/** Text links only. The map chunk does not import this, and this does not import the map. */
export function ReelsShortcut({ onDismiss }: { onDismiss: () => void }) {
  const locale = useLocale();
  const items = reelsShortcutLinks(locale);
  if (items.length === 0) return null;
  return (
    <nav className="reels-shortcut" aria-label={translate("최근 릴스에서")}>
      <div className="reels-shortcut-scroll">
        <span className="reels-shortcut-title">{translate("최근 릴스에서")}</span>
        {items.map((item) => (
          <a key={item.href} href={item.href} onClick={() => trackReelsShortcut(item.region)}>{translate(item.label)}</a>
        ))}
      </div>
      <button type="button" className="reels-shortcut-close" aria-label={translate("닫기")} onClick={() => { dismissReelsShortcut(); onDismiss(); }}>×</button>
    </nav>
  );
}
