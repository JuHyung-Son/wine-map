import { useRef } from "react";
import { useOutsideDismiss } from "./dismiss";
import { text, translate, useLocale } from "../locale";
import { useMemo } from "react";
import type { Entry } from "../api";
import { gradeColor } from "../grades";
import type { RegionNode } from "../tree";

interface Props {
  tree: RegionNode[];
  onClose: () => void;
  onPickId: (id: string) => void;
}

interface VillageStat {
  name: string;
  id?: string;
  grands: number;
  grandHa: number;
  premiers: number;
  premierHa: number;
  villageHa: number;
}

const ha = (v: number) => (v === 0 ? "—" : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString("ko-KR"));

/** Per-village counts and areas of grands crus, premiers crus and the village AOC. */
export function villageStats(tree: RegionNode[]): { region: string; villages: VillageStat[] }[] {
  const sum = (xs: Entry[]) => xs.reduce((s, e) => s + e.area_ha, 0);
  return tree
    .filter((r) => r.villages.length > 0)
    .map((r) => ({
      region: r.name,
      villages: r.villages
        .filter((v) => v.entry || v.grands.length || v.premiers.length)
        .map((v) => ({
          name: v.name,
          id: v.entry?.id,
          grands: v.grands.length,
          grandHa: sum(v.grands),
          premiers: v.premiers.length,
          // the whole premier area when INAO draws it, else the named climats
          premierHa: v.premierArea ? v.premierArea.area_ha : sum(v.premiers),
          villageHa: v.entry?.area_ha ?? 0,
        })),
    }));
}

export function StatsPanel({ tree, onClose, onPickId }: Props) {
  useLocale();
  const dismissRef=useRef<HTMLElement>(null);
  useOutsideDismiss(dismissRef,onClose);
  const groups = useMemo(() => villageStats(tree), [tree]);
  const maxHa = Math.max(1, ...groups.flatMap((g) => g.villages.map((v) => Math.max(v.villageHa, v.premierHa + v.grandHa))));
  return (
    <section ref={dismissRef} className="stats" role="dialog" aria-label={translate("마을별 통계")}>
      <header className="compare-head">
        <h2>{translate("마을별 통계")}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={translate("통계 닫기")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="compare-scroll">
        <p className="muted stats-note">{translate(" 면적(ha)은 INAO 구역 기준입니다. 마을 AOC 구역은 1er 구역을 포함하고, 그랑 크뤼는 별도 AOC입니다. 막대는 그랑 크뤼 + 1er Cru 면적을 마을 구역과 같은 축척으로 보여줍니다. ")}</p>
        <table className="stats-table">
          <thead>
            <tr>
              <th scope="col">{translate("마을")}</th>
              <th scope="col">{translate("그랑 크뤼")}</th>
              <th scope="col">1er Cru</th>
              <th scope="col">{translate("마을 AOC")}</th>
              <th scope="col" className="bar-col">
                <span className="swatch" style={{ background: gradeColor.grand }} />{translate(" 그랑 ")}<span className="swatch" style={{ background: gradeColor.premier }} />
                1er <span className="swatch" style={{ background: gradeColor.village, opacity: 0.45 }} />{translate(" 마을 ")}</th>
            </tr>
          </thead>
          {text(groups.map((g) => (
            <tbody key={g.region}>
              <tr className="stats-region">
                <th colSpan={5} scope="rowgroup">
                  {text(g.region)}
                </th>
              </tr>
              {text(g.villages.map((v) => (
                <tr key={v.name}>
                  <th scope="row">
                    {text(v.id ? (
                      <button className="link" onClick={() => onPickId(v.id!)}>
                        {text(v.name)}
                      </button>
                    ) : (
                      v.name
                    ))}
                  </th>
                  <td>{text(v.grands ? `${v.grands}개 · ${ha(v.grandHa)}` : "—")}</td>
                  <td>{text(v.premiers || v.premierHa ? `${v.premiers}개 · ${ha(v.premierHa)}` : "—")}</td>
                  <td>{text(ha(v.villageHa))}</td>
                  <td className="bar-col">
                    <span className="sbar" title={translate(`마을 ${ha(v.villageHa)} ha`)}>
                      <span className="sbar-v" style={{ width: `${(v.villageHa / maxHa) * 100}%` }} />
                      <span className="sbar-g" style={{ width: `${(v.grandHa / maxHa) * 100}%` }} />
                      <span className="sbar-p" style={{ width: `${(v.premierHa / maxHa) * 100}%`, left: `${(v.grandHa / maxHa) * 100}%` }} />
                    </span>
                  </td>
                </tr>
              )))}
            </tbody>
          )))}
        </table>
      </div>
    </section>
  );
}
