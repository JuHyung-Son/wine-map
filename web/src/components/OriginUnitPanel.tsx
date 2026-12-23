import {LabelGuides} from "./LabelGuides";
import {REGIONS, type RegionId} from "../regions";
import {OriginClassification} from "./ItalyGuide";
import type {ReactNode} from 'react';
import {NAMES_ONLY_NOTE,ORIGINS,WARD_DESCRIPTION,type ExpertNote,type OriginDefinition,type GeographicalUnit} from '../origins';
import {translate,useLocale} from '../locale';
import {PanelShell,Close} from './ExtraPanel';
import {CollapsibleSection} from "./CollapsibleSection";

function ExpertNotes({note}: {note: ExpertNote}) {
 const locale = useLocale();
 return <section className="place-sec expert-note">
  <h3>{translate("전문가 노트")}</h3>
  <p>{note[`summary_${locale}`]}</p>
  {note.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.name}</a>)}
 </section>;
}

export function OriginUnitPanel({unit,wines,onOrigin,...shell}:{unit:GeographicalUnit;wines:ReactNode;onOrigin:()=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}) {
 const origin=ORIGINS[unit.origin_id];
 const displayBoundary=unit.boundary??unit.context_boundary;
 return <PanelShell label={translate("지리 구분")} {...shell}>
  <header className="place-head"><h2>{unit.name}</h2><Close onClose={shell.onClose}/></header>
  {unit.expert_note && <ExpertNotes note={unit.expert_note}/>}
  <section className="place-sec"><p>{unit.kind} · <button className="link" onClick={onOrigin}>{origin.name}</button></p>
   {unit.kind==='Vigna' ? <p>{translate('Vigna는 볼차노 자치도 목록에 이름이 등록된 포도밭입니다. 2021년 12월 목록이라 이후 등록된 이름은 없습니다. 품질 등급이나 소유 경계가 아닙니다.')}</p> : <><p>{translate(unit.kind==='Ward'?WARD_DESCRIPTION:origin.geography.description)}</p>
   <p>{translate(origin.names_only?NAMES_ONLY_NOTE:unit.context_boundary&&!unit.boundary?'MGA의 법정 경계 대신 해당 코뮌 안의 DOCG 생산구역을 참고용으로 표시합니다.':unit.boundary?.approx?'출처 지도에서 옮긴 참고 경계입니다. 법정 경계 확정이나 개별 밭의 인증·소유권을 뜻하지 않습니다.':unit.boundary?'공식 자료의 지리 구역입니다. 인정 포도밭·생산자 소유 경계나 품질 순위를 뜻하지 않습니다.':'명칭과 와인 연결을 확인했습니다. 이 구역의 경계는 아직 지도에 연결하지 않았습니다.')}</p></>}
  </section>
  <LabelGuides info={REGIONS[origin.region_id as RegionId]?.originInfo} originId={origin.id}/>
  {displayBoundary?.note && <p className="place-sec note">{translate(displayBoundary.note)}</p>}
  {unit.legal_definition && <CollapsibleSection className="place-sec" section="origin_legal_text" title={translate('규정 원문 · 경계 설명')} preview="규정 원문을 옮겼습니다. 이름만 기재된 항목도 있으며, 도로·하천·지적도 참조가 곧 지도 경계를 확정하지는 않습니다."><p>{translate('규정 원문을 옮겼습니다. 이름만 기재된 항목도 있으며, 도로·하천·지적도 참조가 곧 지도 경계를 확정하지는 않습니다.')}</p><blockquote lang="it">{unit.legal_definition.text}</blockquote><a href={unit.legal_definition.source.url} target="_blank" rel="noreferrer">{unit.legal_definition.source.name}</a></CollapsibleSection>}
  {wines}
  <CollapsibleSection className="place-sec" section="origin_sources" title={translate('출처와 적용 범위')} preview="사용한 공식 자료와 이 자료의 적용 범위를 확인합니다."><ul>{[...unit.sources,...(unit.boundary?[unit.boundary.source]:[]),...(unit.place?[unit.place.source]:[])].map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>)}</ul>{unit.boundary?.license==='not-specified' && <p className="note">{translate('원본의 재배포 허가 조건은 확인되지 않았습니다. 공개 열람과 재사용 허가는 다릅니다.')}</p>}</CollapsibleSection>
 </PanelShell>;
}

/** Denomination identity remains separate from the region used to navigate the map. */
export function OriginPanel({origin,wines,onPickUnit,...shell}:{origin:OriginDefinition;wines:ReactNode;onPickUnit:(id:string)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}) {
 return <PanelShell label={translate("원산지 분류")} {...shell}>
  <header className="place-head"><h2>{origin.name}</h2><Close onClose={shell.onClose}/></header>
  {origin.expert_note && <ExpertNotes note={origin.expert_note}/>}
  <LabelGuides info={REGIONS[origin.region_id as RegionId]?.originInfo} originId={origin.id}/>
  <section className="place-sec"><OriginClassification example={origin} onPickUnit={onPickUnit}/></section>
  {origin.names_only && <p className="place-sec note">{translate(NAMES_ONLY_NOTE)}</p>}
  {origin.boundary?.note && <p className="place-sec note">{translate(origin.boundary.note)}</p>}
  {wines}
 </PanelShell>;
}
