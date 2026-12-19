import { useState, type ReactNode } from "react";
import type { ChampagneCommune } from "../champagne";
import { communeName, communeUnavailableLabel, districts, mergedCommune } from "../champagneGuide";
import { translate, useLocale } from "../locale";
import type { FeatureKind } from "../map/MapView";
import { ORIGIN_CATALOG } from "../origins";
import type { RegionConfig, RegionId } from "../regions";
import { countries } from "./drawerCountries";

interface Props {
  cfg: RegionConfig;
  groups: { label: string; entries: { id: string; label: string }[] }[];
  communes: ChampagneCommune[];
  children: ReactNode;
  onRegion: (id: RegionId) => void;
  onStats: () => void;
  onPick: (id: string) => void;
  onFeature: (kind: FeatureKind, id: string) => void;
  onDistrict: (id: string) => void;
  onCommune: (id: string) => void;
}

function Options({ title, children }: { title: string; children: ReactNode }) {
  return <section>
    <h3>{title}</h3>
    <div className="drawer-options">{children}</div>
  </section>;
}

function RegionContents({ cfg, groups, communes, children, onStats, onPick, onFeature, onDistrict, onCommune }: Props) {
  const locale = useLocale();
  if (cfg.villageTree) return <>
    <button className="drawer-action" onClick={onStats}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <path d="M2 16h14M4 13V8M8 13V4M12 13v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>{translate("마을별 통계")}
    </button>
    {children}
  </>;

  if (cfg.parcelExplorer) return <>
    <Options title={translate("주요 지역으로 이동")}>
      {districts.map(d => <button key={d.id} onClick={() => onDistrict(d.id)}>{locale === "ko" ? d.ko : d.name}</button>)}
    </Options>
    <Options title={translate("코뮌으로 이동")}>
      {communes.filter(c => !mergedCommune(c.id)).map(c =>
        <button key={c.id} disabled={c.status !== "ready"} onClick={() => onCommune(c.id)}>
          {communeName(c.name)}{c.status !== "ready" && " · " + translate(communeUnavailableLabel(c.id))}
        </button>)}
    </Options>
  </>;

  if (cfg.chips.includes("appellations") && groups.length) return groups.map(g =>
    <Options key={g.label} title={translate(g.label)}>
      {g.entries.map(e => <button key={e.id} onClick={() => onPick(e.id)}>{e.label}</button>)}
    </Options>);

  if (cfg.originInfo && "units" in cfg.originInfo) {
    const provinces = new Map<string, Set<string>>();
    for (const { province, municipality } of cfg.originInfo.units) {
      if (!provinces.has(province)) provinces.set(province, new Set());
      provinces.get(province)!.add(municipality);
    }
    if (provinces.size) return Array.from(provinces, ([province, names]) =>
      <Options key={province} title={province}>
        {Array.from(names, name =>
          <button key={name} onClick={() => onFeature("municipality", JSON.stringify([cfg.id, name]))}>{name}</button>)}
      </Options>);
  }

  const origins = ORIGIN_CATALOG.origins.filter(o => o.region_id === cfg.id && (cfg.boundary?.byOrigin || o.id === cfg.originClassification?.id));
  const units = ORIGIN_CATALOG.units.filter(u => origins.some(o => o.id === u.origin_id));
  if (units.length || (cfg.boundary?.byOrigin && origins.length)) return <>
    {cfg.boundary?.byOrigin && <Options title={translate("지역")}>
      {origins.map(o => <button key={o.id} onClick={() => onFeature("origin", o.id)}>{o.name}</button>)}
    </Options>}
    {origins.map(o => {
      const entries = units.filter(u => u.origin_id === o.id);
      if (!entries.length) return null;
      return <Options key={o.id} title={cfg.boundary?.byOrigin ? o.name + " · " + o.geography.term : o.geography.term}>
        {entries.map(u => <button key={u.id} onClick={() => onFeature("origin-unit", u.id)}>
          {u.name}{u.municipality && <small> · {u.municipality}</small>}
          {!u.boundary?.bbox && !u.context_boundary?.bbox && <small> · {translate("경계 미제공")}</small>}
        </button>)}
      </Options>;
    })}
  </>;

  return <button className="drawer-action" onClick={() => onFeature("region", cfg.id)}>{translate("산지 정보")}</button>;
}

export function DrawerRegions(props: Props) {
  useLocale();
  const [all, setAll] = useState(false);
  return <nav className="drawer-regions" aria-label={translate("지역 탐색")}>
    {all ? <>
      <h2>{translate("모든 산지")}</h2>
      {countries.map(country => <Options key={country.label} title={translate(country.label)}>
        {country.regions.map(r => <button key={r.id} aria-current={r.id === props.cfg.id} onClick={event => {
          event.currentTarget.closest(".drawer")?.scrollTo(0, 0);
          props.onRegion(r.id);
          setAll(false);
        }}>{translate(r.name)}</button>)}
      </Options>)}
    </> : <>
      <button className="drawer-back" onClick={() => setAll(true)}>‹ {translate("모든 산지")}</button>
      <h2>{translate(props.cfg.name)}</h2>
      <RegionContents {...props} />
    </>}
  </nav>;
}
