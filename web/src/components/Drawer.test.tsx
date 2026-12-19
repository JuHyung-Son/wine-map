import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { REGIONS, REGION_LIST, type RegionId } from "../regions";
import { LISTED_REGION_GUIDES, guidePath } from "../pages/regionGuides";
import { DrawerRegions } from "./DrawerRegions";
import { countries } from "./drawerCountries";
import { Footer } from "./Footer";
import { LibraryContext, LibrarySection, useLibrary } from "./Library";
import { useScenes } from "./Scenes";

const noop = () => {};
function navigation(id: RegionId, groups = [{ label: "AOC", entries: [{ id: "a", label: "Test appellation" }] }]) {
  return renderToStaticMarkup(
    <DrawerRegions cfg={REGIONS[id]} groups={groups} communes={[]} onRegion={noop} onStats={noop}
      onPick={noop} onFeature={noop} onDistrict={noop} onCommune={noop}>
      Village tree
    </DrawerRegions>
  );
}

function LibraryFixture({ recent }: { recent: boolean }) {
  const library = useLibrary();
  const scenes = useScenes();
  const data = recent ? { ...library.data, recent: [{ kind: "climat" as const, id: "1", name: "Musigny" }] } : library.data;
  return <LibraryContext.Provider value={{ ...library, data, link: () => "" }}>
    <LibrarySection tab="recent" scenes={scenes} onTab={noop} onOpen={noop} onFilm={noop} onSceneOpen={noop} />
  </LibraryContext.Provider>;
}

describe("drawer navigation", () => {
  it("groups all regions once in country order", () => {
    expect(countries.map(c => c.regions.length)).toEqual([14, 4, 4, 3, 1]);
    expect(new Set(countries.flatMap(c => c.regions))).toEqual(new Set(REGION_LIST));
  });

  it("keeps the tree and village statistics exclusive to Burgundy", () => {
    for (const region of REGION_LIST) {
      const html = navigation(region.id);
      expect(html.includes("마을별 통계"), region.id).toBe(region.id === "burgundy");
      expect(html.includes("Village tree"), region.id).toBe(region.id === "burgundy");
      expect(html.includes("Test appellation"), region.id).toBe(["bx", "rh", "fr", "ava", "priorat"].includes(region.appellationKind));
    }
  });

  it("uses local units, districts or the information panel instead of unrelated appellations", () => {
    expect(navigation("barolo")).toContain("MGA");
    expect(navigation("champagne")).toContain("코뮌으로 이동");
    expect(navigation("rioja")).toContain("Ábalos");
    expect(navigation("ribera")).toContain("Adrada de Haza");
    expect(navigation("galicia")).toContain("Subzona");
    expect(navigation("great-southern")).toContain("Subregion");
    expect(navigation("bordeaux", [])).toContain("산지 정보");
  });

  it("collapses an empty library but expands for recent visits", () => {
    expect(renderToStaticMarkup(<LibraryFixture recent={false} />)).toContain('<details class="library">');
    expect(renderToStaticMarkup(<LibraryFixture recent />)).toContain('<details class="library" open="">');
  });

  it("renders every guide inside the closed disclosure only in compact mode", () => {
    const compact = renderToStaticMarkup(<Footer compact />);
    const guides = compact.match(/<details class="drawer-guides">([\s\S]*?)<\/details>/)?.[1];
    expect(guides?.match(/<a /g)).toHaveLength(26);
    const page = renderToStaticMarkup(<Footer />);
    expect(page).not.toContain("<details");
    for (const guide of LISTED_REGION_GUIDES) {
      const href = 'href="' + guidePath("ko", guide.slug) + '"';
      expect(guides).toContain(href);
      expect(page).toContain(href);
    }
  });
});
