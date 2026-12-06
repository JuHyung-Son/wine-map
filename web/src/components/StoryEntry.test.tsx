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
    expect(html).not.toContain("그랑 크리 투어");
  });
  it("marks the open story as pressed", () => {
    const html = render({ active: "tour" });
    expect(html).toMatch(/story-chip on"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/story-chip"[^>]*aria-pressed="false"/);
  });
  it("shows the panel shortcut with a heading and lead in every language", () => {
    for (const [locale, heading, tour, lead] of [
      ["ko", "이어서 보기", "그랑 크리 투어", "이 산지의 그랑 크리를 지도에서 따라가거나"],
      ["en", "Keep exploring", "Grand Cru tour", "Follow this region"],
      ["ja", "続きを見る", "グラン・クリュ見学", "この産地のグラン・クリュを地図でたどるか"],
    ] as const) {
      setLocale(locale);
      const html = render({ variant: "panel" });
      expect(html, locale).toContain(heading);
      expect(html, locale).toContain(tour);
      expect(html, locale).toContain(lead);
    }
  });
});
