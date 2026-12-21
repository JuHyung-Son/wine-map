import {expect,it} from 'vitest';
import {CARTOGRAPHY as C} from './cartography';
import {avaLayers,vineyardLayers,compose,EMPTY_FC,EMPTY_PICK,type Overlays} from './style';
import {DEFAULT_LAYERS} from './extraLayers';
import {champagneLayers} from './champagneLayers';
import {REGIONS} from '../regions';
it('shares selected boundary semantics between AVAs, Champagne and vineyards',()=>{
 for(const layer of [avaLayers(REGIONS.sonoma,true,[]).find(l=>l.id==='ava-pick'),vineyardLayers(true,[],'satellite').find(l=>l.id==='vineyard-pick'),champagneLayers(true,[],true).find(l=>l.id==='cp-pick')]){
  expect(layer?.paint).toMatchObject({'line-color':C.selected,'line-width':C.selectedWidth});
 }
});
it('preserves Burgundy strength and strengthens only Champagne satellite fills',()=>{
 const overlays:Overlays={origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
 const style=compose({version:8,sources:{},layers:[]},'satellite',overlays);
 const fill=style.layers.find(l=>l.id==='aoc-fill');
 expect(fill?.type==='fill' && fill.paint?.['fill-opacity']).toContainEqual(['*',['match',['get','g'],3,0.6,2,0.48,1,0.36,0],['number',['global-state','fillScale']]]);
 expect(champagneLayers(true,[],true).find(l=>l.id==='cp-commune')?.paint).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],8,.52,12,.32,15,.14]});
 expect(champagneLayers(true,[],false).find(l=>l.id==='cp-commune')?.paint).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],8,.32,12,.18,15,.08]});
});

import { BURGUNDY_PALETTE } from './cartography';
import { RHONE_CATEGORIES } from '../rhone';
import { districts, communeColor, districtFeatures } from '../champagneGuide';
import { gradeColor } from '../grades';
import { areaLayers } from './extraLayers';
it('shares the approved Burgundy hues with legends without changing classification membership',()=>{
 expect(gradeColor).toEqual({regional:BURGUNDY_PALETTE.straw,village:BURGUNDY_PALETTE.ochre,premier:BURGUNDY_PALETTE.clay,grand:BURGUNDY_PALETTE.wine});
 expect(Object.values(RHONE_CATEGORIES).map(c=>c.color)).toEqual([BURGUNDY_PALETTE.straw,BURGUNDY_PALETTE.ochre,BURGUNDY_PALETTE.clay,BURGUNDY_PALETTE.wine,BURGUNDY_PALETTE.rose,BURGUNDY_PALETTE.mutedWine]);
 expect(districts).toHaveLength(7);

 expect(communeColor('unclassified')).toBe('#a6a09a');
 expect(areaLayers(true,DEFAULT_LAYERS).find(l=>l.id==='rh-fill')?.paint).toMatchObject({'fill-opacity':['interpolate',['linear'],['zoom'],7,.52,11,.48,14,.24,17,.08]});
});

it('keeps the four Burgundy grades and three district accents distinct',()=>{
 expect(BURGUNDY_PALETTE).toEqual({straw:'#d9c89e',ochre:'#c99850',clay:'#b46149',wine:'#7a1631',bronze:'#aa7a3c',rose:'#cf907e',mutedWine:'#a35e71'});
});

it('uses the same Champagne district colours in geography and legends',()=>{
 expect(Object.fromEntries(districts.map(d=>[d.id,d.color]))).toEqual({montagne:'#708ca0',marne:'#537b70',blancs:'#a8ab73',bar:'#a35e71',sezanne:'#937788',vitryat:'#cf907e',montgueux:'#9bb2ba'});
 expect(REGIONS.champagne.areaLegend.items.slice(0,7)).toEqual(districts.map(d=>[d.color,d.ko]));
 for(const locale of ['ko','en'])expect(districtFeatures(locale).features.map(f=>f.properties?.color)).toEqual(districts.map(d=>d.color));
 expect(gradeColor.grand).toBe('#7a1631');
});

it('shows Burgundy default solid boundaries only from the 1 km overview scale',()=>{
 const o:Overlays={origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
 for(const base of ['satellite','atlas','plan'] as const){
  const style=compose({version:8,sources:{},layers:[]},base,o);
  const line=style.layers.find(l=>l.id==='aoc-outline');
  if(line?.type!=='line')throw Error('missing outline');
  expect(line.minzoom).toBe(11.5);
  expect(line.paint?.['line-dasharray']).toBeUndefined();
  expect(style.layers.find(l=>l.id==='aoc-fill')?.minzoom).toBeUndefined();
 }
});


it('keeps all terrain drapes below labels and markers across regions and backgrounds',()=>{
 const draped=new Set(['background','fill','line','raster','hillshade','color-relief']);
 for(const config of Object.values(REGIONS))for(const base of ['satellite','atlas','plan'] as const){
  const o:Overlays={config,origin:'',selected:null,terrain:true,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
  const style=compose({version:8,sources:{},layers:[]},base,o);
  const firstLabel=style.layers.findIndex(l=>!draped.has(l.type));
  expect(firstLabel).toBeGreaterThan(0);
  expect(style.layers.slice(firstLabel).every(l=>!draped.has(l.type))).toBe(true);
  const ids=style.layers.map(l=>l.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.indexOf('aoc-fill')).toBeLessThan(ids.indexOf('aoc-selected'));
  expect(ids.indexOf('priorat-classified-fill')).toBeLessThan(ids.indexOf('priorat-classified-pick'));
 }
});

it('keeps selected vineyard points visible when the normal vineyard overlay is disabled or styles rebuild',()=>{
 const layers=vineyardLayers(false,['chosen'],'satellite');
 for(const id of ['vineyard-fill','vineyard-line','vineyard-dot','vineyard-label'])
  expect(layers.find(l=>l.id===id)?.layout?.visibility).toBe('none');
 for(const id of ['vineyard-pick','vineyard-point-pick'])
  expect(layers.find(l=>l.id===id)?.layout?.visibility).toBe('visible');
});
