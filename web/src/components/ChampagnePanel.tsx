import {translate,useLocale} from "../locale";
import {CollapsibleSection} from "./CollapsibleSection";
import type {ReactNode} from "react";
import type {ChampagneLieu,ChampagneParcels,Parcel} from "../champagne";
import {communeName,placeName} from "../champagneGuide";
import {Close,PanelShell} from "./ExtraPanel";

export function ChampagneLieuPanel({lieu,commune,cadastreDate,wines,onZoom,...shell}: {
 lieu:ChampagneLieu; commune?:string; cadastreDate:string; wines:ReactNode; onZoom:()=>void;
 collapsed:boolean; onClose:()=>void; onToggle:()=>void;
}) {
 useLocale();
 const code=lieu.commune;
 return <PanelShell label={translate("리외디")} {...shell}>
  <header className="place-head"><h2>{placeName(lieu.name)}</h2>{commune && <p className="muted">{communeName(commune)}</p>}<Close onClose={shell.onClose}/></header>
  <div className="actions"><button className="action" onClick={onZoom}>{translate("⌖ 확대")}</button></div>
  {wines}
  <section className="place-sec"><CollapsibleSection section="lieu_sources" title={translate("자료와 출처")} preview="지적도 지명 구역입니다. AOC 인정 경계나 생산자 소유 경계가 아닙니다.">
   <p>{translate("지적도 지명 구역입니다. AOC 인정 경계나 생산자 소유 경계가 아닙니다.")}</p>
   <p><a href={`https://cadastre.data.gouv.fr/data/etalab-cadastre/${cadastreDate}/geojson/communes/${code.slice(0,2)}/${code}/cadastre-${code}-lieux_dits.json.gz`} target="_blank" rel="noopener noreferrer">DGFiP / Etalab Cadastre</a> · {cadastreDate} · Licence Ouverte 2.0</p>
  </CollapsibleSection></section>
 </PanelShell>;
}

export function ChampagnePanel({parcel:p,data,onZoom,onCommune,...shell}:{parcel:Parcel;data:ChampagneParcels;onZoom:()=>void;onCommune:(id:string)=>void;collapsed:boolean;onClose:()=>void;onToggle:()=>void}) {
 const locale=useLocale();
 return <PanelShell label={translate("상파뉴 필지 정보")} {...shell}>
  <header className="place-head"><h2>{p.lieux.map(placeName).join(" · ")||translate("이름 미등록 밭")}</h2><p className="muted">{communeName(p.commune_name)}</p><Close onClose={shell.onClose}/></header>
  <div className="actions"><button className="action" onClick={onZoom}>{translate("⌖ 확대")}</button><button className="action" onClick={()=>onCommune(p.commune)}>{translate("마을 정보")}</button></div>
  <section className="place-sec"><dl className="facts champagne-facts"><dt>{translate("선택한 면적")}</dt><dd>{p.area_ha < .01 ? `${(p.area_ha*10000).toLocaleString(locale,{maximumFractionDigits:1})} m²` : `${p.area_ha.toLocaleString(locale,{maximumFractionDigits:3})} ha`}</dd></dl></section>
  <section className="place-sec"><CollapsibleSection section="sources" title={translate("자료와 출처")} preview="지적 경계는 AOC 인정 경계나 생산자 소유 경계가 아닙니다. 지명은 필지와 겹치는 지적도 지명입니다.">
   <p>{translate("지적 경계는 AOC 인정 경계나 생산자 소유 경계가 아닙니다. 지명은 필지와 겹치는 지적도 지명입니다.")}</p>
   <p>{translate("IGN 포도 재배 구역과 50% 이상 겹치는 필지만 표시합니다. 현재 식재 상태와 다를 수 있습니다.")}</p>
   <p><a href={`https://cadastre.data.gouv.fr/data/etalab-cadastre/${data.cadastre_date}/geojson/communes/${p.commune.slice(0,2)}/${p.commune}/cadastre-${p.commune}-parcelles.json.gz`} target="_blank" rel="noopener noreferrer">DGFiP / Etalab Cadastre</a> · {data.cadastre_date}</p>
   <p><a href="https://www.data.gouv.fr/datasets/bd-topo-r" target="_blank" rel="noopener noreferrer">IGN BD TOPO — Vigne</a> · {translate("조회일")} {data.vegetation_accessed}</p>
   <p><a href="https://www.inao.gouv.fr/portail-plans-delimitation" target="_blank" rel="noopener noreferrer">{translate("INAO 공식 도면 확인")}</a></p>
   <a href="https://github.com/etalab/licence-ouverte/blob/master/LO.md" target="_blank" rel="noopener noreferrer">Licence Ouverte 2.0</a>
  </CollapsibleSection></section>
 </PanelShell>;
}
