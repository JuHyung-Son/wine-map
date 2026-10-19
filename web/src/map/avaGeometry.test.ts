import {expect,it} from 'vitest';
import type {FeatureCollection,Polygon} from 'geojson';
import {dissolveAVARegions} from './avaGeometry';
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
