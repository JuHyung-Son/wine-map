import { useRef } from "react";
import { useOutsideDismiss } from "./dismiss";
import { nameAlias, text, translate, useLocale } from "../locale";
import type { Entry } from "../api";
import { gradeColor, gradeLabel } from "../grades";

interface Props {
  entries: Entry[];
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRemove: (id: string) => void;
  onPickId: (id: string) => void;
}

export const MAX_COMPARE = 3;

const fmt = (v: number, d = 0) => v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });
const area = (v: number) => fmt(v, v < 10 ? 2 : v < 1000 ? 1 : 0);

interface Row {
  label: string;
  value: (e: Entry) => string;
  /** numeric rows get a small bar, scaled to the largest */
  num?: (e: Entry) => number;
}

const ROWS: Row[] = [
  { label: "등급", value: (e) => gradeLabel[e.grade] },
  { label: "마을", value: (e) => e.village || "—" },
  { label: "면적", value: (e) => `${area(e.area_ha)} ha`, num: (e) => e.area_ha },
  { label: "평균 고도", value: (e) => (e.elev_max > 0 ? `${fmt(e.elev_mean)} m` : "—"), num: (e) => e.elev_mean },
  { label: "고도 범위", value: (e) => (e.elev_max > 0 ? `${fmt(e.elev_min)}–${fmt(e.elev_max)} m` : "—") },
  { label: "평균 경사", value: (e) => (e.elev_max > 0 ? `${fmt(e.slope_mean, 1)}°` : "—"), num: (e) => e.slope_mean },
  { label: "가파른 곳", value: (e) => (e.elev_max > 0 ? `${fmt(e.slope_p90, 1)}° (상위 10%)` : "—"), num: (e) => e.slope_p90 },
  { label: "향", value: (e) => (e.aspect >= 0 ? `${e.aspect_label}향 ${fmt(e.aspect)}°` : e.aspect_label || "—") },
];

function Arrow({ deg }: { deg: number }) {
  useLocale();
  if (deg < 0) return null;
  // downslope direction: the way the slope faces
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden style={{ transform: `rotate(${deg}deg)`, verticalAlign: -3, marginLeft: 6 }}>
      <path d="M8 2v11M4.5 9.5 8 13l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Compare tray (chips) and the side-by-side table it opens. */
export function ComparePanel({ entries, open, onOpen, onClose, onRemove, onPickId }: Props) {
  useLocale();
  const dismissRef=useRef<HTMLElement>(null);
  useOutsideDismiss(dismissRef,onClose);
  if (entries.length === 0) return null;
  if (!open) {
    return (
      <div className="compare-tray" role="region" aria-label={translate("비교 목록")}>
        {text(entries.map((e) => (
          <span key={e.id} className="tray-chip">
            <span className="dot" style={{ background: gradeColor[e.grade] }} />
            {text(e.name)}
            <button onClick={() => onRemove(e.id)} aria-label={translate(`${e.name} 비교에서 빼기`)}>
              ×
            </button>
          </span>
        )))}
        <button className="tray-go" onClick={onOpen} disabled={entries.length < 2} title={translate(entries.length < 2 ? "클리마를 하나 더 고르세요" : undefined)}>{translate(" 비교하기 ")}{text(entries.length)}/{text(MAX_COMPARE)}
        </button>
      </div>
    );
  }
  const max = (r: Row) => Math.max(...entries.map((e) => r.num!(e)), 1e-9);
  return (
    <section ref={dismissRef} className="compare" role="dialog" aria-label={translate("클리마 비교")}>
      <header className="compare-head">
        <h2>{translate("클리마 비교")}</h2>
        <button className="icon-btn" onClick={onClose} aria-label={translate("비교 닫기")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="compare-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col" />
              {entries.map((e) => {
                const alias = nameAlias(e.name, e.ko);
                return <th key={e.id} scope="col">
                  <button className="link" onClick={() => onPickId(e.id)}>
                    <span className="dot" style={{ background: gradeColor[e.grade] }} /> {text(e.name)}
                  </button>
                  {alias && <div className="muted">{alias}</div>}
                  <button className="mini-x" onClick={() => onRemove(e.id)} aria-label={translate(`${e.name} 비교에서 빼기`)}>
                    ×
                  </button>
                </th>;
              })}
            </tr>
          </thead>
          <tbody>
            {text(ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row">{text(r.label)}</th>
                {text(entries.map((e) => (
                  <td key={e.id}>
                    {text(r.value(e))}
                    {text(r.label === "향" && <Arrow deg={e.aspect} />)}
                    {text(r.num && e.elev_max > 0 && (
                      <span className="cbar" aria-hidden>
                        <span style={{ width: `${(r.num(e) / max(r)) * 100}%`, background: gradeColor[e.grade] }} />
                      </span>
                    ))}
                  </td>
                )))}
              </tr>
            )))}
          </tbody>
        </table>
        <p className="muted compare-note">{translate("고도·경사·향은 RGE ALTI 5 m 격자로 클리마 안을 계산한 값입니다. 면적은 INAO 구역 기준입니다.")}</p>
      </div>
    </section>
  );
}
