import { afterEach, describe, expect, it } from "vitest";
import { showCoach, STEPS } from "./Coach";
import { setLocale, translate } from "../locale";

afterEach(() => setLocale("ko"));

const ready = { requested: true, catalogReady: true, hasSelection: false, webglFallback: false, mapLoaded: true };

describe("showCoach", () => {
  it("shows the first-visit tour when the map can render", () => {
    expect(showCoach(ready)).toBe(true);
  });

  it("holds the tour back while the WebGL fallback is shown", () => {
    expect(showCoach({ ...ready, webglFallback: true })).toBe(false);
  });

  it("waits until the map has actually loaded", () => {
    expect(showCoach({ ...ready, mapLoaded: false })).toBe(false);
  });

  it("stays hidden for a fallback even if a map had loaded before", () => {
    expect(showCoach({ ...ready, webglFallback: true, mapLoaded: true })).toBe(false);
  });

  it("does not open before the catalog is ready or when a place is selected", () => {
    expect(showCoach({ ...ready, catalogReady: false })).toBe(false);
    expect(showCoach({ ...ready, hasSelection: true })).toBe(false);
    expect(showCoach({ ...ready, requested: false })).toBe(false);
  });
});

describe("STEPS", () => {
  it("points to visible mobile entry points instead of hidden menu items", () => {
    const targets = Object.fromEntries(STEPS.map(step => [step.id, step.mobileTarget]));
    expect(targets.regions).toBe(".region-explore");
    for (const id of ["help", "stories"]) expect(targets[id]).toBe(".search-menu");
    for (const id of ["image", "scenes", "video"]) expect(targets[id]).toBe(".creation-toggle");
  });
  it("points the stories step at the fixed tour and history chips", () => {
    const stories = STEPS.find((s) => s.id === "stories");
    expect(stories?.target).toBe(".story-entry");
    expect(stories?.title).toBe("투어와 역사");
    expect(stories?.body).toContain("검색창 왼쪽 메뉴");
    expect(stories?.body).toContain("이어서 보기");
  });
  it("translates the stories step in English and Japanese", () => {
    const body = STEPS.find((s) => s.id === "stories")?.body ?? "";
    setLocale("en");
    expect(translate(body)).toContain("menu");
    expect(translate(body)).toContain("Keep exploring");
    expect(translate(body)).not.toMatch(/[가-힣]/);
    setLocale("ja");
    expect(translate(body)).toContain("メニュー");
    expect(translate(body)).toContain("続きを見る");
    expect(translate(body)).not.toMatch(/[가-힣]/);
  });
});
