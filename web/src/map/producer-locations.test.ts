import {expect,it} from 'vitest';
import {compose,EMPTY_FC,EMPTY_PICK,type Overlays} from './style';
import {DEFAULT_LAYERS} from './extraLayers';
import {REGIONS} from '../regions';

it('keeps global producer markers and their source credits on US and French maps',()=>{
 for(const config of [REGIONS.napa,REGIONS.sonoma,REGIONS.willamette,REGIONS.burgundy,REGIONS.champagne]){
  const overlays:Overlays={origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:EMPTY_PICK,layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC,config};
  const style=compose({version:8,sources:{},layers:[]},"atlas",overlays);
  expect(style.sources.domaines).toMatchObject({attribution:expect.stringContaining('OpenStreetMap')});
  expect(style.sources.domaines).toMatchObject({attribution:expect.stringContaining('Napa County')});
  expect(style.layers.find(l=>l.id==='domaine-dot')?.layout?.visibility).toBe('visible');
  expect(style.layers.findIndex(l=>l.id==='domaine-registration')).toBeGreaterThan(style.layers.findIndex(l=>l.id==='domaine-label'));
 }
});

it('enables producer locations by default',()=>{expect(DEFAULT_LAYERS.domaines).toBe(true);});

it('keeps other producers clickable while highlights are selected',()=>{
 const o:Overlays={origin:'',selected:null,terrain:false,regions:EMPTY_FC,analysis:'none',compare:[],profile:EMPTY_FC,pick:{...EMPTY_PICK,climats:['chosen']},layers:DEFAULT_LAYERS,chateaux:EMPTY_FC,domaines:EMPTY_FC};
 const style=compose({version:8,sources:{},layers:[]},'satellite',o);
 for(const id of ['domaine-dot','domaine-label','chateau-dot','chateau-label'])expect(style.layers.find(l=>l.id===id)).not.toHaveProperty('filter',['==',['get','id'],'__none__']);
 for(const id of ['pick-point','pick-label','selection-outline','selection-fill']) {
  const layer=style.layers.find(l=>l.id===id);
  expect(layer).toBeDefined();expect(layer?.minzoom).toBe(id==='selection-outline' ? 10 : undefined);expect(layer?.maxzoom).toBeUndefined();
 }
});
