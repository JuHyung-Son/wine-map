import { expect, it } from 'vitest';
import { areaLayers, DEFAULT_LAYERS } from './extraLayers';
import { champagneLayers } from './champagneLayers';
import { avaLayers } from './style';
import { REGIONS } from '../regions';
it('keeps fine AOC boundaries visible with the same opacity and their own hues',()=>{
 for (const sat of [true,false]) {
  const layers=areaLayers(sat,DEFAULT_LAYERS);
  const rh=layers.find(l=>l.id==='rh-outline')!;
  const bx=layers.find(l=>l.id==='bx-outline')!;
  expect(rh.minzoom).toBe(10);
  expect(layers.find(l=>l.id==='rh-outer-outline')).toBeUndefined();
  expect(rh.paint).toMatchObject({'line-opacity':.85,'line-width':['interpolate',['linear'],['zoom'],7,.45,11,1,14,1.25]});
  expect(bx.paint).toMatchObject({'line-opacity':['interpolate',['linear'],['zoom'],8,.65,11,.85,13,.95]});
  expect(JSON.stringify(rh.paint)).toContain('"c"');
  if(sat)expect(JSON.stringify(rh.paint)).toContain('#fff9ed');
  expect(areaLayers(sat,{...DEFAULT_LAYERS,grades:false}).filter(l=>['rh-outline','bx-outline'].includes(l.id)).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
});
it('separates broad commune boundaries from fine cadastral boundaries on both basemaps',()=>{
 for(const sat of [true,false]) {
  const layers=champagneLayers(true,[],sat);
  expect(layers.find(l=>l.id==='cp-commune-outline')?.paint).toMatchObject({'line-width':['interpolate',['linear'],['zoom'],8,.9,12,1.5]});
  expect(layers.find(l=>l.id==='cp-lieu-outline')).toMatchObject({minzoom:14,paint:{'line-width':1}});
  expect(layers.find(l=>l.id==='cp-parcel-line')).toMatchObject({minzoom:17,paint:{'line-width':.8}});
  expect(layers.find(l=>l.id==='cp-commune-outline-casing')?.paint).toMatchObject({'line-color':sat?'#332c28':'#f3ede2'});
  expect(champagneLayers(false,[],sat).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
 // Leaf strokes keep the Oregon boost. Containing AVAs fade instead of using that weight.
 const outline=JSON.stringify(avaLayers(REGIONS.napa,true,[]).find(l=>l.id==='ava-outline')?.paint);
 expect(outline).toContain('["+",1.2,["match",["get","region"],"willamette",0.45,0]]');
 expect(outline).toContain('"broad"');
});

import { extraLabelLayers } from './extraLayers';
it('limits bilingual Rhône lettering to detail zoom',()=>{
 const label=extraLabelLayers(true,DEFAULT_LAYERS).find(l=>l.id==='rh-label');
 expect(label?.layout).toMatchObject({
  'text-field':['step',['zoom'],['coalesce',['get','ko'],['upcase',['get','n']]],10,['format',['upcase',['get','n']],{},'\n',{},['get','ko'],{'font-scale':.85}]],
  'text-font':['literal',['Source Sans Pro Semibold']],
  'text-size':['interpolate',['linear'],['zoom'],8,10,13,13],
  'text-letter-spacing':.06,
 });
 expect(label?.paint).toMatchObject({'text-color':'#fff9ed','text-halo-width':1.6});
});

it('only overrides Oregon satellite boundary colour, preserving the original casing',()=>{
 const layers=avaLayers(REGIONS.napa,true,[]);
 const paint=layers.find(l=>l.id==='ava-outline')!.paint!;
 expect(paint).toHaveProperty('line-color',['match',['get','region'],'willamette','#d9c89e',expect.any(Array)]);
 const casing=layers.find(l=>l.id==='ava-outline-casing')?.paint as {['line-color']:string;['line-opacity']:unknown[]};
 expect(casing?.['line-color']).toBe('#332c28');
 expect(JSON.stringify(casing?.['line-opacity'])).toContain('["case",["boolean",["get","broad"],false],0.2,0.38]');
 expect(JSON.stringify(casing?.['line-opacity'])).toContain('["case",["boolean",["get","broad"],false],0,0.32]');
 expect(REGIONS.napa.avaBoundaryColor).toBeUndefined();
 expect(REGIONS.sonoma.avaBoundaryColor).toBeUndefined();
 expect(JSON.stringify(avaLayers(REGIONS.willamette,true,[],"atlas"))).not.toContain('#d9c89e');
});

it('adds only a small Oregon internal stroke boost, not a heavier casing',()=>{
 expect(REGIONS.willamette.avaBoundaryWidthBoost).toBe(.45);
 expect(REGIONS.napa.avaBoundaryWidthBoost).toBeUndefined();
 expect(REGIONS.sonoma.avaBoundaryWidthBoost).toBeUndefined();
 const plan=avaLayers(REGIONS.willamette,true,[],"atlas").find(l=>l.id==='ava-outline')!;
 expect(JSON.stringify(plan.paint)).not.toContain('0.45');
});
