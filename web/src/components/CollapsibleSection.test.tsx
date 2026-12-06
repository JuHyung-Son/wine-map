import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../locale";
import { CollapsibleSection } from "./CollapsibleSection";

const render = () =>
  renderToStaticMarkup(createElement(CollapsibleSection, {
    section: "classification",
    title: "등급과 지도 읽기",
    preview: "그랑 크리·프르미에 크리는 역사적 마을 명칭이며, 지적 경계나 리외디 자체의 등급이 아닙니다. 지역 구분은 탐색용이며 법적 AOC 경계를 뜻하지 않습니다.",
    children: createElement("p", null, "full body"),
  }));

afterEach(() => setLocale("ko"));

describe("CollapsibleSection", () => {
  it("stays closed and shows a preview plus a show-more cue", () => {
    const html = render();
    expect(html).toContain("section-fold");
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toContain("등급과 지도 읽기");
    expect(html).toContain("더 보기");
    expect(html).toContain("그랑 크리·프르미에 크리는 역사적 마을 명칭이며");
    expect(html).toContain("full body");
  });

  it("translates the cue and preview in every language", () => {
    const cases = [
      ["en", "Show more", "Grand Cru and Premier Cru are historical village designations"],
      ["ja", "もっと見る", "グラン・クリュとプルミエ・クリュは歴史的な村の呼称"],
      ["ko", "더 보기", "그랑 크리·프르미에 크리는 역사적 마을 명칭이며"],
    ] as const;
    for (const [locale, cue, preview] of cases) {
      setLocale(locale);
      const html = render();
      expect(html, locale).toContain(cue);
      expect(html, locale).toContain(preview);
    }
  });
});
