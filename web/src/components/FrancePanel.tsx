import type { ReactNode } from "react";
import type { FranceEntry, FranceIndex } from "../api";
import { translate, useLocale } from "../locale";
import { REGIONS } from "../regions";
import { Close, PanelShell } from "./ExtraPanel";
import { ItemActions } from "./Library";

export function FrancePanel({ entry, index, collapsed, onClose, onToggle, onZoom, wines }: {
  entry: FranceEntry; index: FranceIndex; collapsed: boolean; onClose: () => void;
  onToggle: () => void; onZoom: () => void; wines: ReactNode;
}) {
  const locale = useLocale();
  const date = index.source_file.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  return <PanelShell label={translate("산지 정보")} collapsed={collapsed} onClose={onClose} onToggle={onToggle}>
    <header className="place-head">
      <h2>{entry.name}</h2>
      <div className="place-sub">
        <span className="badge">{entry.kind === "geographical-denomination" ? translate("보완 지리 명칭") : "AOC"}</span>
        <span className="muted">{translate(REGIONS[entry.region].name)}</span>
      </div>
      <Close onClose={onClose} />
    </header>
    <ItemActions kind="fr" id={entry.id} name={entry.name} />
    {entry.bbox && <div className="actions">
      <button className="action" onClick={onZoom}><span className="action-icon" aria-hidden>⌖</span>{translate("확대 ")}</button>
    </div>}
    {!entry.bbox && <section className="place-sec">
      <h3>{translate("경계 미제공")}</h3>
      <p>{translate("공개 INAO 데이터에 필지 경계가 제공되지 않았습니다. 경계를 임의로 그리지 않습니다.")}</p>
    </section>}
    {entry.note && <section className="place-sec"><p>{entry.note[locale]}</p></section>}
    {wines}
    <section className="place-sec">
      <h3>{translate("출처")}</h3>
      <ul className="sources">
        <li><a href={entry.source_url} target="_blank" rel="noopener noreferrer">{translate("공식 자료")}</a></li>
        {entry.bbox && <li><a href={index.source} target="_blank" rel="noopener noreferrer">INAO{date ? ` · ${date}` : ""}</a></li>}
      </ul>
      {entry.bbox && <p className="note">{translate("INAO 공개 참고 경계입니다. 실제 재배 구역이나 소유 경계가 아닙니다.")}</p>}
    </section>
  </PanelShell>;
}
