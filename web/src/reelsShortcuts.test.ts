import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsParams } from "./analytics";
import { setLocale, translate } from "./locale";
import { dismissReelsShortcut, reelsShortcutDismissed, reelsShortcutLinks, showReelsShortcut, trackReelsShortcut, type ReelsShortcutInput } from "./reelsShortcuts";

vi.mock("./analytics", async () => {
  const actual = await vi.importActual<typeof import("./analytics")>("./analytics");
  return { ...actual, track: vi.fn() };
});

afterEach(() => {
  setLocale("ko");
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("reels shortcut config", () => {
  it("links the recent Reels to region pages that exist, in every language", () => {
    expect(reelsShortcutLinks("en").map((item) => [item.region, item.href])).toEqual([
      ["rhone", "/en/regions/rhone"],
      ["languedoc", "/en/regions/languedoc"],
      ["bordeaux", "/en/regions/bordeaux"],
      ["burgundy", "/en/regions/burgundy"],
    ]);
    expect(reelsShortcutLinks("ko").map((item) => item.href)).toEqual([
      "/ko/regions/rhone",
      "/ko/regions/languedoc",
      "/ko/regions/bordeaux",
      "/ko/regions/burgundy",
    ]);
    expect(reelsShortcutLinks("ja").map((item) => item.href)).toEqual([
      "/ja/regions/rhone",
      "/ja/regions/languedoc",
      "/ja/regions/bordeaux",
      "/ja/regions/burgundy",
    ]);
    setLocale("en");
    expect(reelsShortcutLinks("en").map((item) => translate(item.label))).toEqual([
      "Rhône · Côtes du Rhône Villages",
      "Sud de France · Languedoc",
      "Bordeaux",
      "Burgundy · Mâcon",
    ]);
    setLocale("ja");
    expect(reelsShortcutLinks("ja").map((item) => translate(item.label))).toEqual([
      "ローヌ · コート・デュ・ローヌ・ヴィラージュ",
      "シュド・ド・フランス · ラングドック",
      "ボルドー",
      "ブルゴーニュ · マコン",
    ]);
    for (const label of reelsShortcutLinks("ja").map((item) => translate(item.label))) expect(label).not.toMatch(/[가-힣]/);
  });

  it("drops unknown regions, blank labels and guides that are not in that region", () => {
    const items: ReelsShortcutInput[] = [
      { region: "rhone", guide: "rhone", label: "론" },
      { region: "atlantis", guide: "atlantis", label: "없는 산지" },
      { region: "bordeaux", guide: "burgundy", label: "보르도" },
      { region: "languedoc", label: "   " },
      { region: "champagne", label: "상파뉴" },
      { region: "burgundy", guide: "montrachet", label: "몽라셰" },
    ];
    expect(reelsShortcutLinks("en", items)).toEqual([
      { region: "rhone", label: "론", href: "/en/regions/rhone" },
      { region: "champagne", label: "상파뉴", href: "/en/regions/champagne" },
      { region: "burgundy", label: "몽라셰", href: "/en/regions/montrachet" },
    ]);
  });

  it("shows on the home URL, including campaign parameters, and not once a region or share is already open", () => {
    const home = { pathname: "/", search: "?utm_source=instagram&utm_medium=social&lang=en", dismissed: false };
    expect(showReelsShortcut(home)).toBe(true);
    expect(showReelsShortcut({ ...home, search: "?guide=1&utm_campaign=reel-rhone" })).toBe(true);
    expect(showReelsShortcut({ ...home, pathname: "/en/regions/rhone" })).toBe(false);
    expect(showReelsShortcut({ ...home, pathname: "/ko/regions/languedoc/" })).toBe(false);
    expect(showReelsShortcut({ ...home, search: "?region=bordeaux&lang=en" })).toBe(false);
    expect(showReelsShortcut({ ...home, search: "?focus=macon&lang=en" })).toBe(false);
    expect(showReelsShortcut({ ...home, search: "?scene=abc" })).toBe(false);
    expect(showReelsShortcut({ ...home, search: "?kind=climat&id=montrachet" })).toBe(false);
    expect(showReelsShortcut({ ...home, pathname: "/s/abcdefghijklmnop" })).toBe(false);
    expect(showReelsShortcut({ ...home, dismissed: true })).toBe(false);
    expect(showReelsShortcut({ ...home, incomingScene: true })).toBe(false);
  });

  it("remembers a dismissal in this browser and still closes when storage is blocked", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    });
    expect(reelsShortcutDismissed()).toBe(false);
    dismissReelsShortcut();
    expect(reelsShortcutDismissed()).toBe(true);
    expect(store.get("winegis.reelsShortcut")).toBe("off");
    vi.stubGlobal("localStorage", {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    });
    expect(reelsShortcutDismissed()).toBe(false);
    expect(() => dismissReelsShortcut()).not.toThrow();
  });

  it("sends only the region id when a shortcut is opened", async () => {
    const { track } = await import("./analytics");
    trackReelsShortcut("rhone");
    expect(track).toHaveBeenCalledExactlyOnceWith("reels_shortcut_click", { region: "rhone" });
    expect(analyticsParams({ region: "languedoc", reel: "https://instagram.com/reel/private", title: "private" })).toEqual({ region: "languedoc" });
  });
});
