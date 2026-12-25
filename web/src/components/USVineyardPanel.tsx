import { type ReactNode, useEffect, useState } from "react";
import { translate, useLocale } from "../locale";
import { Close, PanelShell } from "./ExtraPanel";
import type { BBox } from "../tree";
type Vineyard={producer_id?:string;locality_id?:string;area_estimates?:{label?:string;uncertainty_m:number;bbox:BBox}[];location_method?:string;uncertainty_m?:number;location_kind?:string;name:string;region:string;source:string;source_url:string;accessed:string;note?:string;grapes?:string[];planted?:string;bbox?:BBox;producer?:string;area?:string;additional_sources?:string[];geometry_sources?:string[]};
export function USVineyardPanel({id,onZoom,wines,onPickLocality,onPickProducer,onName,...shell}:{onName:(name:string)=>void;onPickProducer:(id:string)=>void;onPickLocality:(id:string)=>void;id:string;wines?:ReactNode;onZoom:(b:BBox)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}) {
 useLocale();
 const [entry,setEntry]=useState<Vineyard|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
  setEntry(null);setError(false);
  const abort=new AbortController();
  fetch(`/api/us-vineyard/${encodeURIComponent(id)}`,{signal:abort.signal}).then(r=>{if(!r.ok)throw new Error("load");return r.json();}).then(value=>{setEntry(value);onName(value.name || translate("포도밭 구역"));}).catch(e=>{if(e.name!=="AbortError")setError(true);});
  return ()=>abort.abort();
 },[id,onName]);
 const areaEstimate=entry?.location_method==="area-estimate";
 const register=entry?.location_method==="official-register";
 const doq=entry?.source==="doq-priorat";
 const sigpac=entry?.source==="sigpac";
 const county=entry?.source==="napa-county";
 const official=entry?.source==="official";
 const countyGeometry=entry?.geometry_sources?.some(url=>url.startsWith("https://gis.napacounty.gov/"));
 const osm=[...(entry?.geometry_sources ?? []), ...(entry?.additional_sources ?? [])].some(url=>url.startsWith("https://www.openstreetmap.org/"));
 return <PanelShell label={translate("포도밭 구역 정보")} {...shell}>
  <header className="place-head"><h2>{entry?.name || translate(county ? "포도 재배 등록 구역" : "포도밭 구역")}</h2><Close onClose={shell.onClose}/></header>
  {!entry && <p className="note">{translate(error ? "데이터를 불러오지 못했습니다." : "불러오는 중…")}</p>}
  {entry && <>
   {entry.bbox && <div className="actions"><button className="action" onClick={()=>onZoom(entry.bbox!)}>{translate("⌖ 확대")}</button></div>}
   {(doq || sigpac) && <section className="place-sec"><h3>{translate("지역")}</h3><p>{entry.area}</p>{entry.locality_id && <button className="action" onClick={()=>onPickLocality(entry.locality_id!)}>{translate("파라헤 이름·경계 보기")}</button>}</section>}
   {official && <section className="place-sec">
    <span className="trust ok">{translate("공식 자료")}</span>
    <dl className="facts">{entry.producer && <><dt>{translate("생산자")}</dt><dd>{entry.producer_id ? <button className="link" onClick={()=>onPickProducer(entry.producer_id!)}>{entry.producer}</button> : entry.producer}</dd></>}
     {entry.area && <><dt>{translate("지역")}</dt><dd>{entry.area}</dd></>}
     {!!entry.grapes?.length && <><dt>{translate("포도 품종")}</dt><dd>{entry.grapes.map(translate).join(", ")}</dd></>}
     {entry.planted && <><dt>{translate("식재 연도")}</dt><dd>{entry.planted}</dd></>}
    </dl>
    {entry.note && <p>{translate(entry.note)}</p>}
    {entry.producer && <p className="note">{translate("생산자가 소개한 밭입니다. 소유 관계나 독점 사용을 뜻하지 않습니다.")}</p>}
    {countyGeometry && <p className="note">{translate("밭 이름과 나파 카운티의 활성 와인용 포도 재배 등록 구역을 대조했습니다. 등록 구역은 해당 밭 전체·실제 식재 범위·지적 필지·소유 경계와 다를 수 있습니다.")}</p>}
    {entry.location_method === "map-registration" && <p className="note">{translate(entry.location_kind === "boundary" ? "생산자의 원본 밭 지도를 공공 지리 자료에 맞춘 참고면입니다. 원본 제작 시점의 표현이며 현재 식재·법정 인증·소유 경계가 아닙니다. 오차 범위는 지리보정에 대한 참고용 추정입니다." : "공식 지도와 공공 지리 자료를 대조한 추정 대표점입니다. GPS 실측점이 아니며 오차 범위는 참고용 추정입니다.")} {translate(entry.location_kind === "boundary" ? "지리보정 참고 범위:" : "추정 위치 오차:")} ±{entry.uncertainty_m} m</p>}
    {register && <p className="note">{translate("토스카나주 농업 등록부(ARTEA Vigneti 2025)에 같은 이름으로 등록된 재배 구획입니다. 등록부에 생산자 이름이 없어 밭 이름과 위치로 연결했습니다. 특정 와인에 쓰는 밭의 범위나 소유 경계를 뜻하지 않습니다.")}</p>}
    {areaEstimate && <>
     <p className="note">{translate("위치 미확인·지역 추정입니다. 점은 후보 지역이나 필지의 대표 위치이며 실제 밭 안에 있다는 뜻이 아닙니다. 반경은 후보 범위를 나타내며 측정된 위치 정확도가 아닙니다.")} {translate("후보 범위 반경:")} {entry.uncertainty_m} m</p>
     {entry.area_estimates && entry.area_estimates.length > 1 && <div className="actions">{entry.area_estimates.map((area,i)=><button className="action" key={i} onClick={()=>onZoom(area.bbox)}>{area.label} · {area.uncertainty_m} m</button>)}</div>}
    </>}
    {!countyGeometry && !areaEstimate && !register && <p>{translate(entry.bbox ? entry.location_kind === "point" ? "밭의 대표 위치입니다. 점은 식재 범위나 밭의 경계를 뜻하지 않습니다." : "출처 지도에서 확인한 밭의 경계입니다. 참고용이며 공식 측량·소유 경계가 아닙니다." : "밭 이름은 공식 자료로 확인했지만 위치·경계는 아직 확인하지 못했습니다. 임의의 지도 위치나 재배 구역에 연결하지 않았습니다.")}</p>}
   </section>}
   {entry.location_method === "google-maps" && <p className="note">{translate("Google Maps의 밭 장소 표식을 확인한 대표 위치입니다. GPS 실측점이나 밭의 경계가 아니며 오차 범위는 참고용 추정입니다.")} {translate("추정 위치 오차:")} ±{entry.uncertainty_m} m</p>}
   {!official && entry.source !== "google-maps" && <section className="place-sec"><p>{translate(sigpac ? "2025 SIGPAC의 포도 재배 구획입니다. DO 인증·밭 고유명·생산자 소유 경계가 아닙니다." : doq ? "DOQ Priorat GIS의 포도 재배 필지입니다. 등록 면적·밭 이름·생산자 소유 경계를 뜻하지 않습니다." : county
    ? "나파 카운티에 와인용 포도 재배로 등록된 활성 구역입니다. 실제 식재 경계·지적 필지·생산자 소유 경계와 다를 수 있습니다."
    : "OpenStreetMap에 포도밭으로 등록된 구역입니다. 공동 편집 자료로 누락과 오차가 있으며 공식 필지·소유 경계가 아닙니다.")}</p>
    {!entry.name && <p className="note">{translate("출처에 밭 이름이 없어 생산자나 와인 이름을 임의로 붙이지 않았습니다.")}</p>}
   </section>}
   {wines}
   <section className="place-sec"><h3>{translate("출처")}</h3>
    <a href={entry.source_url} target="_blank" rel="noopener noreferrer">{sigpac ? "ITACyL · SIGPAC 2025" : doq ? "DOQ Priorat GIS · Moval" : official ? (entry.producer || translate("공식 자료")) : county ? "Napa County" : entry.source === "google-maps" ? "Google Maps" : "© OpenStreetMap contributors"}</a>
    <p className="note">{translate("확인:")} {entry.accessed}</p>
    {(!official && !county && !doq && !sigpac && entry.source !== "google-maps" || !!osm) && <p><a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a></p>}
    {entry.additional_sources?.map(url=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{translate("추가 출처")}</a></p>)}
    {entry.geometry_sources?.map(url=><p key={url}><a href={url} target="_blank" rel="noopener noreferrer">{url.startsWith("https://www.openstreetmap.org/") ? "© OpenStreetMap contributors" : url.startsWith("https://www.google.com/maps/") ? "Google Maps" : url.startsWith("https://dati.toscana.it/") ? "Regione Toscana · ARTEA, Vigneti 2025 (CC BY)" : translate("위치·경계 출처")}</a></p>)}
   {entry.bbox && <a href={`/api/us-vineyards/${entry.region}`} target="_blank" rel="noopener noreferrer">{translate("위치·경계 데이터 내려받기")}</a>}
   </section>
  </>}
 </PanelShell>;
}
