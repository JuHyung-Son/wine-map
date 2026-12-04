export type InAppOS = "android" | "ios";

/**
 * Apps whose built-in browser often cannot give us a WebGL2 context. User-agent
 * detection is a heuristic; it is only used to choose how to offer "open in
 * your browser" and is never sent to analytics.
 */
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Threads|TikTok|musical_ly|BytedanceWebview|\bLine\/|KAKAOTALK|NAVER\(inapp/i;

export function inAppBrowserOS(userAgent: string): InAppOS | null {
  if (!IN_APP.test(userAgent)) return null;
  if (/Android/i.test(userAgent)) return "android";
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  return null;
}

/**
 * A URL that asks the OS to hand the page to a real browser, or null when the
 * page is not in a known in-app browser (a plain link is the best we can do).
 * - Android: a Chrome intent. If Chrome is missing, Android falls back to the same page.
 * - iOS: the x-safari-https scheme, which Safari registers.
 * Only http(s) pages are handed over, and the hash is dropped because an intent
 * URI ends at its own "#Intent;" fragment.
 */
export function externalBrowserUrl(pageUrl: string, userAgent: string): string | null {
  const os = inAppBrowserOS(userAgent);
  if (!os) return null;
  let url: URL;
  try { url = new URL(pageUrl); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.hash = "";
  const scheme = url.protocol.slice(0, -1);
  if (os === "ios") return `x-safari-${scheme}://${url.host}${url.pathname}${url.search}`;
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
}
