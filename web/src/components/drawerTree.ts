import type { Entry } from "../api";
import type { ChampagneCommune } from "../champagne";
import { communeDistrict, communeName, communeUnavailableLabel, districts, mergedCommune, villages } from "../champagneGuide";
import { translate, type Locale } from "../locale";
import type { FeatureKind } from "../map/MapView";
import { ORIGIN_CATALOG } from "../origins";
import type { RegionConfig } from "../regions";

export interface TreeProps {
  cfg: RegionConfig;
  groups: { label: string; entries: { id: string; label: string; name?: string; ko?: string }[] }[];
  entries: Pick<Entry, "id" | "name" | "ko" | "climat" | "village" | "official" | "aliases">[];
  communes: ChampagneCommune[];
  onPick: (id: string) => void;
  onFeature: (kind: FeatureKind, id: string) => void;
  onDistrict: (id: string) => void;
  onCommune: (id: string) => void;
}

interface Row {
  id: string;
  label: string;
  aliases?: (string | undefined)[];
  note?: string;
  disabled?: boolean;
  pick: () => void;
}

interface Branch {
  title: string;
  aliases?: string[];
  rows: Row[];
}

function fold(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\p{M}\s'’.-]/gu, "");
}

export function filterBranches(branches: Branch[], query: string) {
  const needle = fold(query);
  if (!needle) return branches;
  const matches = (s?: string) => !!s && fold(s).includes(needle);
  return branches.flatMap(branch => {
    if (matches(branch.title) || branch.aliases?.some(matches)) return [branch];
    const rows = branch.rows.filter(row => matches(row.label) || row.aliases?.some(matches));
    return rows.length ? [{ ...branch, rows }] : [];
  });
}

export function drawerTree({ cfg, groups, entries, communes, onPick, onFeature, onDistrict, onCommune }: TreeProps, locale: Locale): Branch[] {
  if (cfg.villageTree) return [{
    title: "",
    rows: entries.map(e => ({
      id: e.id, label: e.name, note: locale === "ko" ? e.ko : undefined,
      aliases: [e.ko, e.climat, e.village, e.official, ...(e.aliases ?? [])],
      pick: () => onPick(e.id),
    })),
  }];

  if (cfg.parcelExplorer) {
    const branches = new Map<string, Branch>();
    for (const d of districts) {
      const title = locale === "ko" ? d.ko : d.name;
      branches.set(d.id, { title, aliases: [d.ko, d.name], rows: [
        { id: d.id, label: translate("주요 지역으로 이동"), pick: () => onDistrict(d.id) },
      ] });
    }
    // Keep communes without sourced district membership reachable, but unassigned.
    const other: Branch = { title: translate("소속 구역 미확인"), rows: [] };
    for (const c of communes) {
      if (mergedCommune(c.id)) continue;
      const district = communeDistrict(c.id);
      const branch = district ? branches.get(district.id)! : other;
      branch.rows.push({
        id: c.id, label: communeName(c.name), aliases: [villages[c.id]?.ko],
        disabled: c.status !== "ready",
        note: c.status !== "ready" ? translate(communeUnavailableLabel(c.id)) : undefined,
        pick: () => onCommune(c.id),
      });
    }
    return other.rows.length ? [...branches.values(), other] : [...branches.values()];
  }

  if (cfg.chips.includes("appellations")) return groups.map(g => ({
    title: translate(g.label), aliases: [g.label],
    rows: g.entries.map(e => ({ id: e.id, label: e.label, aliases: [e.name, e.ko], pick: () => onPick(e.id) })),
  }));

  if (cfg.originInfo && "units" in cfg.originInfo) {
    const provinces = new Map<string, Map<string, string[]>>();
    for (const { province, municipality, name } of cfg.originInfo.units) {
      if (!provinces.has(province)) provinces.set(province, new Map());
      const names = provinces.get(province)!;
      if (!names.has(municipality)) names.set(municipality, []);
      names.get(municipality)!.push(name);
    }
    return Array.from(provinces, ([title, names]) => ({
      title, rows: Array.from(names, ([label, aliases]) => ({
        id: label, label, aliases, pick: () => onFeature("municipality", JSON.stringify([cfg.id, label])),
      })),
    }));
  }

  const branches = new Map<string, Branch>();
  for (const origin of ORIGIN_CATALOG.origins) {
    if (origin.region_id !== cfg.id || (!cfg.boundary?.byOrigin && origin.id !== cfg.originClassification?.id)) continue;
    const units = ORIGIN_CATALOG.units.filter(u => u.origin_id === origin.id);
    if (cfg.boundary?.byOrigin || origin.units_status === "none_registered") {
      const title = units.length ? origin.name + " · " + origin.geography.term : origin.name;
      branches.set(origin.id, { title, rows: [
        { id: origin.id, label: origin.name, pick: () => onFeature("origin", origin.id) },
      ] });
    }
    for (const u of units) {
      // Registered Vigne are listed apart from the units the origin's rules define.
      const other = !origin.geography.term.split(" / ").includes(u.kind);
      const key = u.municipality ?? (other ? `${origin.id}:${u.kind}` : origin.id);
      if (!branches.has(key)) {
        const title = u.municipality ? u.municipality + " · " + u.kind : other ? origin.name + " · " + u.kind : origin.geography.term;
        branches.set(key, { title, rows: [] });
      }
      branches.get(key)!.rows.push({
        id: u.id, label: u.name, pick: () => onFeature("origin-unit", u.id),
        note: !u.boundary?.bbox && !u.context_boundary?.bbox ? translate("경계 미제공") : undefined,
      });
    }
  }
  return [...branches.values()];
}
