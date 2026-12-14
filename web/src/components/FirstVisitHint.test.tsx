import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../locale";
import { FirstVisitHint } from "./FirstVisitHint";

afterEach(() => setLocale("ko"));

const html = () => renderToStaticMarkup(createElement(FirstVisitHint, { onDismiss: () => {}, onPick: () => {} }));

describe("FirstVisitHint", () => {
  it("renders a dismissible hint and region chips without covering the page", () => {
    const korean = html();
    expect(korean).toContain("산지를 누르면 아펠라시옹을 3D로 살펴볼 수 있습니다");
    expect(korean).toContain('aria-labelledby="first-visit-hint-title"');
    expect(korean).toContain('aria-label="산지 안내 닫기"');
    expect(korean).toContain('aria-label="인기 산지"');
    expect(korean).toContain('role="group"');
    expect(korean).toContain(">보르도<");
    expect(korean).toContain(">부르고뉴<");
    expect(korean).toContain(">바롤로<");
    expect(korean).toContain(">상파뉴<");
    expect(korean).toContain('aria-label="보르도 산지 상세 열기"');
    expect(korean).not.toContain("aria-modal");
    setLocale("en");
    const english = html();
    expect(english).toContain("Tap a region to explore its appellations in 3D");
    expect(english).toContain('aria-label="Close region hint"');
    expect(english).toContain('aria-label="Popular regions"');
    expect(english).toContain(">Bordeaux<");
    expect(english).toContain(">Burgundy<");
    expect(english).toContain(">Barolo<");
    expect(english).toContain(">Champagne<");
    expect(english).toContain('aria-label="Open Bordeaux details"');
    expect(english).not.toMatch(/[가-힣]/);
    setLocale("ja");
    const japanese = html();
    expect(japanese).toContain("産地をタップすると、アペラシオンを3Dで探せます");
    expect(japanese).toContain('aria-label="産地案内を閉じる"');
    expect(japanese).toContain(">ボルドー<");
    expect(japanese).toContain(">Barolo<");
    expect(japanese).not.toMatch(/[가-힣]/);
  });
});
