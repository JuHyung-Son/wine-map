import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import featureMap from "../docs/feature-map.json";
import { CHECKS } from "./scripts/verify.mjs";
import { setLocale, translate } from "./src/locale";
import { INFO_PATHS, LISTED_REGION_GUIDES, SITEMAP_GUIDE_PATHS, findInfoPage } from "./src/pages/regionGuides";
import { SITEMAP_PATHS } from "./seo";
import { REGIONS } from "./src/regions";

const markdown = readFileSync(new URL("../docs/feature-map.md", import.meta.url), "utf8");
const server = readFileSync(new URL("../internal/server/server.go", import.meta.url), "utf8");
const main = readFileSync(new URL("./src/main.tsx", import.meta.url), "utf8");

const H1: Record<string, string> = {
  guide: "사용 가이드",
  about: "땅을 보면 와인이 보입니다",
  privacy: "개인정보처리방침",
  terms: "이용약관",
  refund: "환불 정책",
  contact: "문의",
  releases: "업데이트 내역",
};

describe("feature map", () => {
  it("names a verifier check for every feature and mentions it in the doc", () => {
    expect(new Set(featureMap.features.map((feature) => feature.id)).size).toBe(featureMap.features.length);
    for (const feature of featureMap.features) {
      expect(CHECKS, feature.id).toContain(feature.check);
      expect(markdown, feature.id).toContain(`\`${feature.id}\``);
    }
  });

  it("matches every region id, English name and camera box", () => {
    const mapped = new Map(featureMap.regions.map((region) => [region.id, region]));
    expect([...mapped.keys()].sort()).toEqual(Object.keys(REGIONS).sort());
    setLocale("en", false);
    for (const [id, config] of Object.entries(REGIONS)) {
      const region = mapped.get(id);
      expect(region, id).toBeDefined();
      expect(region!.label_en, id).toBe(translate(config.name));
      expect(region!.box, id).toEqual([...config.box]);
      expect(markdown, id).toContain(`\`${id}\``);
    }
  });

  it("points each region at its listed guide and lists no duplicate slugs", () => {
    const slugs = LISTED_REGION_GUIDES.map((guide) => guide.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const byRegion = new Map<string, string>();
    for (const guide of LISTED_REGION_GUIDES) {
      expect(byRegion.has(guide.region), guide.region).toBe(false);
      byRegion.set(guide.region, guide.slug);
    }
    for (const region of featureMap.regions) {
      expect(byRegion.get(region.id), region.id).toBe(region.guide_slug);
      expect(markdown).toContain(`\`/en/regions/${region.guide_slug}\``);
    }
  });

  it("covers every sitemap path and every info page", () => {
    const known = new Set(["INFO_PATHS", "SITEMAP_GUIDE_PATHS"]);
    const covered = new Set<string>();
    for (const item of featureMap.covers) {
      if ("source" in item && item.source) {
        expect(known.has(item.source), item.source).toBe(true);
        const paths = item.source === "INFO_PATHS" ? INFO_PATHS : SITEMAP_GUIDE_PATHS;
        for (const path of paths) covered.add(path);
      }
      for (const path of "paths" in item && item.paths ? item.paths : []) {
        if (!path.startsWith("/api/")) covered.add(path);
      }
    }
    const missing = SITEMAP_PATHS.filter((path) => !covered.has(path));
    const extra = [...covered].filter((path) => !SITEMAP_PATHS.includes(path));
    expect(missing, "sitemap paths missing from the feature map").toEqual([]);
    expect(extra, "feature map paths that are not in the sitemap").toEqual([]);
    expect(featureMap.pages.map((page) => page.path).sort()).toEqual([...INFO_PATHS].sort());
    for (const page of featureMap.pages) {
      const info = findInfoPage(page.path);
      expect(info, page.path).not.toBeNull();
      setLocale(info!.lang, false);
      expect(page.h1, page.path).toBe(translate(H1[info!.id]));
      expect(markdown).toContain(`\`${page.path}\``);
    }
    for (const sample of featureMap.samples) {
      expect(SITEMAP_GUIDE_PATHS, sample.path).toContain(sample.path);
      expect(markdown).toContain(`\`${sample.path}\``);
    }
  });

  it("still has the version route and the shared-map route the map names", () => {
    expect(server).toContain('mux.HandleFunc("GET /api/version"');
    const share = featureMap.features.find((feature) => feature.id === "share");
    expect(share?.source_contains).toBeTruthy();
    expect(main).toContain(share!.source_contains);
    expect(markdown).toContain("`/api/version`");
    expect(markdown).toContain("`/s/{id}`");
  });
});
