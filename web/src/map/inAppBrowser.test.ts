import { describe, expect, it } from "vitest";
import { externalBrowserUrl, inAppBrowserOS } from "./inAppBrowser";

const IG_ANDROID = "Mozilla/5.0 (Linux; Android 10; Pixel 9a Build/QQ3A) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/158.0.0.0 Mobile Safari/537.36 Instagram 400.0.0.0.0 Android";
const FB_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/158.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0.0.0;]";
const IG_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22H123 Instagram 400.0.0.0.0 (iPhone14,5; iOS 18_7)";
const FB_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22H123 [FBAN/FBIOS;FBAV/450.0.0.0;FBBV/1;FBDV/iPhone14,5]";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36";
const SAFARI_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1";
const CHROME_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36";

describe("inAppBrowserOS", () => {
  it("recognises Instagram and Facebook on both platforms", () => {
    expect(inAppBrowserOS(IG_ANDROID)).toBe("android");
    expect(inAppBrowserOS(FB_ANDROID)).toBe("android");
    expect(inAppBrowserOS(IG_IOS)).toBe("ios");
    expect(inAppBrowserOS(FB_IOS)).toBe("ios");
  });
  it("leaves regular browsers alone", () => {
    for (const ua of [CHROME_ANDROID, SAFARI_IOS, CHROME_DESKTOP, ""]) expect(inAppBrowserOS(ua), ua).toBeNull();
  });
  it("ignores an in-app token on a desktop user agent", () => {
    expect(inAppBrowserOS(`${CHROME_DESKTOP} Instagram`)).toBeNull();
  });
});

describe("externalBrowserUrl", () => {
  const page = "https://winegis.com/?lang=en&region=priorat#detail";
  it("builds a Chrome intent with a fallback to the same page on Android", () => {
    const url = externalBrowserUrl(page, IG_ANDROID)!;
    expect(url).toBe(`intent://winegis.com/?lang=en&region=priorat#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent("https://winegis.com/?lang=en&region=priorat")};end`);
    expect(url.split("#Intent;")).toHaveLength(2);
  });
  it("uses the x-safari-https scheme on iOS", () => {
    expect(externalBrowserUrl(page, FB_IOS)).toBe("x-safari-https://winegis.com/?lang=en&region=priorat");
  });
  it("returns null outside in-app browsers and for non-web pages", () => {
    expect(externalBrowserUrl(page, CHROME_ANDROID)).toBeNull();
    expect(externalBrowserUrl(page, SAFARI_IOS)).toBeNull();
    expect(externalBrowserUrl("file:///tmp/a.html", IG_ANDROID)).toBeNull();
    expect(externalBrowserUrl("not a url", IG_IOS)).toBeNull();
  });
});
