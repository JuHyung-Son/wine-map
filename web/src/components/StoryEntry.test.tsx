import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setLocale } from "../locale";
import { StoryEntry } from "./StoryEntry";

const render = (props: Partial<Parameters<typeof StoryEntry>[0]> = {}) =>
  renderToStaticMarkup(createElement(StoryEntry, { variant: "chips", kinds: ["tour", "history"], onOpen: () => {}, ...props }));

afterEach(() => setLocale("ko"));

describe("StoryEntry", () => {
  it("renders nothing when the region has no tour or history", () => {
    expect(render({ kinds: [] })).toBe("");
  });
  it("renders only the available story kinds", () => {
    const html = render({ kinds: ["history"] });
    expect(html).toContain("역사");
    expect(html).not.toContain("그랑 크뤼 투어");
  });
  it("marks the open story as pressed", () => {
    const html = render({ active: "tour" });
    expect(html).toMatch(/story-chip on"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/story-chip"[^>]*aria-pressed="false"/);
  });
  it("shows the panel shortcut with a heading in every language", () => {
    for (const [locale, heading, tour] of [["ko", "이어서 보기", "그랑 크뤼 투어"], ["en", "Keep exploring", "Grand Cru tour"], ["ja", "続きを見る", "グラン・クリュ見学"]] as const) {
      setLocale(locale);
      const html = render({ variant: "panel" });
      expect(html, locale).toContain(heading);
      expect(html, locale).toContain(tour);
    }
  });
});
