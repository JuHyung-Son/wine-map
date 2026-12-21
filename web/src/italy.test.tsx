import { afterEach, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ItalyGuide, OriginClassification } from "./components/ItalyGuide";
import { ITALY_ORIGIN_EXAMPLES } from "./italy";
import { setLocale, translate } from "./locale";
import { REGION_LIST } from "./regions";
import { MAX_BOUNDS } from "./map/style";
import { regionalBackgrounds } from "./map/regionBoundaryLayers";
import { RegionInfoPanel } from "./components/RegionInfoPanel";
import { readScene, sceneURL, type Scene } from "./scenes";
import { DEFAULT_LAYERS } from "./map/extraLayers";

afterEach(() => setLocale("ko"));

describe("Italian origin classifications", () => {
  it("renders legal designation, geography and wine terms as separate fields", () => {
    for (const example of ITALY_ORIGIN_EXAMPLES) {
      const html = renderToStaticMarkup(<OriginClassification example={example} />);
      expect(html).toContain(`<dt>원산지 분류</dt><dd><strong>${example.designation}</strong>`);
      expect(html).toContain(`<dt>지리 구분</dt><dd><strong>${example.geography.term}</strong>`);
      expect(html).toContain(`<dt>와인별 규정</dt><dd><strong>${example.wine.terms.join(" · ")}</strong>`);
      for (const source of example.sources) expect(html).toContain(source.url);
    }
  });

  it("keeps type and applicability restrictions instead of a universal rank", () => {
    const chianti = ITALY_ORIGIN_EXAMPLES.find(e => e.name === "Chianti Classico")!;
    expect(chianti.geography.description).toContain("Gran Selezione");
    expect(chianti.geography.description).toContain("경과 규정");
    const etna = ITALY_ORIGIN_EXAMPLES.find(e => e.name === "Etna")!;
    expect(etna.designation).toBe("DOC");
    expect(etna.wine.terms).toEqual(["Rosso Riserva", "Bianco Superiore"]);
    expect(etna.wine.description).toContain("Milo");
  });

  it("groups DOCG and DOC within DOP and IGT within IGP, without implying map coverage", () => {
    const html = renderToStaticMarkup(<ItalyGuide />);
    expect(html).toContain('<dt>DOP / PDO</dt><dd><strong>DOCG · DOC</strong>');
    expect(html).toContain('<dt>IGP / PGI</dt><dd><strong>IGT</strong>');
    expect(html).toContain("경계는 확인한 구역만 표시하며");
  });

  it("translates every example description, including those outside the default selection", () => {
    setLocale("en");
    for (const example of ITALY_ORIGIN_EXAMPLES) {
      expect(translate(example.geography.description)).not.toMatch(/[가-힣]/);
      expect(translate(example.wine.description)).not.toMatch(/[가-힣]/);
      expect(renderToStaticMarkup(<OriginClassification example={example} />)).not.toMatch(/[가-힣]/);
    }
    expect(renderToStaticMarkup(<ItalyGuide />)).not.toMatch(/[가-힣]/);
  });
});

describe("Italian map exploration", () => {
  const regions = REGION_LIST.filter(r => r.originClassification?.country === "IT");
  it("registers all four destinations without inventing appellation polygons or grades", () => {
    expect(regions.map(r => r.id)).toEqual(["barolo", "barbaresco", "chianti-classico", "etna"]);
    for (const r of regions) {
      if(r.id==="chianti-classico") {
       expect(r.boundary?.url).toBe("/data/chianti-classico-boundary.geojson");
       expect(r.geographicalBoundaries?.legend.items).toHaveLength(1);
      } else {
       if(r.id==="etna")expect(r.boundary).toMatchObject({approx:true,maxzoom:11});
       else expect(r.boundary?.url).toBe(`/data/${r.id}-boundary.geojson`);
       if(r.id==="etna"){expect(r.legendLayers).toEqual(["etna-boundary-fill","etna-boundary-outline"]);expect(r.areaLegend.items).toEqual([["#e8bf69","≈ Etna DOC · 개요"]]);}
       else {expect(r.municipalBoundary?.url).toBe(`/data/${r.id}-municipalities.geojson`);expect(r.municipalBoundary?.legend?.note).toContain("전체 DOCG·MGA");}
      }
      expect(r.appellationKind).toBe("none");
      expect(r.terrain.view3d).toBe(true);
      expect(r.elevation?.encoding).toBe("terrarium");
      expect(r.elevation?.tiles).toBe("/tiles/italy-terrain/{z}/{x}/{y}");
      expect(r.elevation?.maxzoom).toBe(14);
      expect(r.elevation?.attribution).toContain("TINITALY 1.1");
      expect(r.elevation?.note).toContain("Mapzen");
      expect(r.terrain.analysis).toBe(false);
      expect(r.terrain.profile).toBe(false);
      const [w,s,e,n] = r.box;
      expect(w).toBeGreaterThan(MAX_BOUNDS[0]); expect(s).toBeGreaterThan(MAX_BOUNDS[1]);
      expect(e).toBeLessThan(MAX_BOUNDS[2]); expect(n).toBeLessThan(MAX_BOUNDS[3]);
      const [x,y] = r.overviewLabels![0].center;
      expect(x).toBeGreaterThan(w); expect(x).toBeLessThan(e);
      expect(y).toBeGreaterThan(s); expect(y).toBeLessThan(n);
    }
  });
  it("shares one attributed plan source independent of navigation selection", () => {
    const plan = regionalBackgrounds(regions,"plan");
    expect(Object.keys(plan.sources)).toEqual(["italy-plan"]);
    expect(plan.layers).toEqual([{id:"italy-plan", type:"raster", source:"italy-plan"}]);
    expect(plan.sources["italy-plan"]).toMatchObject({
      type:"raster", tiles:["/ign/maps/italy-plan/{z}/{x}/{y}"], maxzoom:19,
      attribution:expect.stringContaining("https://www.openstreetmap.org/copyright"),
    });
  });
  it("renders the same independent fields and data limitations in the map panel in both languages", () => {
    for (const lang of ["ko", "en"] as const) {
      setLocale(lang);
      for (const config of regions) {
        expect(config.areaLabel).toBe("산지·지리 구역");
        expect(config.areaHint).toBe("");
        const html = renderToStaticMarkup(<RegionInfoPanel config={config} collapsed={false} onClose={()=>{}} onToggle={()=>{}} />);
        expect(html).toContain(config.originClassification!.designation);
        expect(html).toContain(config.originClassification!.geography.term);
        expect(html).toContain(translate(config.areaLegend.note!));
        if (config.originClassification?.boundary?.note) expect(html).toContain(translate(config.originClassification.boundary.note));
        if (lang === "en") expect(html).not.toMatch(/[가-힣]/);
      }
    }
  });
  it("round trips region selections through the existing scene contract", () => {
    for (const r of regions) {
      const scene:Scene = {region:r.id, camera:{center:r.overviewLabels![0].center,zoom:11,pitch:0,bearing:0},
        basemap:"plan",analysis:"none",terrain:false,lang:"en",layers:DEFAULT_LAYERS};
      expect(readScene(new URL(sceneURL("https://winegis.com",scene)).search)).toEqual(scene);
    }
  });
});
