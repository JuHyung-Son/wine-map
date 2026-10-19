import {translate, useLocale} from '../locale';

export interface CatalogGroup { label: string; entries: {id:string;label:string}[] }

/** The same real-data index for every region; indentation never invents containment. */
export function MapCatalog({name,groups,selected,onPick}: {name:string;groups:CatalogGroup[];selected:string|null;onPick:(id:string)=>void}) {
  useLocale();
  return <section className="map-catalog" aria-label={translate('산지 탐색')}>
    <h2>{translate(name)}</h2>
    <div className="catalog-groups">{groups.map(group=><div className="catalog-group" key={group.label}>
      {groups.length>1 && <h3>{translate(group.label)}</h3>}
      <ul>{group.entries.map(entry=><li key={entry.id}><button aria-current={selected===entry.id?'location':undefined} onClick={()=>onPick(entry.id)}>{entry.label}</button></li>)}</ul>
    </div>)}</div>
  </section>;
}
