import { nameAlias, translate, useLocale } from "../locale";
import { CollapsibleSection } from "./CollapsibleSection";
import { useEffect, useState, type ReactNode } from "react";
import { api, type GeolBrief, type RhoneEntry } from "../api";
import { RHONE_CATEGORIES } from "../rhone";
import { Close, GeologySection, PanelShell } from "./ExtraPanel";

export function RhonePanel({ e, parent, places, onPick, onZoom, wines, ...shell }: {
 e: RhoneEntry; parent?: RhoneEntry; places: RhoneEntry[]; onPick: (id: string) => void;
 onZoom: () => void; wines: ReactNode;
 collapsed: boolean; onClose: () => void; onToggle: () => void;
}) {
 const locale = useLocale();
 const alias = nameAlias(e.name, e.ko);
 const lieu = e.category === "lieudit";
 const category = lieu ? {label:"지적도 리외디",color:"#8a6d3b"} : RHONE_CATEGORIES[e.category];
 const [geol,setGeol] = useState<GeolBrief[]>([]);
 const [error,setError] = useState(false);
 useEffect(() => {
  let active=true; setGeol([]);setError(false);
  api.rhoneDetail(e.id).then(d => {if(active)setGeol(d.geol ?? [])}).catch(() => {if(active)setError(true)});
  return () => {active=false};
 },[e.id]);
 const t=e.terrain;
 return <PanelShell label={translate("론 AOC 정보")} {...shell}>
  <header className="place-head"><h2>{e.name}</h2>{alias && <p className="place-alias">{alias}</p>}
   <span className="badge" style={{ background: category.color, color: "#fff" }}>{translate(category.label)}</span>
   <Close onClose={shell.onClose} />
  </header>
  {e.bbox && <div className="actions"><button className="action" onClick={onZoom}>{translate("⌖ 확대")}</button></div>}
  <section className="place-sec"><h3>{translate(lieu ? "지적도 구역" : "AOC 구역")}</h3>
   {e.bbox ? <dl className="facts"><dt>{translate("면적")}</dt><dd>{e.area_ha?.toLocaleString(locale,{maximumFractionDigits:1})} ha · {translate(lieu ? "지적도" : "INAO 지정 구역")}</dd><dt>{translate("코뮌")}</dt><dd>{e.communes.length > 8 ? translate(`${e.communes.length}개 코뮌`) : e.communes.join(", ")}</dd></dl> : <p>{translate("공개 INAO 데이터에 필지 경계가 제공되지 않았습니다. 경계를 임의로 그리지 않습니다.")}</p>}
   {parent && <p>{translate("주요 중첩 AOC: ")}<button className="action" onClick={() => onPick(parent.id)}>{parent.name}</button></p>}
   {!lieu && e.bbox && <p className="note">{translate("선택한 노란 외곽선은 분리된 인정 필지를 감싼 표시용 요약선입니다. 실제 인정 경계·식재·소유 경계가 아닙니다.")}</p>}
   <p className="note">{translate(lieu ? `지적도 지명이며 별도 등급이나 생산자 소유지가 아닙니다. 구역의 약 ${Math.round((e.vineyard ?? 0)*100)}%가 AOC 지정 구역과 겹칩니다(10 m 격자 추정).` : "생산 허용 구역이며 실제 식재 면적이나 생산자 소유 경계가 아닙니다. ‘기타 론 계곡 AOC’는 낮은 등급을 뜻하지 않습니다.")}</p>
  </section>
  {places.length>0 && <section className="place-sec"><CollapsibleSection section="related_places" title={translate(`연관 리외디 ${places.length.toLocaleString(locale)}곳`)} preview="광역 AOC보다 세부 분류를 우선해 연결합니다. 리외디는 여러 AOC 경계를 가로지를 수 있습니다."><p className="note">{translate("광역 AOC보다 세부 분류를 우선해 연결합니다. 리외디는 여러 AOC 경계를 가로지를 수 있습니다.")}</p><div style={{maxHeight:240,overflowY:"auto"}}>{places.map(p => <div key={p.id}><button className="action" onClick={() => onPick(p.id)}>{p.name}</button></div>)}</div></CollapsibleSection></section>}
  {t && <section className="place-sec"><h3>{translate("지형")}</h3><dl className="facts">
   <dt>{translate("고도")}</dt><dd>{Math.round(t.elev_min)}–{Math.round(t.elev_max)} m · {translate(`평균 ${Math.round(t.elev_mean)} m`)}</dd>
   <dt>{translate("경사")}</dt><dd>{translate(`평균 ${t.slope_mean.toFixed(1)}°`)}</dd>
   <dt>{translate("향")}</dt><dd>{translate(t.aspect >= 0 ? `${t.aspect_label}향` : "뚜렷한 우세 방향 없음")}</dd>
  </dl><p className="note">{translate("IGN RGE ALTI 5 m 지표 고도(3,000 ha 초과 구역은 25 m 간격 표본). 구역 전체의 통계이며 개별 필지의 지형과 다를 수 있습니다.")}</p></section>}
  <GeologySection geol={geol} />
  {error && <p className="note" role="status">{translate("지질 상세를 불러오지 못했습니다. 다른 구역을 선택한 뒤 다시 열어 주세요.")}</p>}
  {wines}
  <section className="place-sec"><h3>{translate("출처")}</h3><a href={e.source_url} target="_blank" rel="noopener noreferrer">{translate(lieu ? "Etalab 공식 지적도" : "Inter Rhône 공식 자료")}</a><p className="note">{translate("확인:")} {e.accessed} · {translate("경계:")} {translate(lieu ? "cadastre Etalab (Licence Ouverte)" : "INAO 공개 필지 데이터(참고용). 법적 경계는 INAO 공식 도면을 확인하세요.")}</p>{t && <a href="https://geoservices.ign.fr/rgealti" target="_blank" rel="noopener noreferrer">IGN RGE ALTI</a>}</section>
 </PanelShell>;
}
