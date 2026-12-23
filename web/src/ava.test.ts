import { afterEach, expect, it } from 'vitest';
import { setLocale, translate } from './locale';
import { readLibrary, readShare, shareURL } from './library';
import { REGIONS } from './regions';
afterEach(()=>setLocale('ko'));
it('keeps AVA selection in the shared region configuration',()=>{
 for(const id of ['napa','willamette','sonoma'] as const) {
  expect(REGIONS[id].appellationKind).toBe('ava');
  expect(REGIONS[id].basemapProvider).toBe('usgs');
  expect(REGIONS[id].terrain.analysis).toBe(false);
 }
});
it('round trips saved AVAs and shared links',()=>{
 const item={kind:'ava' as const,id:'ava-9-134',name:'Oakville'};
 expect(readLibrary(JSON.stringify({saved:[item]})).saved).toEqual([item]);
 expect(readShare(new URL(shareURL('https://winegis.com',item,'en')).search)?.item).toEqual({kind:item.kind,id:item.id});
});
it('translates AVA controls and elevation summaries',()=>{
 setLocale('en');
 for(const message of ['AVA 산지 정보','나파 밸리','오리건 · 윌래밋 밸리','포함되는 상위 AVA','일부만 겹치는 AVA','나파 밸리 AVA 선택','나파 밸리 전체 AVA · 18개 항목','평균 100 m','USGS 3DEP 약 10 m 지표 고도. 통계는 AVA 전체의 100 m 간격 표본이며 필지별 정밀 측량이 아닙니다. 수직 기준: NAVD88.']) {
  expect(translate(message),message).not.toMatch(/[가-힣]/);
 }
});

import { avaLayers } from './map/style';
import { US_REGIONS } from './regions/us';
it('paints each dissolved region once and keeps original AVAs as hit targets',()=>{
 for(const id of ['napa','willamette','sonoma'] as const){
  const layers=avaLayers(REGIONS[id],true,['ava-9-134']);
  const parent=layers.find(l=>l.id==='ava-parent-label')!;
  const local=layers.find(l=>l.id==='ava-label')!;
  expect('filter' in parent && parent.filter).toEqual(['boolean',['get','broad'],false]);
  expect(parent.maxzoom).toBe(10.5);expect(local.minzoom).toBe(8);
  expect(layers.find(l=>l.id==='ava-fill')?.paint).toEqual({'fill-opacity':0});
  const fill=layers.find(l=>l.id==='ava-region-fill')?.paint;
  expect(fill).toMatchObject({'fill-color':['match',['get','region'],'napa','#b46149','sonoma','#c99850','willamette','#a35e71',...Object.values(US_REGIONS).flatMap(r=>[r.id,r.avaColor]),'#a6a09a']});
  expect(fill).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],8,.43,9,.42,13,.25,17,.1]});
  expect(layers.find(l=>l.id==='ava-selected-fill')).toBeUndefined(); // Shared retained selection fill replaces regional stacking.
  expect(avaLayers(REGIONS[id],false,[]).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
});
it('uses readable ink on the light basemap and no white hover outline',()=>{
 const layers=avaLayers(REGIONS.napa,true,[],'plan');
 expect(JSON.stringify(layers.find(l=>l.id==='ava-outline')?.paint)).toContain('["get","region"]');
 expect(JSON.stringify(layers.find(l=>l.id==='ava-label')?.paint)).toContain('"text-halo-color":"#f3ede2"');
 expect(layers.find(l=>l.id==='ava-hover')?.paint).toMatchObject({'line-width':1.6});
});

import { vineyardLayers } from './map/style';
it('keeps fine vineyard outlines thin and uses point-only names',()=>{
 const layers=vineyardLayers(true,['test'],'satellite');
 expect(layers.find(l=>l.id==='vineyard-line')?.minzoom).toBe(12);
 expect(JSON.stringify(layers.find(l=>l.id==='vineyard-line')?.paint)).toContain('12,0.5,17,1.4');
 const label=layers.find(l=>l.id==='vineyard-label')!;
 expect('filter' in label && label.filter).toEqual(['all',['==',['geometry-type'],'Point'],['any',['==',['get','location_method'],'area-estimate'],['>=',['zoom'],['match',['get','region'],'barolo',13,'barbaresco',13,'chianti-classico',13,'etna',13,'montalcino',13,'bolgheri',13,'montepulciano',13,'alto-adige',13,'soave',13,'valpolicella',13,'conegliano-valdobbiadene',13,'franciacorta',13,12]]]]);
 expect(vineyardLayers(false,[],'plan').filter(l=>!['vineyard-pick','vineyard-point-pick'].includes(l.id)).every(l=>l.layout?.visibility==='none')).toBe(true);
});

it("does not hide AVAs when navigating from another region",()=>{
 expect(avaLayers(REGIONS.burgundy,true,[])).toEqual(avaLayers(REGIONS.napa,true,[]));
 for(const layer of avaLayers(REGIONS.napa,true,[]).filter(l=>["ava-fill","ava-outline","ava-outline-casing"].includes(l.id))) expect("filter" in layer ? layer.filter : undefined).toBeUndefined();
});

import { vineyardPickFilter } from './map/style';
it('shows named vineyards before selection and preserves canonical point/outline picks',()=>{
 const layers=vineyardLayers(true,['named-test'],'plan');
 expect(layers.find(l=>l.id==='vineyard-label')?.minzoom).toBe(9);
 const dot=layers.find(l=>l.id==='vineyard-dot')!;
 expect('filter' in dot && dot.filter).toEqual(['all',['==',['get','location_kind'],'point'],['any',['==',['get','location_method'],'area-estimate'],['>=',['zoom'],['match',['get','region'],'barolo',13,'barbaresco',13,'chianti-classico',13,'etna',13,'montalcino',13,'bolgheri',13,'montepulciano',13,'alto-adige',13,'soave',13,'valpolicella',13,'conegliano-valdobbiadene',13,'franciacorta',13,12]]]]);
 const pick=layers.find(l=>l.id==='vineyard-pick')!;
 expect('filter' in pick && pick.filter).toEqual(['all',['!=',['geometry-type'],'Point'],vineyardPickFilter(['named-test'])]);
 expect(vineyardPickFilter(['named-test'])).toContainEqual(['in',['coalesce',['get','catalog_id'],''],['literal',['named-test']]]);
});

it('marks registered estimates on the map and translates their uncertainty notice',()=>{
 const label=vineyardLayers(true,[],'plan').find(l=>l.id==='vineyard-label');
 expect(JSON.stringify(label?.layout)).toContain('map-registration');
 expect(JSON.stringify(label?.layout)).toContain('≈ ');
 setLocale('en');
 for(const message of ['공식 지도와 공공 지리 자료를 대조한 추정 대표점입니다. GPS 실측점이 아니며 오차 범위는 참고용 추정입니다.','추정 위치 오차:'])expect(translate(message)).not.toMatch(/[가-힣]/);
});

it('translates the county field extent limitation without implying ownership',()=>{
 setLocale('en');
 const note=translate('밭 이름과 나파 카운티의 활성 와인용 포도 재배 등록 구역을 대조했습니다. 등록 구역은 해당 밭 전체·실제 식재 범위·지적 필지·소유 경계와 다를 수 있습니다.');
 expect(note).not.toMatch(/[가-힣]/);
 expect(note).toMatch(/ownership/);
});

it('distinguishes candidate-area centres from located vineyard estimates',()=>{
 const layers=vineyardLayers(true,[],'plan');
 const label=layers.find(l=>l.id==='vineyard-label');
 const dot=layers.find(l=>l.id==='vineyard-dot');
 expect(JSON.stringify(label?.layout)).not.toContain('? ');
 expect(JSON.stringify(label?.layout)).not.toContain('area-estimate');
 expect(JSON.stringify(label?.layout)).toContain('≈ ');
 expect(JSON.stringify(dot?.paint)).toContain('area-estimate');
 expect(dot?.paint).toMatchObject({'circle-opacity':['case',['==',['get','location_method'],'area-estimate'],0,1]});
 expect(JSON.stringify(label?.layout)).toContain('location_label');
 setLocale('en');
 expect(translate('후보 범위 반경:')).toBe('Candidate-area radius:');
 expect(translate('포도밭은 수록된 구역만 표시합니다. 소유 경계가 아닙니다. 빈 원은 위치 미확인 지역 추정입니다.')).toBe('Only included vineyard areas are shown, not ownership boundaries. An open circle marks an unverified candidate-area estimate.');
});
