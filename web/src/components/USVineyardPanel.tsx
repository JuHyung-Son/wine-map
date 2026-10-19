import { type ReactNode, useEffect, useState } from "react";
import { translate, useLocale } from "../locale";
import { Close, PanelShell } from "./ExtraPanel";
import type { BBox } from "../tree";
type Vineyard={name:string;region:string;source:string;source_url:string;accessed:string;note?:string;grapes?:string[];planted?:string;bbox?:BBox;producer?:string;area?:string;additional_sources?:string[];geometry_sources?:string[]};
export function USVineyardPanel({id,onZoom,wines,...shell}:{id:string;wines?:ReactNode;onZoom:(b:BBox)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}) {
 useLocale();
 const [entry,setEntry]=useState<Vineyard|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  setEntry(null);setError(false);
  const abort=new AbortController();
  fetch(`/api/us-vineyard/${encodeURIComponent(id)}`,{signal:abort.signal}).then(r=>{if(!r.ok)throw new Error("load");return r.json();}).then(setEntry).catch(e=>{if(e.name!=="AbortError")setError(true);});
  return ()=>abort.abort();
 },[id]);
 const county=entry?.source==="napa-county";
 const official=entry?.source==="official";
 return <PanelShell label={translate("포도밭 구역 정보")} {...shell}>
  <header className="place-head"><h2>{entry?.name || translate(county ? "포도 재배 등록 구역" : "포도밭 구역")}</h2><Close onClose={shell.onClose}/></header>
  {!entry && <p className="note">{translate(error ? "데이터를 불러오지 못했습니다." : "불러오는 중…")}</p>}
  {entry && <>
   {entry.bbox && <div className="actions"><button className="action" onClick={()=>onZoom(entry.bbox!)}>{translate("⌖ 확대")}</button></div>}
   {official && <section className="place-sec">
    <span className="trust ok">{translate("공식 자료")}</span>
    <dl className="facts"><dt>{translate("생산자")}</dt><dd>{entry.producer}</dd>
     {entry.area && <><dt>{translate("지역")}</dt><dd>{entry.area}</dd></>}
     {!!entry.grapes?.length && <><dt>{translate("포도 품종")}</dt><dd>{entry.grapes.map(translate).join(", ")}</dd></>}
     {entry.planted && <><dt>{translate("식재 연도")}</dt><dd>{entry.planted}</dd></>}
    </dl>
    {entry.note && <p>{translate(entry.note)}</p>}
    <p className="note">{translate("생산자가 소개한 밭입니다. 소유 관계나 독점 사용을 뜻하지 않습니다.")}</p>
    <p>{translate(entry.bbox ? "밭 이름은 공식 자료로, 지도 경계는 OpenStreetMap으로 확인했습니다. 경계는 참고용이며 공식 측량·소유 경계가 아닙니다." : "밭 이름은 공식 자료로 확인했지만 위치·경계는 아직 확인하지 못했습니다. 임의의 지도 위치나 재배 구역에 연결하지 않았습니다.")}</p>
   </section>}
   {!official && <section className="place-sec"><p>{translate(county
    ? "나파 카운티에 와인용 포도 재배로 등록된 활성 구역입니다. 실제 식재 경계·지적 필지·생산자 소유 경계와 다를 수 있습니다."
    : "OpenStreetMap에 포도밭으로 등록된 구역입니다. 공동 편집 자료로 누락과 오차가 있으며 공식 필지·소유 경계가 아닙니다.")}</p>
    {!entry.name && <p className="note">{translate("출처에 밭 이름이 없어 생산자나 와인 이름을 임의로 붙이지 않았습니다.")}</p>}
   </section>}
   {wines}
   <section className="place-sec"><h3>{translate("출처")}</h3>
    <a href={entry.source_url} target="_blank" rel="noopener noreferrer">{official ? entry.producer : county ? "Napa County" : "© OpenStreetMap contributors"}</a>
    <p className="note">{translate("확인:")} {entry.accessed}</p>
    {(!official && !county || !!entry.geometry_sources?.length) && <p><a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a></p>}
    {entry.additional_sources?.map(url=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{translate("추가 출처")}</a></p>)}
    {entry.geometry_sources?.map(url=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a></p>)}
    {entry.bbox && <a href={`/api/us-vineyards/${entry.region}`} target="_blank" rel="noopener noreferrer">{translate("경계 데이터 내려받기")}</a>}
   </section>
  </>}
 </PanelShell>;
}
