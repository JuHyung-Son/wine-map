import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import { SearchBox } from "./SearchBox";
import { HelpMenu } from "./HelpMenu";
import { RegionNavigation, regionChipsRef } from "./RegionNavigation";

afterEach(() => setLocale("ko"));

it("keeps the story shortcuts beside the desktop regions but out of the mobile picker", () => {
  const render = (narrow: boolean) => renderToStaticMarkup(createElement(RegionNavigation, {
    narrow, drawerOpen: true, onExplore() {}, name: "부르고뉴", lead: "그랑 크뤼 투어", children: "보르도",
  }));
  const phone = render(true);
  expect(phone).toContain("부르고뉴");
  expect(phone).toContain("지역 탐색");
  expect(phone).not.toContain("보르도");
  expect(phone).not.toContain("<dialog");
  expect(phone).toContain('aria-controls="map-drawer"');
  expect(phone).toContain('aria-expanded="true"');
  expect(phone).not.toContain("그랑 크뤼 투어");
  const desktop = render(false);
  expect(desktop).toContain("그랑 크뤼 투어");
  expect(desktop).toContain("보르도");
});

it("shortens the mobile search hint without losing the accessible label", () => {
  setLocale("ja");
  const render = (narrow: boolean) => renderToStaticMarkup(createElement(SearchBox, {
    inputRef: { current: null }, narrow, current: null, onPickId() {}, onPickExtra() {}, onMenu() {}, onClear() {},
  }));
  const phone = render(true);
  expect(phone).toContain('placeholder="畑・生産者・ワイン・ラベル検索"');
  expect(phone).toContain('aria-label="ブドウ畑、生産者、ワインを検索するか、ラベルを読む"');
  expect(render(false)).toContain('placeholder="ブドウ畑、生産者、ワイン、またはラベルを検索"');
});

it("labels the mobile help action in the current language and keeps the desktop question mark", () => {
  const render = (inDrawer: boolean) => renderToStaticMarkup(createElement(HelpMenu, { inDrawer, onTour: () => {} }));
  for (const [lang, label] of [["ko", "도움말"], ["en", "Help"], ["ja", "ヘルプ"]] as const) {
    setLocale(lang);
    expect(render(true)).toContain(`>${label}</button>`);
    expect(render(false)).toContain(">?</button>");
  }
});

function strip(width = 300, content = 1000) {
 const node = Object.assign(new EventTarget(), { clientWidth: width, scrollWidth: content, scrollLeft: 0 });
 const cleanup = regionChipsRef(node as unknown as HTMLElement);
 const wheel = (x: number, y: number, mode = 0, ctrl = false) => {
  const event = Object.assign(new Event("wheel", { cancelable: true }), { deltaX: x, deltaY: y, deltaMode: mode, ctrlKey: ctrl });
  node.dispatchEvent(event);
  return event;
 };
 return { node, wheel, cleanup };
}
it("scrolls both ways with a vertical mouse wheel and cancels the default", () => {
 const {node,wheel} = strip();
 expect(wheel(0, 120).defaultPrevented).toBe(true); expect(node.scrollLeft).toBe(120);
 wheel(0, -80); expect(node.scrollLeft).toBe(40);
 wheel(0, 2000); expect(node.scrollLeft).toBe(700);
 wheel(0, -2000); expect(node.scrollLeft).toBe(0);
});
it("preserves horizontal trackpad direction without adding the diagonal delta", () => {
 const {node,wheel} = strip();
 wheel(90, 30); expect(node.scrollLeft).toBe(90);
 wheel(-40, 5); expect(node.scrollLeft).toBe(50);
});
it("handles line and page wheels", () => {
 const {node,wheel} = strip();
 wheel(0, 3, 1); expect(node.scrollLeft).toBe(48);
 wheel(0, 1, 2); expect(node.scrollLeft).toBe(348);
});
it("does not intercept a fitting/mobile menu, pinch zoom or a removed listener", () => {
 const fitting=strip(300,300); expect(fitting.wheel(0,100).defaultPrevented).toBe(false);
 const {node,wheel,cleanup}=strip();
 expect(wheel(0,100,0,true).defaultPrevented).toBe(false);
 expect(wheel(0,0).defaultPrevented).toBe(false); expect(node.scrollLeft).toBe(0);
 cleanup?.(); expect(wheel(0,100).defaultPrevented).toBe(false); expect(node.scrollLeft).toBe(0);
});
