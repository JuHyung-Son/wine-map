import {useLocale,translate} from "../locale";
import {CollapsibleSection} from "./CollapsibleSection";
import {districts,communeDistrict,communeMembership,districtMembershipSource,villages,communeName,classificationSource,designationSource,cruVillage} from "../champagneGuide";
import type {ChampagneIndex} from "../champagne";
import {Close,PanelShell} from "./ExtraPanel";
import {PlaceWinesSection} from "./ContentPanel";
export function ChampagneGuidePanel({kind,id,index,onCommune,onPickWine,onPickProducer,...shell}:{
 kind:"district"|"commune"|"champagne-cru";id:string;index:ChampagneIndex|null;onCommune:(id:string)=>void;
 onPickWine:(id:string)=>void;onPickProducer:(id:string)=>void;
 collapsed:boolean;onClose:()=>void;onToggle:()=>void;
}) {
 const locale=useLocale(),ko=locale==="ko";
 const district=kind==="district"?districts.find(d=>d.id===id):undefined;
 const commune=index?.communes.find(c=>c.id===id);
 const parent=kind==="commune"?communeDistrict(id):undefined;
 const village=kind==="commune"?villages[id]:undefined;
 const cru=kind==="champagne-cru"?cruVillage(id):undefined;
 const name=district?(ko?district.ko:district.name):cru?cru.cdc_name:commune?communeName(commune.name):id;
 const summary=district?(ko?district.summary_ko:district.summary_en):village?(ko?village.summary_ko:village.summary_en):undefined;
 const source=district?.source??village?.source;
 const designation=cru?.designation??village?.designation;
 const designationSourceHref=designationSource;
 return <PanelShell label={translate("상파뉴 지역 정보")} {...shell}>
  <header className="place-head"><h2>{name}</h2><p className="muted">{district && ko ? district.name : cru && cru.insee_name !== cru.cdc_name ? cru.insee_name : null}</p><Close onClose={shell.onClose}/></header>
  {summary&&<section className="place-sec"><p>{translate(summary)}</p>{source&&<a href={source} target="_blank" rel="noopener noreferrer">{translate("출처")}</a>}</section>}
  <section className="place-sec"><CollapsibleSection section="classification" title={translate("등급과 지도 읽기")} preview="그랑 크뤼·프르미에 크뤼는 역사적 마을 명칭이며, 지적 경계나 리외디 자체의 등급이 아닙니다. 지역 구분은 탐색용이며 법적 AOC 경계를 뜻하지 않습니다."><p>{translate("그랑 크뤼·프르미에 크뤼는 역사적 마을 명칭이며, 지적 경계나 리외디 자체의 등급이 아닙니다. 지역 구분은 탐색용이며 법적 AOC 경계를 뜻하지 않습니다.")}</p><a href={classificationSource} target="_blank" rel="noopener noreferrer">Comité Champagne</a></CollapsibleSection></section>
  {district&&<section className="place-sec"><h3>{translate("마을 둘러보기")}</h3><div className="champagne-villages">
   {index?.communes.filter(c=>c.status==="ready" && communeDistrict(c.id)?.id===district.id).sort((a,b)=>a.name.localeCompare(b.name,"fr")).map(c=><button key={c.id} onClick={()=>onCommune(c.id)}>{communeName(c.name)}</button>)}
  </div><a href={districtMembershipSource} target="_blank" rel="noopener noreferrer">{translate("지역 분류 참고")}</a></section>}
  {parent&&<section className="place-sec"><h3>{ko?parent.ko:parent.name}</h3><p>{translate(ko?parent.summary_ko:parent.summary_en)}</p><a href={parent.source} target="_blank" rel="noopener noreferrer">{translate("지역 설명 출처")}</a> · <a href={communeMembership(id)?.source} target="_blank" rel="noopener noreferrer">{translate("지역 분류 참고")}</a></section>}
  {kind==="commune"&&<PlaceWinesSection place={`commune:${id}`} title={translate("이 마을의 뀌베")} onPickWine={onPickWine} onPickProducer={onPickProducer}/>}
  {kind==="champagne-cru"&&cru?.geometry_kind==="commune"&&<PlaceWinesSection place={`commune:${cru.current_insee}`} title={translate("이 마을의 뀌베")} onPickWine={onPickWine} onPickProducer={onPickProducer}/>}
  {designation&&<section className="place-sec"><h3>{designation}</h3><p>{translate("마을의 명칭입니다. 선택한 필지나 와인의 자격을 자동으로 판정하지 않습니다.")}</p>{cru && cru.geometry_kind !== "commune" && <p>{translate("이 명칭은 승인 규정이 적시한 역사적 마을 영역에 해당합니다. 합병된 현행 코뮌 전체에 붙인 등급이 아닙니다.")}</p>}<a href={designationSourceHref} target="_blank" rel="noopener noreferrer">{translate("공식 규정 원문")}</a></section>}
 </PanelShell>;
}
