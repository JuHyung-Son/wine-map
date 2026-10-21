import vineyardLinks from '../../docs/ribera-vineyard-links-2026-10-21.json';
import vineyardCatalog from '../../content/us-vineyards.json';
import data from '../../content/producers.json';
import {expect,it} from 'vitest';
import en from './locales/en.json';
import ko from './locales/ko.json';

it('translates every published producer profile and Priorat wine note',()=>{
 const producers=data as {id:string;region:string;profile?:{text_ko:string};wines:{note?:string}[]}[];
 for(const p of producers){
  const texts=[...(p.profile?[p.profile.text_ko]:[]),...(p.region==='priorat'?p.wines.map((w:{note?:string})=>w.note).filter(Boolean):[])];
  for(const text of texts){
   if(!text) continue;
   expect((ko as Record<string,string>)[text],p.id).toBe(text);
   expect((en as Record<string,string>)[text],p.id).toBeTruthy();
   expect((en as Record<string,string>)[text],p.id).not.toMatch(/[가-힣]/);
  }
 }
});

it('keeps Ribera registry brands distinct from verified cuvées and colours',()=>{
 const rows=data.filter(p=>p.region==='ribera');
 expect(rows).toHaveLength(302);
 const brands=rows.flatMap(p=>p.wines) as {id:string;record_kind?:string;colour:string;source_url?:string;note?:string}[];
 expect(brands).toHaveLength(1537);
 for(const w of brands){
  expect(w.record_kind).toBe('brand');
  expect(w.colour).toBe('unknown');
  const reviewed=vineyardLinks.links.find(l=>(l.wine_ids as string[]).includes(w.id));
  if(reviewed) expect(w.source_url).toBe(reviewed.source_url);
  else expect(w.source_url).toMatch(/^https:\/\/www.riberadelduero.es\/bodegas\//);
  expect((en as Record<string,string>)[w.note!]).toBeTruthy();
 }
});

it('publishes only reviewed Google producer coordinates with place evidence',()=>{
 const rows=data.filter(p=>p.region==='ribera');
 const google=rows.filter(p=>p.coord_src==='google-maps');
 expect(google).toHaveLength(35);
 expect(rows.filter(p=>p.lonlat)).toHaveLength(280);
 for(const p of google){
  expect(p.coord_evidence).toMatch(/^https:\/\/www\.google\.com\/maps\/place\//);
  const match=p.coord_evidence!.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/);
  expect(match,p.id).not.toBeNull();
  expect(p.lonlat,p.id).toEqual([Number(match![2]),Number(match![1])]);
 }
 // A municipality center and a distributor's other-city office must remain withheld.
 for(const id of ['ribera-fresvino-sl','ribera-distribuciones-y-exclusivas-david-sebastian-sl']){
  expect(rows.find(p=>p.id===id)?.lonlat).toBeFalsy();
 }
});

it('keeps named Ribera sites linked to evidenced wines without inventing parcel locations',()=>{
 expect(vineyardLinks.links).toHaveLength(14);
 for(const link of vineyardLinks.links){
  const site=vineyardCatalog.find(v=>v.id===link.vineyard_id);
  expect(site?.source_url).toBe(link.source_url);
  expect((site as {geometry_ids?:string[]})?.geometry_ids??[]).toEqual(link.sigpac_ids);
  expect((site as {producer_id?:string})?.producer_id).toBe(link.producer_id);
  const producer=data.find(p=>p.id===link.producer_id);
  expect(producer?.region).toBe(site?.region);
  for(const id of link.wine_ids){
   const wine=producer?.wines.find((w:{id:string})=>w.id===id) as {vineyards?:string[]}|undefined;
   expect(wine?.vineyards).toContain('vineyard:'+link.vineyard_id);
  }
 }
});
