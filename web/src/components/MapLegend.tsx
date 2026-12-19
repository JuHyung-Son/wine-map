import { text, translate, useLocale } from "../locale";
import type { LegendRow } from "../regions";
import type { LegendFilterState } from "../map/legendFilters";

interface Props {
  rows: LegendRow[];
  narrow: boolean;
  filters: LegendFilterState;
  onFilters: (next: LegendFilterState) => void;
  controls: { boundary: boolean; parents: boolean };
}

export function MapLegend({ rows, narrow, filters, onFilters, controls }: Props) {
  useLocale();
  if (!rows.length) return null;
  const compact = narrow || rows.length > 2;
  const content = <div className="legends" tabIndex={compact ? 0 : undefined}>
    {rows.map(row => <ul key={JSON.stringify([row.name, row.title, row.note, row.round])} className="legend" aria-label={translate(`${row.name} 범례`)}>
      {row.items.length > 1 && <li className="legend-title">{text(row.title)}</li>}
      {row.items.map(([color, label]) => {
        const key = row.toggleKeys?.[color];
        const hidden = key && filters.hidden.includes(key);
        const item = <>
          <span className={`swatch${row.round ? " round" : ""}`}
            style={hidden ? { border: `1px solid ${color}` } : row.overview
              ? { border: `1px solid ${color}`, background: `color-mix(in srgb, ${color} 20%, transparent)` }
              : { background: color }} />
          {text(label)}
        </>;
        return <li key={key ?? label}>{key ? <button type="button"
          className={hidden ? "legend-chip off" : "legend-chip"}
          aria-label={translate(`${label} 표시 전환`)} aria-pressed={!hidden}
          onClick={() => onFilters({ ...filters, hidden: hidden
            ? filters.hidden.filter(id => id !== key) : [...filters.hidden, key] })}>
          {item}
        </button> : item}</li>;
      })}
      {row.note && <li className="legend-info"><details><summary aria-label={translate("지도 안내")}>{translate("지도 안내")}</summary><p>{text(row.note)}</p></details></li>}
    </ul>)}
    {(controls.boundary || controls.parents) && <div className="legend-controls">
      {controls.boundary && <span className="legend-mode">
        {(["fill", "outline"] as const).map(mode => <button key={mode} type="button"
          aria-pressed={filters.boundary === mode} onClick={() => onFilters({ ...filters, boundary: mode })}>
          {mode === "fill" ? translate("채우기") : translate("외곽선")}
        </button>)}
      </span>}
      {controls.parents && <label><input type="checkbox" checked={!filters.parents}
        onChange={e => onFilters({ ...filters, parents: !e.target.checked })} />
        {translate("상위 경계 숨기기")}
      </label>}
    </div>}
  </div>;
  if (!compact) return content;
  return <details className={narrow ? "compact-legend mobile-legend" : "compact-legend"}>
    <summary>{translate("범례")} ({rows.length})</summary>
    {content}
  </details>;
}
