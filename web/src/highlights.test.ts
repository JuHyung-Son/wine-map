import {expect,it} from 'vitest';
import {mergeHighlights,hasHighlight} from './highlights';
import {EMPTY_PICK} from './map/style';
const producer=(id:string,x:number)=>({...EMPTY_PICK,point:{type:'FeatureCollection' as const,features:[{type:'Feature' as const,properties:{name:id},geometry:{type:'Point' as const,coordinates:[x,1]}}]}});
it('keeps N fields, N producers and N regions together without duplicates',()=>{
 const picks=[{...EMPTY_PICK,climats:['a','b'],ava:['r1','r2']},producer('p1',1),producer('p2',2)];
 const merged=mergeHighlights([...picks,picks[0],picks[1]]);
 expect(merged.climats).toEqual(['a','b']);expect(merged.ava).toEqual(['r1','r2']);expect(merged.point.features).toHaveLength(2);
 expect(hasHighlight(merged)).toBe(true);
 expect(mergeHighlights(picks.slice(1)).climats).toEqual([]);
 expect(hasHighlight(mergeHighlights([]))).toBe(false);
 expect(EMPTY_PICK.point.features).toHaveLength(0);
});
