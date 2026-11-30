import {afterEach,expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {ProducerOnward} from './components/ContentPanel';
import {setLocale} from './locale';
import type {Producer} from './api';

afterEach(()=>setLocale('ko'));
const base:Producer={id:'p',name:'Domaine P',region:'burgundy',kind:'domaine',village:'MEURSAULT',site:'',sources:['https://www.vins-bourgogne.fr/p'],lonlat:[4.77,46.98],wines:[]};
const noop=()=>{};
const render=(p:Producer)=>renderToStaticMarkup(<ProducerOnward p={p} onPickPlace={noop} onPickProducer={noop} onZoom={noop}/>);

it('offers the village, the map position and neighbours when a producer has no wines',()=>{
 const html=render({...base,
  village_places:[{ref:'climat:meursault',kind:'climat',id:'meursault',name:'Meursault',grade:'village',region:'burgundy'}],
  peers:[{id:'q',name:'Domaine Q',region:'burgundy',kind:'domaine',village:'Meursault',wines:12,lonlat:null}]});
 expect(html).toContain('이 생산자의 개별 뀌베는 아직 등록하지 않았습니다');
 expect(html).toContain('Meursault · 마을 AOC');
 expect(html).toContain('생산자 위치로 지도 이동');
 expect(html).toContain('Domaine Q');
 expect(html).not.toContain('코뮌에 밭이 걸쳐');
 expect(html).not.toContain('data-testid="produced"');
});

it('marks a commune-only village link and lists BIVB appellations without calling them cuvées',()=>{
 const html=render({...base,village_by_commune:true,lonlat:null,
  village_places:[{ref:'climat:pouilly-fuisse',kind:'climat',id:'pouilly-fuisse',name:'Pouilly-Fuissé',grade:'village',region:'burgundy'}],
  produced:{source_url:'https://www.vins-bourgogne.fr/p',accessed:'2026-11-30',items:[
   {label:'POUILLY-FUISSE',colour:'blanc',place:{ref:'climat:pouilly-fuisse',kind:'climat',id:'pouilly-fuisse',name:'Pouilly-Fuissé',region:'burgundy'}},
   {label:'COTEAUX BOURGUIGNONS / BOURGOGNE GRAND ORDINAIRE',colour:'rouge'}]}});
 expect(html).toContain('생산 아펠라시옹 2');
 expect(html).toContain('POUILLY-FUISSE');
 expect(html).toContain('지도에 없는 명칭');
 expect(html).toContain('개별 뀌베명, 빈티지, 현재 판매 여부, 밭 소유를 뜻하지 않습니다');
 expect(html).toContain('코뮌에 밭이 걸쳐 있는 마을 AOC');
 expect(html).not.toContain('생산자 위치로 지도 이동');
});

it('has English and Japanese text for the fallback',()=>{
 for(const [locale,want] of [['en','individual wines are not listed yet'],['ja','個別キュヴェはまだ登録されていません']] as const){
  setLocale(locale);
  const html=render({...base,produced:{source_url:'https://x',accessed:'2026-11-30',items:[{label:'MEURSAULT',colour:'blanc'}]}});
  expect(html).toContain(want);
  expect(html).not.toMatch(/[가-힣]/);
 }
});
