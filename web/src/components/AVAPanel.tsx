import type { ReactNode } from "react";
import { translate, useLocale } from "../locale";
import type { AVA } from "../api";
import { Close, PanelShell } from "./ExtraPanel";
import { ItemActions } from "./Library";

export function AVAPanel({ entry: e, entries, accessed, nationalAccessed, onPick, onZoom, wines, ...shell }: {
 wines?: ReactNode; entry: AVA; entries: AVA[]; accessed: string; nationalAccessed?: string; onPick: (id: string) => void;
 onZoom: () => void; collapsed: boolean; onClose: () => void; onToggle: () => void;
}) {
 const locale = useLocale();
 const names = (values: string[]) => values.map((name, i) => {
  const target = entries.find(p => p.name === name);
  return <span key={name}>{i > 0 && ", "}{target ? <button className="ava-relation" onClick={() => onPick(target.id)}>{name}</button> : name}</span>;
 });
 return <PanelShell label={translate("AVA 산지 정보")} {...shell}>
  <header className="place-head"><h2>{e.name}</h2><span className="badge">AVA</span><Close onClose={shell.onClose} /></header>
  <div className="actions"><button className="action" onClick={onZoom}>{translate("⌖ 확대")}</button></div>
  <ItemActions kind="ava" id={e.id} name={e.name} />
  <section className="place-sec"><h3>{translate("AVA 구역")}</h3>
   <dl className="facts"><dt>{translate("면적")}</dt><dd>{e.area_ha.toLocaleString(locale,{maximumFractionDigits:0})} ha</dd></dl>
   <p className="note">{translate("AVA 경계 전체의 면적이며 실제 식재 면적이나 소유 경계가 아닙니다. 색상은 품질 등급을 뜻하지 않습니다.")}</p>
   {e.within.length > 0 && <p>{translate("포함되는 상위 AVA")}: {names(e.within)}</p>}
   {e.overlaps.length > 0 && <p>{translate("일부만 겹치는 AVA")}: {names(e.overlaps)}</p>}
  </section>
  {e.terrain && <section className="place-sec"><h3>{translate("지형")}</h3>
   <dl className="facts"><dt>{translate("고도")}</dt><dd>{Math.round(e.terrain.elev_min)}–{Math.round(e.terrain.elev_max)} m · {translate(`평균 ${Math.round(e.terrain.elev_mean)} m`)}</dd></dl>
   <p className="note">{translate("USGS 3DEP 약 10 m 지표 고도. 통계는 AVA 전체의 100 m 간격 표본이며 필지별 정밀 측량이 아닙니다. 수직 기준: NAVD88.")}</p>
   <p className="note">{translate("지도용 고도는 재투영·보간했으며 USGS가 가공 결과를 보증하지 않습니다.")}</p>
   <a href="https://www.usgs.gov/3d-elevation-program" target="_blank" rel="noopener noreferrer">USGS 3DEP · Public domain</a>
  </section>}
  {wines}
  <section className="place-sec"><h3>{translate("출처")}</h3>
   <span className="trust ok">{translate("공식 자료")}</span>{" "}<a href={e.source_url} target="_blank" rel="noopener noreferrer">27 CFR {e.cfr}</a>
   <p className="note">{translate("참고용 경계입니다. 법적 경계는 27 CFR Part 9의 설명이 우선합니다.")}</p>
   {e.source === "uc-davis"
    ? <p className="note"><a href="https://github.com/UCDavisLibrary/ava" target="_blank" rel="noopener noreferrer">UC Davis Library · AVA Project</a> · CC0 · {translate("규정 문구를 바탕으로 그린 경계를 지도용으로 단순화했습니다.")} {translate("확인:")} {(nationalAccessed ?? accessed).slice(0,10)}</p>
    : <p className="note">TTB AVA Map Explorer · CC0 · {translate("확인:")} {accessed.slice(0,10)}</p>}
  </section>
 </PanelShell>;
}
