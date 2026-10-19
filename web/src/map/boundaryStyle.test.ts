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
  expect(rh.paint).toMatchObject({'line-opacity':['interpolate',['linear'],['zoom'],8,.65,11,.85,13,.95]});
  expect(bx.paint).toMatchObject({'line-opacity':['interpolate',['linear'],['zoom'],8,.65,11,.85,13,.95]});
  expect(JSON.stringify(rh.paint)).toContain(sat?'#ffffff':'#803247');
  expect(areaLayers(sat,{...DEFAULT_LAYERS,grades:false}).filter(l=>['rh-outline','bx-outline'].includes(l.id)).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
});
it('separates broad commune boundaries from fine cadastral boundaries on both basemaps',()=>{
 for(const sat of [true,false]) {
  const layers=champagneLayers(true,[],sat);
  expect(layers.find(l=>l.id==='cp-commune-outline')?.paint).toMatchObject({'line-width':['interpolate',['linear'],['zoom'],8,.9,12,2]});
  expect(layers.find(l=>l.id==='cp-parcel-line')?.paint).toMatchObject({'line-width':['interpolate',['linear'],['zoom'],12,.5,17,1.6]});
  expect(layers.find(l=>l.id==='cp-commune-outline-casing')?.paint).toMatchObject({'line-color':sat?'#17232b':'#fff'});
  expect(champagneLayers(false,[],sat).every(l=>l.layout?.visibility==='none')).toBe(true);
 }
 // Approved large AVA stroke widths must not be reduced to parcel widths.
 expect(JSON.stringify(avaLayers(REGIONS.napa,true,[]).find(l=>l.id==='ava-outline')?.paint)).toContain(',3,2]');
});
