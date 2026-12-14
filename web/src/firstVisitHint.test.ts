import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsParams } from "./analytics";
import { setLocale, translate } from "./locale";
import { REGIONS } from "./regions";
import {
  FIRST_VISIT_HINT_KEY,
  autoStartGuide,
  dismissFirstVisitHint,
  firstVisitHintDismissed,
  hintDismissOnEscape,
  isUserMapGesture,
  quickPickRegions,
  quickPicksFrom,
  showFirstVisitHint,
  trackHintDismiss,
  trackHintShown,
  trackQuickPick,
} from "./firstVisitHint";
import { regionPickLabel } from "./components/FirstVisitHint";

vi.mock("./analytics", async () => {
  const actual = await vi.importActual<typeof import("./analytics")>("./analytics");
  return { ...actual, track: vi.fn() };
});

afterEach(() => {
  setLocale("ko");
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const home = { pathname: "/", search: "?lang=en", dismissed: false, guideSeen: false };

describe("first-visit hint", () => {
  it("shows on the bare home and stays hidden when the URL already targets a place", () => {
    expect(showFirstVisitHint(home)).toBe(true);
    expect(showFirstVisitHint({ ...home, search: "?lang=en&utm_source=instagram&utm_medium=social" })).toBe(true);
    expect(showFirstVisitHint({ ...home, dismissed: true })).toBe(false);
    expect(showFirstVisitHint({ ...home, guideSeen: true })).toBe(false);
    expect(showFirstVisitHint({ ...home, incomingScene: true })).toBe(false);
    expect(showFirstVisitHint({ ...home, webglFallback: true })).toBe(false);
    expect(showFirstVisitHint({ ...home, search: "?lang=en&guide=1" })).toBe(false);
    expect(showFirstVisitHint({ ...home, search: "?region=bordeaux" })).toBe(false);
    expect(showFirstVisitHint({ ...home, search: "?lang=en&focus=margaux" })).toBe(false);
    expect(showFirstVisitHint({ ...home, search: "?scene=1" })).toBe(false);
    expect(showFirstVisitHint({ ...home, search: "?kind=climat&id=musigny" })).toBe(false);
    expect(showFirstVisitHint({ ...home, pathname: "/en/regions/bordeaux", search: "" })).toBe(false);
    expect(showFirstVisitHint({ ...home, pathname: "/ko/regions/barolo", search: "" })).toBe(false);
    expect(showFirstVisitHint({ ...home, pathname: "/s/abcdefghijklmnop", search: "" })).toBe(false);
  });

  it("does not auto-start the blocking tour on the bare home", () => {
    const guide = { pathname: "/", search: "", showHint: true, hasInitialScene: false, hasShare: false, hasFocus: false, guideSeen: false };
    expect(autoStartGuide(guide)).toBe(false);
    expect(autoStartGuide({ ...guide, showHint: false })).toBe(false);
    expect(autoStartGuide({ ...guide, search: "?guide=1", showHint: false })).toBe(true);
    expect(autoStartGuide({ ...guide, pathname: "/en/regions/barolo", search: "", showHint: false })).toBe(true);
    expect(autoStartGuide({ ...guide, pathname: "/en/regions/barolo", search: "", showHint: false, hasFocus: true })).toBe(false);
    expect(autoStartGuide({ ...guide, pathname: "/en/regions/barolo", search: "", showHint: false, guideSeen: true })).toBe(false);
  });

  it("picks Bordeaux, Burgundy, Barolo and Champagne only when each has a box and 3D terrain", () => {
    expect(quickPickRegions().map((region) => region.id)).toEqual(["bordeaux", "burgundy", "barolo", "champagne"]);
    for (const region of quickPickRegions()) {
      expect(REGIONS[region.id].terrain.view3d).toBe(true);
      expect(REGIONS[region.id].terrain.dem).toBe(true);
      expect(REGIONS[region.id].box).toHaveLength(4);
    }
    expect(quickPicksFrom({
      bordeaux: { name: "보르도", box: [0, 0, 1, 1], terrain: { view3d: true, dem: true } },
      burgundy: { name: "부르고뉴", box: [0, 0, 1, 1], terrain: { view3d: true, dem: false } },
      barolo: { name: "바롤로", box: [0, 0, 1], terrain: { view3d: true, dem: true } },
    })).toEqual([{ id: "bordeaux", name: "보르도" }]);
  });

  it("remembers a dismissal and treats a blocked store as already dismissed", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    });
    expect(firstVisitHintDismissed()).toBe(false);
    dismissFirstVisitHint();
    expect(firstVisitHintDismissed()).toBe(true);
    expect(store.get(FIRST_VISIT_HINT_KEY)).toBe("off");
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    });
    expect(firstVisitHintDismissed()).toBe(true);
    expect(() => dismissFirstVisitHint()).not.toThrow();
  });

  it("closes from Escape only when nothing else owns that key", () => {
    expect(hintDismissOnEscape({ key: "Escape", tag: "BODY", helpOpen: false, dialogOpen: false })).toBe(true);
    expect(hintDismissOnEscape({ key: "Escape", tag: "INPUT", helpOpen: false, dialogOpen: false })).toBe(false);
    expect(hintDismissOnEscape({ key: "Escape", tag: "BODY", helpOpen: true, dialogOpen: false })).toBe(false);
    expect(hintDismissOnEscape({ key: "Escape", tag: "BODY", helpOpen: false, dialogOpen: true })).toBe(false);
    expect(hintDismissOnEscape({ key: "Enter", tag: "BODY", helpOpen: false, dialogOpen: false })).toBe(false);
  });

  it("ignores programmatic camera moves", () => {
    expect(isUserMapGesture({})).toBe(false);
    expect(isUserMapGesture({ originalEvent: undefined })).toBe(false);
    expect(isUserMapGesture({ originalEvent: new Event("pointerdown") })).toBe(true);
  });

  it("sends hint_shown, hint_dismiss and quickpick_click with the region only", async () => {
    const { track } = await import("./analytics");
    trackHintShown();
    trackHintDismiss();
    trackQuickPick("barolo");
    expect(track).toHaveBeenNthCalledWith(1, "hint_shown");
    expect(track).toHaveBeenNthCalledWith(2, "hint_dismiss");
    expect(track).toHaveBeenNthCalledWith(3, "quickpick_click", { region: "barolo" });
    expect(analyticsParams({ region: "barolo", message: "Tap a region to explore its appellations in 3D" })).toEqual({ region: "barolo" });
  });

  it("translates the hint and chip names in English and Japanese", () => {
    setLocale("en");
    expect(translate("산지를 누르면 아펠라시옹을 3D로 살펴볼 수 있습니다")).toBe("Tap a region to explore its appellations in 3D");
    expect(translate("산지 안내 닫기")).toBe("Close region hint");
    expect(translate("인기 산지")).toBe("Popular regions");
    expect(quickPickRegions().map((region) => translate(region.name))).toEqual(["Bordeaux", "Burgundy", "Barolo", "Champagne"]);
    expect(regionPickLabel("보르도")).toBe("Open Bordeaux details");
    expect(regionPickLabel("바롤로")).not.toMatch(/[가-힣]/);
    setLocale("ja");
    expect(translate("산지를 누르면 아펠라시옹을 3D로 살펴볼 수 있습니다")).toBe("産地をタップすると、アペラシオンを3Dで探せます");
    expect(translate("산지 안내 닫기")).toBe("産地案内を閉じる");
    expect(quickPickRegions().map((region) => translate(region.name))).toEqual(["ボルドー", "ブルゴーニュ", "Barolo", "シャンパーニュ"]);
    expect(regionPickLabel("상파뉴")).toBe("シャンパーニュの詳細を開く");
    expect(regionPickLabel("부르고뉴")).not.toMatch(/[가-힣]/);
  });
});
