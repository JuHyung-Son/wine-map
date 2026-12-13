import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("reels shortcut bundle", () => {
  it("loads beside the map chunk and does not import the map", () => {
    const app = readFileSync(new URL("./src/App.tsx", import.meta.url), "utf8");
    const shortcut = readFileSync(new URL("./src/components/ReelsShortcut.tsx", import.meta.url), "utf8");
    const map = readFileSync(new URL("./src/map/MapView.tsx", import.meta.url), "utf8");
    expect(app).toContain('import("./components/ReelsShortcut")');
    expect(app).toContain("showReelsShortcut");
    expect(shortcut).not.toMatch(/maplibre|MapView/);
    expect(map).not.toContain("ReelsShortcut");
  });
});
