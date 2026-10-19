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
it('separates overall and local AVA labels, colors and zoom ranges',()=>{
 for(const id of ['napa','willamette'] as const) {
  const layers=avaLayers(REGIONS[id],true,['ava-9-134']);
  const parent=layers.find(l=>l.id==='ava-parent-label')!;
  const local=layers.find(l=>l.id==='ava-label')!;
  expect(JSON.stringify(parent)).toContain(REGIONS[id].parentAVA);
  expect(parent.maxzoom).toBe(12.5);
  expect("source" in parent && parent.source).toBe("ava-region-label");
  expect("source" in local && local.source).toBe("ava-region-label");
  expect(local.minzoom).toBe(10);
  expect(JSON.stringify(parent.paint)).toContain('11.5,1,12.5,0');
  expect(JSON.stringify(local.paint)).toContain('10,0,10.5,1');
  expect(JSON.stringify(local)).toContain('["!",["in"');
  const fill=layers.find(l=>l.id==='ava-fill')!;
  expect(JSON.stringify(fill.paint)).toContain('"#ffc857","#55e6ff"');
  expect(JSON.stringify(fill.paint)).toContain('10.5,["case"');
  expect(avaLayers(REGIONS[id],false,[]).filter(l=>['ava-fill','ava-outline-casing','ava-outline','ava-parent-label','ava-label'].includes(l.id)).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
 setLocale('en');
 expect(translate('전체 AVA')).toBe('Overall AVA');
 expect(translate('하위·중첩 AVA')).not.toMatch(/[가-힣]/);
});
it('uses dark outlines and a light halo on the light basemap',()=>{
 const layers=avaLayers(REGIONS.napa,true,[],'plan');
 const outline=layers.find(l=>l.id==='ava-outline')!;
 const label=layers.find(l=>l.id==='ava-label')!;
 expect(JSON.stringify(outline.paint)).toContain('"#986000","#006d88"');
 expect(JSON.stringify(label.paint)).toContain('"text-halo-color":"#fff"');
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
 for(const layer of avaLayers(REGIONS.napa,true,[]).filter(l=>l.type==="fill" || ["ava-outline","ava-outline-casing"].includes(l.id))) expect("filter" in layer ? layer.filter : undefined).toBeUndefined();
});
