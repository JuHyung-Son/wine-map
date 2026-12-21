import { PALETTE as P } from "./map/cartography";
import { translate } from "./locale";
import availability from "../../content/champagne-availability.json";
import membership from "../../content/champagne-districts.json";
import guide from "../../content/champagne-guide.json";
import crusCatalog from "../../content/champagne-crus.json";
import type { BBox } from "./tree";
import type { FeatureCollection, Point } from "geojson";
const districtColors: Record<string, string> = {
 montagne: P.slate, marne: P.pine, blancs: P.olive,
 bar: P.mutedWine, sezanne: P.mauve, vitryat: P.rose, montgueux: P.blueGrey,
};
export const districts = guide.districts.map(d => ({...d, color: districtColors[d.id]}));
export interface VillageGuide {ko?:string;summary_ko?:string;summary_en?:string;source?:string;designation?:string}
export const villages: Record<string,VillageGuide> = guide.villages;
export const classificationSource = guide.classification_source;
export const designationSource = guide.designation_source;
export const CRU_COLORS = {"Grand Cru": P.wine, "Premier Cru": P.ochre};
export const cruDesignationSource = crusCatalog.source;
export type CruVillage = (typeof crusCatalog.villages)[number];
export const cruVillages: CruVillage[] = crusCatalog.villages;
const cruById = new Map(cruVillages.map(v => [v.id, v]));
export function cruVillage(id: string) {
 return cruById.get(id);
}
export function cruBBox(id: string): BBox | undefined {
 const b = cruVillage(id)?.bbox;
 return b && b.length === 4 ? b as BBox : undefined;
}
export function placeName(name:string) {
 return name.toLocaleLowerCase("fr").replace(/(^|[\s-])\p{L}/gu, s=>s.toLocaleUpperCase("fr")).replace(/\bD'/g,"d’");
}
export function communeName(name:string) {
 return placeName(name);
}
export function districtFeatures(locale:string):FeatureCollection<Point> {
 return {type:"FeatureCollection",features:districts.map(d=>({type:"Feature",geometry:{type:"Point",coordinates:d.center},properties:{id:d.id,name:d.name,primary:d.primary,color:d.color,label:locale==="ko"?d.ko:locale==="ja"?translate(d.ko):d.name}}))};
}
export const districtBox = (id:string) => districts.find(d=>d.id===id)?.bbox as BBox | undefined;

// Only sourced commune membership is colored; camera bounds are not region boundaries.
export function communeMembership(id:string) {
 return (membership.communes as Record<string,{district:string;source:string}>)[id];
}
export function communeDistrict(id:string) {
 return districts.find(d=>d.id===communeMembership(id)?.district);
}
export function communeColor(id:string) {
 return communeDistrict(id)?.color ?? P.stone;
}
export const districtMembershipSource = membership.source;

export function mergedCommune(id:string) {
 return (availability.merged as Record<string,{replacement:string}>)[id]?.replacement;
}
export function communeUnavailableLabel(id:string) {
 return availability.no_displayable_parcels.includes(id) ? "표시할 필지 없음" : "데이터 미제공";
}
