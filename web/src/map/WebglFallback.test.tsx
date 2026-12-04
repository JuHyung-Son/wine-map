import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../locale";
import { WebglFallback } from "./WebglFallback";

const IG_ANDROID = "Mozilla/5.0 (Linux; Android 10; Pixel 9a) AppleWebKit/537.36 Chrome/158.0.0.0 Mobile Safari/537.36 Instagram 400.0.0.0.0 Android";
const CHROME_DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36";

function render(userAgent: string) {
  vi.stubGlobal("location", { href: "https://winegis.com/?lang=en" });
  vi.stubGlobal("navigator", { userAgent });
  return renderToStaticMarkup(createElement(WebglFallback));
}

afterEach(() => { vi.unstubAllGlobals(); setLocale("ko"); });

describe("WebglFallback", () => {
  it("explains the in-app browser limit only inside an in-app browser", () => {
    expect(render(IG_ANDROID)).toContain("앱 안의 브라우저");
    expect(render(CHROME_DESKTOP)).not.toContain("앱 안의 브라우저");
  });
  it("always offers the open link and a copy button with the visible URL", () => {
    const html = render(CHROME_DESKTOP);
    expect(html).toContain('href="https://winegis.com/?lang=en"');
    expect(html).toContain("브라우저에서 열기");
    expect(html).toContain("링크 복사");
    expect(html).toContain("<code>https://winegis.com/?lang=en</code>");
  });
  it("translates the in-app hint", () => {
    setLocale("en");
    expect(render(IG_ANDROID)).toContain("built-in browser");
    setLocale("ja");
    expect(render(IG_ANDROID)).toContain("アプリ内ブラウザ");
  });
});
