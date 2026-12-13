import {expect,it} from 'vitest';
import type {FeatureCollection,Polygon} from 'geojson';
import {dissolveAVARegions, isParentAVA} from './avaGeometry';
import {specificAVAs} from './avaSelection';
const box=(region:string,x:number,w:number):FeatureCollection<Polygon>['features'][number]=>({type:'Feature',properties:{region},geometry:{type:'Polygon',coordinates:[[[x,0],[x+w,0],[x+w,2],[x,2],[x,0]]]}});
it('dissolves same-region overlap into one coverage without altering source polygons',()=>{
 const source:FeatureCollection<Polygon>={type:'FeatureCollection',features:[box('napa',0,2),box('napa',1,2),box('sonoma',0,1)]};
 const before=JSON.stringify(source);
 const result=dissolveAVARegions(source);
 expect(result.features.map(f=>f.properties?.region)).toEqual(['napa','sonoma']);
 const ring=result.features[0].geometry.coordinates[0][0];
 const area=Math.abs(ring.slice(1).reduce((sum,p,i)=>sum+ring[i][0]*p[1]-p[0]*ring[i][1],0))/2;
 expect(area).toBe(6); // 4 + 4 - 2, not a double wash over the intersection.
 expect(JSON.stringify(source)).toBe(before);
});
it('fills leaves only so a containing parent does not add a second wash',()=>{
 const parent=box('napa',0,4); parent.properties={region:'napa',broad:true};
 const leaf=box('napa',1,1); leaf.properties={region:'napa',broad:false};
 const other=box('sonoma',0,1); other.properties={region:'sonoma',broad:'true'};
 const result=dissolveAVARegions({type:'FeatureCollection',features:[parent,leaf,other]});
 expect(result.features.map(f=>f.properties?.region)).toEqual(['napa']);
 const ring=result.features[0].geometry.coordinates[0][0];
 const area=Math.abs(ring.slice(1).reduce((sum,p,i)=>sum+ring[i][0]*p[1]-p[0]*ring[i][1],0))/2;
 expect(area).toBe(2);
 expect(isParentAVA(parent)).toBe(true);
 expect(isParentAVA(leaf)).toBe(false);
 expect(dissolveAVARegions({type:'FeatureCollection',features:[parent]}).features).toEqual([]);
});
it('preserves coverage holes and empty data',()=>{
 const source:FeatureCollection<Polygon>={type:'FeatureCollection',features:[box('napa',0,4)]};
 source.features[0].geometry.coordinates.push([[1,.5],[1,1.5],[2,1.5],[2,.5],[1,.5]]);
 expect(dissolveAVARegions(source).features[0].geometry.coordinates[0]).toHaveLength(2);
 expect(dissolveAVARegions({type:'FeatureCollection',features:[]}).features).toEqual([]);
});
const napa={id:'napa',name:'Napa Valley',within:['North Coast']};
const rutherford={id:'rutherford',name:'Rutherford',within:['Napa Valley','North Coast']};
const carneros={id:'carneros',name:'Los Carneros',within:['North Coast']};
it('opens contained AVAs directly rather than offering their ancestors',()=>{
 expect(specificAVAs([napa,rutherford,rutherford])).toEqual([rutherford]);
});
it('retains genuinely overlapping choices while deduplicating clipped features',()=>{
 expect(specificAVAs([napa,carneros,napa])).toEqual([napa,carneros]);
 expect(specificAVAs([napa,rutherford,carneros])).toEqual([rutherford,carneros]);
 expect(specificAVAs([])).toEqual([]);
});
it('selects a leaf under an overlapping parent and keeps a parent click outside any leaf',()=>{
 const parent={id:'rrv',name:'Russian River Valley',within:['Northern Sonoma'],broad:true};
 const leaf={id:'alex',name:'Alexander Valley',within:['Northern Sonoma'],broad:false};
 const peer={id:'pine',name:'Pine Mountain-Cloverdale Peak',within:['North Coast'],broad:false};
 expect(specificAVAs([parent,leaf])).toEqual([leaf]);
 expect(specificAVAs([leaf,peer])).toEqual([leaf,peer]);
 expect(specificAVAs([parent,{id:'ns',name:'Northern Sonoma',within:['North Coast'],broad:true}])).toEqual([parent]);
});
