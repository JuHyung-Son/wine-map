import { translate, type Locale } from "../locale";
import copy from "../locales/home.en.json";

const key = "winegis.homeOverlay";

export function showHomeOverlay(locale: Locale, { pathname, search }: Pick<Location, "pathname" | "search">, incomingScene: boolean) {
  if (locale !== "en" || pathname !== "/" || incomingScene) return false;
  // Allow attribution, but never cover a map target, even a future deep-link parameter.
  for (const param of new URLSearchParams(search).keys()) {
    if (param !== "lang" && !param.startsWith("utm_")) return false;
  }
  try { return localStorage.getItem(key) !== "off"; }
  catch { return true; }
}

export function dismissHomeOverlay() {
  try { localStorage.setItem(key, "off"); }
  catch { /* Still dismiss for this view. */ }
}

export function HomeOverlay({ onDismiss, onSearch }: { onDismiss: () => void; onSearch: () => void }) {
  return (
    <aside className="home-overlay" aria-labelledby="home-title">
      <button className="home-close" type="button" aria-label={translate("닫기")} onClick={onDismiss}>×</button>
      <strong>{copy.eyebrow}</strong>
      <h2 id="home-title">{translate("땅을 보면 와인이 보입니다")}</h2>
      <p>{copy.subhead}</p>
      <button className="home-search" type="button" onClick={onSearch}>{copy.search}</button>
      <small>{copy.proof}</small>
    </aside>
  );
}
