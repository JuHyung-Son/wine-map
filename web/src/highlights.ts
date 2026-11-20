import {EMPTY_PICK, type Pick} from './map/style';

export interface KeptHighlight {key:string; name:string; pick:Pick}
const fields = ['climats','lieuxdits','bordeaux','rhone','france','ava','priorat','vineyard','champagne','communes','geography'] as const;
export function mergeHighlights(picks:Pick[]):Pick {
 const merged:Pick={...EMPTY_PICK,point:{type:'FeatureCollection',features:[]}};
 for(const field of fields) merged[field]=[...new Set(picks.flatMap(p=>p[field]??[]))];
 const points=new Map(picks.flatMap(p=>p.point.features).map(f=>[JSON.stringify(f.geometry),f]));
 merged.point.features=[...points.values()];
 return merged;
}
export function hasHighlight(pick:Pick):boolean {
 return pick.point.features.length>0 || fields.some(field=>!!pick[field]?.length);
}
