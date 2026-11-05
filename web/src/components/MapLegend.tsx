import { text, translate, useLocale } from "../locale";
import type { LegendRow } from "../regions";

export function MapLegend({ rows, narrow }: { rows: LegendRow[]; narrow: boolean }) {
  useLocale();
  if (!rows.length) return null;
  const content = <div className="legends">
    {rows.map(row => <ul key={JSON.stringify([row.name, row.title, row.note, row.round])} className="legend" aria-label={translate(`${row.name} 범례`)}>
      {row.items.length > 1 && <li className="legend-title">{text(row.title)}</li>}
      {row.items.map(([color, label]) => <li key={label}><span className={`swatch${row.round ? " round" : ""}`} style={{ background: color }} />{text(label)}</li>)}
      {row.note && <li className="legend-info"><details><summary aria-label={translate("지도 안내")}>{translate("지도 안내")}</summary><p>{text(row.note)}</p></details></li>}
    </ul>)}
  </div>;
  return narrow ? <details className="mobile-legend"><summary>{translate("범례")}</summary>{content}</details> : content;
}
