import {createContext,useContext} from 'react';
import {translate,useLocale} from '../locale';
import type {KeptHighlight} from '../highlights';
export const HighlightContext=createContext<{remove:()=>void}|null>(null);
export function HighlightButton(){
 useLocale();const value=useContext(HighlightContext);
 return value && <div className="item-actions"><button onClick={value.remove}>{translate("강조 해제")}</button></div>;
}
export function HighlightList({items,remove,clear}:{items:KeptHighlight[];remove:(key:string)=>void;clear:()=>void}){
 useLocale();
 if(!items.length)return null;
 return <details className="kept-highlights"><summary>{translate("유지한 강조")} · {items.length}</summary>
  <ul>{items.map(item=><li key={item.key}><span>{item.name}</span><button aria-label={translate("강조 해제")+": "+item.name} onClick={()=>remove(item.key)}>×</button></li>)}</ul>
  <button onClick={clear}>{translate("강조 전체 해제")}</button>
 </details>;
}
