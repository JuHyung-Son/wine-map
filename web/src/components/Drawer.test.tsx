import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { REGIONS, REGION_LIST, type RegionId } from "../regions";
import { LISTED_REGION_GUIDES, guidePath } from "../pages/regionGuides";
import { DrawerRegions } from "./DrawerRegions";
import { drawerTree, filterBranches, type TreeProps } from "./drawerTree";
import { countries } from "./drawerCountries";
import { Footer } from "./Footer";
import { LibraryContext, LibrarySection, useLibrary } from "./Library";
import { useScenes } from "./Scenes";

const noop = () => {};
function navigation(id: RegionId, groups = [{ label: "AOC", entries: [{ id: "a", label: "Test appellation" }] }]) {
  return renderToStaticMarkup(
    <DrawerRegions cfg={REGIONS[id]} groups={groups} entries={[]} communes={[]} onRegion={noop} onStats={noop}
      onPick={noop} onFeature={noop} onDistrict={noop} onCommune={noop}>
      Village tree
    </DrawerRegions>
  );
}

function LibraryFixture({ recent, initiallyCollapsed }: { recent: boolean; initiallyCollapsed?: boolean }) {
  const library = useLibrary();
  const scenes = useScenes();
  const data = recent ? { ...library.data, recent: [{ kind: "climat" as const, id: "1", name: "Musigny" }] } : library.data;
  return <LibraryContext.Provider value={{ ...library, data, link: () => "" }}>
    <LibrarySection initiallyCollapsed={initiallyCollapsed} tab="recent" scenes={scenes} onTab={noop} onOpen={noop} onFilm={noop} onSceneOpen={noop} />
  </LibraryContext.Provider>;
}

describe("drawer navigation", () => {
  it("groups all regions once in country order", () => {
    expect(countries.map(c => c.regions.length)).toEqual([14, 12, 4, 5, 7, 4, 8, 3, 3, 4, 8, 4]);
    expect(new Set(countries.flatMap(c => c.regions))).toEqual(new Set(REGION_LIST));
  });

  it("pads the supported regions on all sides without including distant countries", () => {
    expect(countries.map(c => c.code)).toEqual(["FR", "IT", "ES", "PT", "DE", "AT", "US", "CL", "AR", "ZA", "AU", "NZ"]);
    for (const { regions, box: [w,s,e,n] } of countries) {
      for (const { box } of regions) {
        expect(w).toBeLessThan(box[0]);
        expect(s).toBeLessThan(box[1]);
        expect(e).toBeGreaterThan(box[2]);
        expect(n).toBeGreaterThan(box[3]);
      }
      // The United States spans both coasts since the national AVA layer.
      expect(e-w).toBeLessThan(regions.some(r => r.catchAll) ? 65 : 45);
      expect(n-s).toBeLessThan(regions.some(r => r.catchAll) ? 30 : 15);
    }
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
    expect(navigation("champagne")).toContain("몽타뉴 드 랭스");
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

  it("keeps the mobile region shortcut above recent visits by starting with the library closed", () => {
    expect(renderToStaticMarkup(<LibraryFixture recent initiallyCollapsed />)).toContain('<details class="library">');
  });

  it("renders every guide inside the closed disclosure only in compact mode", () => {
    const compact = renderToStaticMarkup(<Footer compact />);
    const guides = compact.match(/<details class="drawer-guides">([\s\S]*?)<\/details>/)?.[1];
    expect(guides?.match(/<a /g)).toHaveLength(63);
    const page = renderToStaticMarkup(<Footer />);
    for (const footer of [compact, page]) expect(footer).toContain('href="/business" lang="en">For business</a>');
    expect(page).not.toContain("<details");
    for (const guide of LISTED_REGION_GUIDES) {
      const href = 'href="' + guidePath("ko", guide.slug) + '"';
      expect(guides).toContain(href);
      expect(page).toContain(href);
    }
  });
});

describe("current region search", () => {
  function tree(id: RegionId, overrides: Partial<TreeProps> = {}) {
    return drawerTree({
      cfg: REGIONS[id], groups: [], entries: [], communes: [],
      onPick: noop, onFeature: noop, onDistrict: noop, onCommune: noop, ...overrides,
    }, "en");
  }

  it("searches climats, village names and aliases even without a village entry", () => {
    const onPick = vi.fn();
    const branches = tree("burgundy", { onPick, entries: [
      { id: "a", name: "Les Suchots", climat: "Les Suchots", village: "Vosne-Romanée", official: "Vosne-Romanée Premier Cru Les Suchots", aliases: ["레 쉬쇼"] },
      { id: "b", name: "Musigny", village: "Chambolle-Musigny", official: "Musigny", ko: "뮈지니" },
    ] });
    for (const query of ["쉬쇼", "vosne romanee", "SUCHOTS"]) {
      expect(filterBranches(branches, query)[0].rows.map(r => r.id)).toEqual(["a"]);
    }
    filterBranches(branches, "뮈지니")[0].rows[0].pick();
    expect(onPick).toHaveBeenCalledWith("b");
    expect(filterBranches(branches, "missing")).toEqual([]);
    expect(filterBranches(branches, "")).toEqual(branches);
  });

  it("uses only verified district membership and keeps unavailable communes disabled", () => {
    const onDistrict = vi.fn(), onCommune = vi.fn();
    const branches = tree("champagne", { onDistrict, onCommune, communes: [
      { id: "51029", name: "AVIZE", status: "ready", plan_status: "" },
      { id: "unknown", name: "UNKNOWN", status: "unavailable", plan_status: "" },
      { id: "51063", name: "MERGED", status: "ready", plan_status: "" },
    ] });
    const [district] = filterBranches(branches, "COTE DES BLANCS");
    expect(district.rows.map(row => row.id)).toEqual(["blancs", "51029"]);
    district.rows[0].pick();
    expect(onDistrict).toHaveBeenCalledWith("blancs");
    const [commune] = filterBranches(branches, "아비즈")[0].rows;
    expect(commune.label).toBe("Avize");
    commune.pick();
    expect(onCommune).toHaveBeenCalledWith("51029");
    expect(filterBranches(branches, "unknown")[0].rows[0].disabled).toBe(true);
    expect(filterBranches(branches, "merged")).toEqual([]);
  });

  it.each([
    ["mclaren-vale", "McLaren Vale"],
    ["margaret-river", "Margaret River"],
    ["yarra-valley", "Yarra Valley"],
    ["tasmania", "Tasmania"],
  ] as const)("opens %s itself when there are no registered subregions", (id, name) => {
    const onFeature = vi.fn();
    const [branch] = tree(id, { onFeature });
    expect(branch.rows.map(row => row.label)).toEqual([name]);
    branch.rows[0].pick();
    expect(onFeature).toHaveBeenCalledWith("origin", id);
  });

  it.each([
    ["barolo", "MGA", "Arborina"],
    ["barbaresco", "MGA", "Asili"],
    ["chianti-classico", "UGA", "Lamole"],
    ["etna", "Contrada", "Cottanera"],
    ["galicia", "Subzona", "Val do Salnés"],
    ["barossa", "Subregion", "Barossa Valley"],
    ["adelaide-hills", "Subregion", "Lenswood"],
    ["hunter", "Subregion", "Pokolbin"],
    ["great-southern", "Subregion", "Denmark"],
  ] as const)("routes %s units to their map feature", (id, term, name) => {
    const onFeature = vi.fn();
    const [branch] = filterBranches(tree(id, { onFeature }), name);
    expect(branch.title).toContain(term);
    const row = branch.rows.find(row => row.label === name)!;
    row.pick();
    expect(onFeature).toHaveBeenCalledWith("origin-unit", row.id);
  });

  it("keeps all five Great Southern subregions isolated from other regions", () => {
    expect(tree("great-southern").flatMap(b => b.rows.map(r => r.label)).sort()).toEqual([
      "Albany", "Denmark", "Frankland River", "Mount Barker", "Porongurup",
    ]);
    expect(filterBranches(tree("barolo"), "Denmark")).toEqual([]);
  });

  it.each([["rioja", "AbAlos", "Ábalos"], ["ribera", "Sinovas", "Aranda de Duero"]] as const)(
    "routes %s municipality names and settlement aliases to the municipality", (id, query, municipality) => {
      const onFeature = vi.fn();
      const [result] = filterBranches(tree(id, { onFeature }), query);
      expect(result.rows.map(row => row.label)).toEqual([municipality]);
      result.rows[0].pick();
      expect(onFeature).toHaveBeenCalledWith("municipality", JSON.stringify([id, municipality]));
    },
  );

  it("finds appellations by their original or Korean name regardless of display language", () => {
    const groups = [{ label: "AOC", entries: [
      { id: "a", label: "생테밀리옹", name: "Saint-Émilion", ko: "생테밀리옹" },
      { id: "b", label: "Pauillac", name: "Pauillac", ko: "포이약" },
    ] }];
    const branches = tree("bordeaux", { groups });
    expect(filterBranches(branches, "saint emilion")[0].rows.map(r => r.id)).toEqual(["a"]);
    expect(filterBranches(branches, "포이약")[0].rows.map(r => r.id)).toEqual(["b"]);
  });

  it("selects Priorat villages by the supplied level and entry ID", () => {
    const onPick = vi.fn();
    const branches = tree("priorat", { onPick, groups: [
      { label: "Vi de Vila", entries: [{ id: "priorat-village-4", label: "Gratallops" }] },
    ] });
    const [result] = filterBranches(branches, "grata");
    expect(result.title).toBe("Vi de Vila");
    result.rows[0].pick();
    expect(onPick).toHaveBeenCalledWith("priorat-village-4");
  });
});
