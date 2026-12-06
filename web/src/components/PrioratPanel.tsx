import type {ReactNode} from "react";
import {translate} from '../locale';
import {PRIORAT_LEVELS,type PrioratIndex,type PrioratPlace} from '../priorat';
import {Close,PanelShell} from './ExtraPanel';
import {ItemActions} from './Library';
import {CollapsibleSection} from "./CollapsibleSection";
export function PrioratPanel({entry:e,data,onZoom,onPick,wines,...shell}:{wines?:ReactNode;entry:PrioratPlace;data:PrioratIndex;onZoom:()=>void;onPick:(id:string)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}){
 const classified=e.kind==='classified',region=e.kind==='region';
 return <PanelShell label={translate('프리오랏 지역 정보')} {...shell}>
  <header className="place-head"><h2>{e.name}</h2><div className="place-sub"><span className="badge">{PRIORAT_LEVELS[(e.level??2)-1]}</span>{classified&&<span className="muted">{translate('2022년 공식 명부')}</span>}</div><Close onClose={shell.onClose}/></header>
  <div className="actions"><button className="action" onClick={onZoom}>{translate('⌖ 확대')}</button>{!region&&<button className="action" onClick={()=>onPick('priorat-region')}>{translate('원산지 5단계')}</button>}</div>
  <ItemActions kind="priorat" id={e.id} name={e.name}/>
  {classified?<section className="place-sec"><h3>{translate('공식 명부와 필지 경계')}</h3>
   <p>{translate('2022-06-01 공식 인정 명부의 필지 코드와 현재 GIS를 대조한 참고 경계입니다. 현재 인증 상태나 모든 빈티지의 등급을 보장하지 않습니다.')}</p>
   {(e.matched!==e.total||!!e.invalid)&&<p className="note">{translate('경계 확인 필요: 일부 필지가 누락되었거나 원본 도형에 오류가 있습니다. 오류 도형은 면 채움 없이 점선으로 표시합니다.')}</p>}
   <dl className="facts"><dt>{translate('명부 필지 대조')}</dt><dd>{e.matched} / {e.total}</dd><dt>{translate('도형 확인 필요')}</dt><dd>{e.invalid??0}</dd><dt>{translate('명부 등록 면적')}</dt><dd>{e.registered_area_ha?.toFixed(4)} ha</dd><dt>{translate('일치 필지 GIS 면적')}</dt><dd>{e.gis_area_ha?.toFixed(4)} ha</dd></dl>
  </section>:region?<section className="place-sec"><h3>{translate('원산지 5단계')}</h3>
   <p>{translate('지역에서 개별 밭으로 원산지가 좁아지는 분류입니다. 구역 안에 있다는 사실만으로 개별 와인의 등급이 인증되지는 않습니다.')}</p>
   <ol>{PRIORAT_LEVELS.map(x=><li key={x}>{x}</li>)}</ol>
   <p className="note">{translate('DOQ 외곽과 제외 구역은 공식 지도 이미지입니다. 확대하면 숨겨지며, 정밀 벡터 경계나 마을 구역의 합집합으로 해석하지 않습니다.')}</p>
   <h3>{translate('2022년 공식 명부')}</h3><ul className="cuvees">{data.entries.filter(x=>x.kind==='classified').map(x=><li key={x.id}><button className="link" onClick={()=>onPick(x.id)}>{x.name}</button><span className="muted">{PRIORAT_LEVELS[x.level!-1]}</span></li>)}</ul>
   <h3>{translate('생산자 확인 등급')}</h3>{data.producer_grade_records?.map(x=><p key={x.name}>{x.name} · {x.vintage}<br/>{PRIORAT_LEVELS[x.level-1]} · <a href={x.source} target="_blank" rel="noopener noreferrer">{translate('출처')}</a></p>)}
   <p className="note">{translate('생산자의 빈티지별 등급 표기는 새로운 인증 경계의 근거로 사용하지 않았습니다.')}</p>
   <h3>{translate('미확인 자료')}</h3>{data.unresolved_candidates?.map(x=><p key={x.name}>{x.name} · {translate('등급 자료가 충돌하여 등급과 경계를 확정하지 않았습니다.')} <a href={x.source} target="_blank" rel="noopener noreferrer">{translate('출처')}</a></p>)}
  </section>:<section className="place-sec"><h3>{translate(e.kind==='paratge'?'파라헤 · 이름 있는 지역':'와인 마을 구역')}</h3><p>{translate(e.kind==='paratge'?'공식 GIS에 이름과 경계가 등록된 파라헤입니다. 여러 필지를 포함할 수 있으며, 개별 밭 이름·와인 인증 등급·생산자 소유 경계와는 다릅니다.':'프리오랏의 와인 마을 구역입니다. 행정 경계·개별 포도밭·소유 경계가 아니며 색상은 품질 등급을 뜻하지 않습니다.')}</p></section>}
  <section className="place-sec"><h3>{translate('지형')}</h3><p className="note">{translate('ICGC 5 m 지형 자료를 이용한 3D입니다. 개별 밭의 정밀 측량이나 토양 정보는 아닙니다.')}</p></section>
  {wines}
  <section className="place-sec"><CollapsibleSection section="priorat_sources" title={translate('출처와 한계')} preview="표시된 구역은 GIS 참고 자료입니다. 개별 포도밭의 식재 면적이나 와인의 인증 등급을 나타내지 않습니다."><p className="note">{translate('표시된 구역은 GIS 참고 자료입니다. 개별 포도밭의 식재 면적이나 와인의 인증 등급을 나타내지 않습니다.')}</p>{e.source_url&&<p><a href={e.source_url} target="_blank" rel="noopener noreferrer">{translate('공식 분류 자료')}</a>{e.source_pages&&` · p. ${e.source_pages.join(', ')}`}</p>}<a href={data.source_url} target="_blank" rel="noopener noreferrer">DOQ Priorat GIS · Moval</a><p className="note">{translate('확인:')} {data.accessed}</p></CollapsibleSection></section>
 </PanelShell>;
}
