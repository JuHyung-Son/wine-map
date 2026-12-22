import {expect,it,vi} from 'vitest';
import type {FilterSpecification,Map as MLMap} from 'maplibre-gl';
import {applyProducerVisibility,lowDensityRegions,producerScaleVisible} from './producerScale';

function fixture(distance:number, zoom=8) {
 const visibility=new Map<string,string>();
 let filter:FilterSpecification|undefined;
 const map={
  getContainer:()=>({clientWidth:1440,clientHeight:900}),
  unproject:vi.fn(()=>({distanceTo:()=>distance})),
  getZoom:()=>zoom,
  getLayer:()=>true,
  getLayoutProperty:(id:string)=>visibility.get(id),
  setLayoutProperty:(id:string,_key:string,value:string)=>visibility.set(id,value),
  getFilter:()=>filter,
  setFilter:(_id:string,value:FilterSpecification)=>{filter=value;},
 } as unknown as MLMap;
 return {map,visibility,move:(metres:number,z:number)=>{distance=metres;zoom=z;}};
}

it('counts the full catalog per region, with 100 already dense',()=>{
 const catalog=(region:string,n:number)=>Array.from({length:n},()=>({region}));
 expect(lowDensityRegions([...catalog('a',99),...catalog('b',100),...catalog('c',101),...catalog('d',1)]))
  .toEqual(new Set(['a','d']));
});

it('uses the same 90 px metric scale as the UI for the strict 2 km cutoff',()=>{
 for(const [metres,visible] of [[999,true],[1999,true],[2000,false],[3999,false]] as const){
  const {map}=fixture(metres);
  expect(producerScaleVisible(map)).toBe(visible);
  expect(map.unproject).toHaveBeenCalledWith([675,450]);
  expect(map.unproject).toHaveBeenCalledWith([765,450]);
 }
});

it('switches between world, sparse dots and detail, respecting the toggle at every scale',()=>{
 const {map,visibility,move}=fixture(50000);
 const overview=['==',['get','region'],'galicia'];
 const check=(dots:string,others:string)=>{
  expect(Object.fromEntries(visibility)).toEqual({
   'domaine-dot':dots,'domaine-label':others,'domaine-registration':others,
   'chateau-dot':others,'chateau-label':others,
  });
 };
 for(const [metres,zoom] of [[50000,5.99],[45000,6],[2000,11],[1999,11],[2000,11],[50000,5]] as const){
  move(metres,zoom);
  applyProducerVisibility(map,true,'galicia');
  if(metres<2000){
   check('visible','visible');
   expect(map.getFilter('domaine-dot')).not.toEqual(overview);
   expect(JSON.stringify(map.getFilter('domaine-dot'))).toContain('min_display_zoom');
  }else if(zoom>=6){
   check('visible','none');
   expect(map.getFilter('domaine-dot')).toEqual(overview);
  }else check('none','none');
  applyProducerVisibility(map,false,'galicia');
  check('none','none');
 }
});

it('retargets overview dots at the same zoom and hides them without a sparse region',()=>{
 const {map,visibility,move}=fixture(25000);
 const setFilter=vi.spyOn(map,'setFilter');
 for(const region of ['galicia','alsace']){
  applyProducerVisibility(map,true,region);
  expect(map.getFilter('domaine-dot')).toEqual(['==',['get','region'],region]);
  applyProducerVisibility(map,true,region);
 }
 expect(setFilter).toHaveBeenCalledTimes(2);
 applyProducerVisibility(map,true,undefined);
 expect(visibility.get('domaine-dot')).toBe('none');
 move(1999,12);
 applyProducerVisibility(map,true,undefined);
 expect(visibility.get('domaine-dot')).toBe('visible');
 expect(JSON.stringify(map.getFilter('domaine-dot'))).not.toContain('region');
});
