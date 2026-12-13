import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../locale";
import { ReelsShortcut } from "./ReelsShortcut";

afterEach(() => setLocale("ko"));

const html = () => renderToStaticMarkup(createElement(ReelsShortcut, { onDismiss: () => {} }));

describe("ReelsShortcut", () => {
  it("renders dismissible region-page links in Korean, English and Japanese", () => {
    const korean = html();
    expect(korean).toContain("최근 릴스에서");
    expect(korean).toContain('href="/ko/regions/rhone"');
    expect(korean).toContain("론 · 코트 뒤 론 빌라주");
    expect(korean).toContain('href="/ko/regions/languedoc"');
    expect(korean).toContain("쉬드 드 프랑스 · 랑그도크");
    expect(korean).toContain('href="/ko/regions/bordeaux"');
    expect(korean).toContain('href="/ko/regions/burgundy"');
    expect(korean).toContain("부르고뉴 · 마콩");
    expect(korean).toContain('aria-label="닫기"');
    setLocale("en");
    const english = html();
    expect(english).toContain("From our latest Reels");
    expect(english).toContain('href="/en/regions/rhone"');
    expect(english).toContain("Côtes du Rhône Villages");
    expect(english).toContain("Sud de France · Languedoc");
    expect(english).toContain(">Bordeaux<");
    expect(english).toContain("Burgundy · Mâcon");
    expect(english).toContain('aria-label="Close"');
    expect(english).not.toMatch(/[가-힣]/);
    setLocale("ja");
    const japanese = html();
    expect(japanese).toContain("最新のリールから");
    expect(japanese).toContain('href="/ja/regions/burgundy"');
    expect(japanese).toContain("ブルゴーニュ · マコン");
    expect(japanese).toContain('aria-label="閉じる"');
    expect(japanese).not.toMatch(/[가-힣]/);
  });
});
