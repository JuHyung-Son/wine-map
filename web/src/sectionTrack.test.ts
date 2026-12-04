import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("./analytics", () => ({ track: vi.fn() }));
import { track } from "./analytics";
import { SECTION_NAMES, trackSectionOpen } from "./sectionTrack";

const toggle = (open: boolean) => ({ currentTarget: { open } }) as never;

describe("trackSectionOpen", () => {
  beforeEach(() => vi.mocked(track).mockClear());
  it("reports a section only when it opens", async () => {
    const handler = trackSectionOpen("priorat_sources");
    handler(toggle(false));
    await vi.dynamicImportSettled();
    expect(track).not.toHaveBeenCalled();
    handler(toggle(true));
    await vi.dynamicImportSettled();
    expect(track).toHaveBeenCalledExactlyOnceWith("content_section_open", { section: "priorat_sources" });
  });
  it("keeps section names unique snake_case values that fit the GA parameter limit", () => {
    expect(new Set(SECTION_NAMES).size).toBe(SECTION_NAMES.length);
    for (const name of SECTION_NAMES) expect(name).toMatch(/^[a-z][a-z_]{1,39}$/);
  });
});
