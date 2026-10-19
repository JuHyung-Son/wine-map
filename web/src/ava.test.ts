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
it('paints each dissolved region once and keeps original AVAs as hit targets',()=>{
 for(const id of ['napa','willamette','sonoma'] as const){
  const layers=avaLayers(REGIONS[id],true,['ava-9-134']);
  const parent=layers.find(l=>l.id==='ava-parent-label')!;
  const local=layers.find(l=>l.id==='ava-label')!;
  expect('filter' in parent && parent.filter).toEqual(['boolean',['get','broad'],false]);
  expect(parent.maxzoom).toBe(10.5);expect(local.minzoom).toBe(8);
  expect(layers.find(l=>l.id==='ava-fill')?.paint).toEqual({'fill-opacity':0});
  const fill=layers.find(l=>l.id==='ava-region-fill')?.paint;
  expect(fill).toMatchObject({'fill-color':['match',['get','region'],'napa','#c66b4d','sonoma','#d78b4d','willamette','#ae7957','#888888']});
  expect(fill).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],7,.42,9,.42,13,.25,17,.1]});
  expect(layers.find(l=>l.id==='ava-selected-fill')?.paint).toMatchObject({'fill-opacity':0.14});
  expect(avaLayers(REGIONS[id],false,[]).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
});
it('uses readable ink on the light basemap and no white hover outline',()=>{
 const layers=avaLayers(REGIONS.napa,true,[],'plan');
 expect(JSON.stringify(layers.find(l=>l.id==='ava-outline')?.paint)).toContain('["get","region"]');
 expect(JSON.stringify(layers.find(l=>l.id==='ava-label')?.paint)).toContain('"text-halo-color":"#fffdf9"');
 expect(layers.find(l=>l.id==='ava-hover')?.paint).toMatchObject({'line-width':1.6});
});

import { vineyardLayers } from './map/style';
it('keeps fine vineyard outlines thin and uses point-only names',()=>{
 const layers=vineyardLayers(true,['test'],'satellite');
 expect(layers.find(l=>l.id==='vineyard-line')?.minzoom).toBe(12);
 expect(JSON.stringify(layers.find(l=>l.id==='vineyard-line')?.paint)).toContain('12,0.5,17,1.4');
 const label=layers.find(l=>l.id==='vineyard-label')!;
 expect('filter' in label && label.filter).toEqual(['==',['geometry-type'],'Point']);
 expect(vineyardLayers(false,[],'plan').every(l=>l.layout?.visibility==='none')).toBe(true);
});

it("does not hide AVAs when navigating from another region",()=>{
 expect(avaLayers(REGIONS.burgundy,true,[])).toEqual(avaLayers(REGIONS.napa,true,[]));
 for(const layer of avaLayers(REGIONS.napa,true,[]).filter(l=>["ava-fill","ava-outline","ava-outline-casing"].includes(l.id))) expect("filter" in layer ? layer.filter : undefined).toBeUndefined();
});
