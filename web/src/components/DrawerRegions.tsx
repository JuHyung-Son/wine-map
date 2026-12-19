import { useRef, useState, type ReactNode } from "react";
import { drawerTree, filterBranches, type TreeProps } from "./drawerTree";
import { translate, useLocale } from "../locale";
import type { RegionId } from "../regions";
import { regionCountry } from "../visitIntent";
import { countries } from "./drawerCountries";

interface Props extends TreeProps {
  children: ReactNode;
  onRegion: (id: RegionId) => void;
  onStats: () => void;
}

function RegionContents(props: Props) {
  const { cfg, children, onStats, onFeature } = props;
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const searching = !!query.trim();
  const showSidebar = cfg.villageTree && !searching;
  const branches = showSidebar ? [] : filterBranches(drawerTree(props, locale), query);
  return <>
    <div className="drawer-search">
      <input ref={input} type="search" aria-label={translate("이 산지에서 검색")} placeholder={translate("이 산지에서 검색")}
        value={query} onChange={e => setQuery(e.target.value)} />
      {query && <button aria-label={translate("검색어 지우기")} onClick={() => {
        setQuery("");
        input.current?.focus();
      }}>×</button>}
    </div>
    {!searching && (cfg.chips.includes("origin") || (!showSidebar && !branches.length)) &&
      <button className="drawer-action chip" onClick={() => onFeature("region", cfg.id)}>{translate("산지 정보")}</button>}
    {showSidebar && <>
      <button className="drawer-action" onClick={onStats}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
          <path d="M2 16h14M4 13V8M8 13V4M12 13v-3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>{translate("마을별 통계")}
      </button>
      {children}
    </>}
    {searching && !branches.length && <p className="muted" role="status">{translate("검색 결과가 없습니다.")}</p>}
    {branches.map(branch => {
      const rows = <div className="drawer-options">
        {branch.rows.map(row => <button key={row.id} disabled={row.disabled} onClick={row.pick}>
          {row.label}{row.note && <small> · {row.note}</small>}
        </button>)}
      </div>;
      if (!branch.title || (branch.rows.length === 1 && branch.title === branch.rows[0].label)) {
        return <section key={branch.title}>{rows}</section>;
      }
      return <details className="drawer-group" key={branch.title + searching} open={searching || branches.length === 1}>
        <summary>{branch.title}</summary>
        {rows}
      </details>;
    })}
  </>;
}

export function DrawerRegions(props: Props) {
  useLocale();
  const [all, setAll] = useState(false);
  return <nav className="drawer-regions" aria-label={translate("지역 탐색")}>
    {all ? <>
      <h2>{translate("모든 산지")}</h2>
      {countries.map(country => <details key={country.id} name="drawer-country" className="drawer-group"
        open={country.id === regionCountry(props.cfg.id)}>
        <summary>{translate(country.label)} ({country.regions.length})</summary>
        <div className="drawer-options">
          {country.regions.map(r => <button key={r.id} aria-current={r.id === props.cfg.id} onClick={event => {
            event.currentTarget.closest(".drawer")?.scrollTo(0, 0);
            props.onRegion(r.id);
            setAll(false);
          }}>{translate(r.name)}</button>)}
        </div>
      </details>)}
    </> : <>
      <button className="drawer-back" onClick={() => setAll(true)}>‹ {translate("모든 산지")}</button>
      <h2>{translate(props.cfg.name)}</h2>
      <RegionContents {...props} />
    </>}
  </nav>;
}
