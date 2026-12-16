import {useState,type ReactNode} from 'react';
import type {RegionConfig} from '../regions';
import {translate} from '../locale';
import {PanelShell,Close} from './ExtraPanel';
import {LabelGuides} from "./LabelGuides";
import {OriginClassification} from './ItalyGuide';
import {CollapsibleSection} from "./CollapsibleSection";
import {VisitIntent} from "./VisitIntent";
export function RegionInfoPanel({config,municipality,wines,onPickUnit,...shell}:{config:RegionConfig;municipality?:string;wines?:ReactNode;onPickUnit?:(id:string)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}){
 const [query,setQuery]=useState('');
 const info=config.originInfo && "units" in config.originInfo ? config.originInfo : undefined;
 const units=info?.units.filter(u=>(!municipality||u.municipality===municipality)).filter(u=>`${u.name} ${u.municipality} ${u.province}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))??[];
 return <PanelShell label="산지 정보" {...shell}>
  <header className="place-head"><h2>{municipality??translate(config.name)}</h2><Close onClose={shell.onClose}/></header>
  <section className="place-sec"><p>{translate(municipality?(config.municipalBoundary?.note??'행정 경계와 재배 구획은 DO 등급·생산자 소유 경계가 아닙니다.'):config.areaLegend.note??'')}</p></section>
  {!municipality && <VisitIntent config={config}/>}
  {config.originClassification?.boundary?.note&&<p className="place-sec note">{translate(config.originClassification.boundary.note)}</p>}
  {config.originClassification&&<section className="place-sec">
   <OriginClassification example={config.originClassification} onPickUnit={onPickUnit}/>
   <p className="note">{translate('지도 위 산지 이름은 탐색용 위치 표기입니다. 정사영상은 촬영 연도의 모습이며 현재 재배 상태나 소유권을 뜻하지 않습니다.')}</p>
  </section>}
  {config.elevation?.note&&<CollapsibleSection className="place-sec" section="region_terrain_note" title={translate("지형 자료")} preview={config.elevation.note}><p>{translate(config.elevation.note)}</p></CollapsibleSection>}
  {wines}
  {municipality&&config.municipalBoundary&&<section className="place-sec"><a href={config.municipalBoundary.sourceUrl} target="_blank" rel="noreferrer">{translate('행정 경계')}</a></section>}
  {!municipality && <LabelGuides info={config.originInfo}/>}
  {info&&<>
   <section className="place-sec"><h3>{translate('공식 지리 단위')}</h3>
    <p>{translate(config.originUnitsNote??'규정에 기재된 지명입니다. 개별 구역 경계는 아직 없으며 품질 등급을 뜻하지 않습니다.')}</p>
    <input aria-label={translate('지명 검색')} placeholder={translate('지명 검색')} value={query} onChange={e=>setQuery(e.target.value)}/>
    <ul>{units.map(u=><li key={`${u.province_code}-${u.municipality_code}-${u.population_unit_code}`}>{u.name} <small>· {u.municipality} · {u.province}</small></li>)}</ul>
   </section>
   {!municipality&&<section className="place-sec"><h3>{translate('와인 숙성 구분')}</h3><p>{translate('밭 등급이 아닌 와인의 최소 숙성 기간입니다.')}</p>
    <table><thead><tr><th>{translate('구분')}</th><th>{translate('레드')}</th><th>{translate('화이트·로제')}</th></tr></thead><tbody>{info.aging.map(a=><tr key={a.name}><th>{a.name}</th><td>{a.red?`${a.red.total_months_min} / ${a.red.oak_months_min}`:`— / ${a.barrel_months_min}`}</td><td>{a.white_rose?`${a.white_rose.total_months_min} / ${a.white_rose.oak_months_min}`:`— / ${a.barrel_months_min}`}</td></tr>)}</tbody></table>
    <p>{translate('개월: 전체 숙성 / 오크통 숙성. Reserva·Gran Reserva는 최소 숙성 기간의 나머지를 병에서 숙성합니다.')}</p>
   </section>}
   <section className="place-sec"><a href={info.source} target="_blank" rel="noreferrer">{translate('공식 규정 원문')}</a></section>
  </>}
 </PanelShell>;
}
