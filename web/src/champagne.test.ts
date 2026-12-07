import { expect, it } from "vitest";
import { champagneLayers, champagneSources } from "./map/champagneLayers";
import { REGIONS, regionOf } from "./regions";
it("keeps cadastral parcels separate from AOC and uses its own IGN terrain", () => {
 expect(regionOf("parcel")).toBe("champagne");
 expect(REGIONS.champagne.chips).not.toContain("appellations");
 expect(REGIONS.champagne.terrain).toEqual({ view3d: true, dem: true, analysis: false, profile: false });
 expect(REGIONS.champagne.elevation?.tiles).toBe("/tiles/france-terrain/champagne/{z}/{x}/{y}.png");
 expect(REGIONS.champagne.areaLegend.note).toBe("공식 AOC 경계가 아닙니다");
});
it("starts empty, highlights only the selected parcel and respects layer toggle", () => {
 expect(Object.keys(champagneSources())).toHaveLength(7);
 expect(champagneSources()["cp-crus"]).toMatchObject({type:"geojson",data:"/data/champagne-crus.geojson"});
 const layers=champagneLayers(false,["510290000A0984"]);
 expect(layers.find(l=>l.id==="cp-parcel-hit")).toMatchObject({minzoom:17,layout:{visibility:"none"}});
 expect(champagneLayers(true).find(l=>l.id==="cp-lieu-outline")).toMatchObject({minzoom:14,type:"line"});
 expect(layers.find(l=>l.id==="cp-lieu-pick")).toMatchObject({filter:["in",["get","id"],["literal",["510290000A0984"]]]});
 expect(layers.find(l=>l.id==="cp-pick")).toMatchObject({filter:["in",["get","id"],["literal",["510290000A0984"]]],layout:{visibility:"none"}});
});

import { setLocale, translate } from "./locale";

it("shows commune boundaries and labels by default, including at parcel zoom", () => {
 const layers = champagneLayers(true);
 expect(layers.find(l => l.id === "cp-commune")).toMatchObject({type:"fill",layout:{visibility:"visible"}});
 expect(layers.find(l => l.id === "cp-commune-outline")).toMatchObject({type:"line",layout:{visibility:"visible"}});
 const label = layers.find(l => l.id === "cp-commune-label");
 expect(label).toMatchObject({type:"symbol",layout:{"text-field":["get","label"],visibility:"visible"}});
 expect(label?.maxzoom).toBeUndefined();
 for(const id of ["cp-commune", "cp-commune-outline", "cp-commune-label"])
  expect(champagneLayers(false).find(l=>l.id===id)?.layout?.visibility).toBe("none");
});

import { visibleCommunes, type ChampagneCommune } from "./champagne";
it("loads every overlapping available commune only at parcel zoom", () => {
 const communes: ChampagneCommune[] = [
  {id:"a",name:"A",status:"ready",bbox:[0,0,2,2],plan_status:""},
  {id:"b",name:"B",status:"ready",bbox:[2,0,4,2],plan_status:""},
  {id:"c",name:"C",status:"ready",bbox:[5,5,6,6],plan_status:""},
  {id:"d",name:"D",status:"unavailable",bbox:[1,1,2,2],plan_status:""},
 ];
 expect(visibleCommunes(communes,{bbox:[1,1,3,3],zoom:12})).toEqual(["a","b"]);
 expect(visibleCommunes(communes,{bbox:[1,1,3,3],zoom:11.9})).toEqual([]);
 expect(visibleCommunes(communes,{bbox:[5,5,7,7],zoom:14})).toEqual(["c"]);
 expect(visibleCommunes(communes,null)).toEqual([]);
 setLocale("en");
 expect(translate("지적 필지")).toBe("Cadastral parcel");
 expect(translate("코뮌으로 이동")).toBe("Go to commune");
 setLocale("ko");
});


it("shows named places without a selected parcel and separates district/village scales",()=>{
 const layers=champagneLayers(true);
 expect(layers.find(l=>l.id==="cp-lieu-label")).toMatchObject({minzoom:14,layout:{"text-field":["get","name"]}});
 expect(layers.find(l=>l.id==="cp-district-label")).toMatchObject({maxzoom:10.5});
 expect(layers.find(l=>l.id==="cp-commune-label")).toMatchObject({minzoom:10.5});
 expect(layers.find(l=>l.id==="cp-lieu-label")).not.toHaveProperty("filter");
});

import { districts, districtFeatures, communeName, placeName } from "./champagneGuide";
it("provides sourced major-region navigation and readable bilingual labels", () => {
 expect(districts.filter(d=>d.primary)).toHaveLength(4);
 expect(new Set(districts.map(d=>d.id)).size).toBe(districts.length);
 for(const d of districts) {
  expect(d.source).toMatch(/^https:\/\//);
  expect(d.summary_ko).not.toBe("");
  expect(d.summary_en).not.toBe("");
  expect(d.bbox[0]).toBeLessThan(d.bbox[2]);
  expect(d.bbox[1]).toBeLessThan(d.bbox[3]);
 }
 expect(districtFeatures("ko").features[0].properties?.label).toContain("몽타뉴");
 expect(districtFeatures("en").features[0].properties?.label).toBe("Montagne de Reims");
 expect(placeName("LES GOUTTES D'OR")).toBe("Les Gouttes d’or");
 expect(communeName("CRAMANT")).toBe("Cramant");
 expect(communeName("CRAMANT")).toBe("Cramant");
});

import { communeColor } from "./champagneGuide";
it("colors sourced communes and keeps unverified membership neutral",()=>{
 expect(communeColor("51029")).toBe(districts.find(d=>d.id==="blancs")?.color);
 expect(communeColor("10048")).toBe(districts.find(d=>d.id==="bar")?.color);
 expect(communeColor("51069")).toBe(districts.find(d=>d.id==="montagne")?.color);
 expect(communeColor("unknown")).toBe("#a6a09a");
 expect(champagneLayers(true).find(l=>l.id==="cp-commune")?.paint).toHaveProperty("fill-color",["get","color"]);
});

import membership from "../../content/champagne-districts.json";
import {communeDistrict,communeMembership} from "./champagneGuide";
it("uses the same sourced membership for every commune's map and guide",()=>{
 for(const [id,row] of Object.entries(membership.communes)){
  const district=communeDistrict(id);
  expect(district?.id).toBe(row.district);
  expect(communeColor(id)).toBe(district?.color);
  expect(communeMembership(id)?.source).toMatch(/^https:\/\//);
 }
 expect(communeDistrict("02715")).toBeUndefined();
 expect(districts.every(d=>!("communes" in d))).toBe(true);
});

import {mergedCommune,communeUnavailableLabel} from "./champagneGuide";
it("resolves merged communes without inventing parcel coverage or Serval membership",()=>{
 expect(communeDistrict("51457")?.id).toBe("marne");
 expect(mergedCommune("51063")).toBe("51457");
 expect(mergedCommune("51637")).toBe("51457");
 expect(mergedCommune("51457")).toBeUndefined();
 expect(communeUnavailableLabel("02439")).toBe("표시할 필지 없음");
 expect(communeUnavailableLabel("unknown")).toBe("데이터 미제공");
 expect(communeDistrict("02715")).toBeUndefined();
});

import {designationSource,villages} from "./champagneGuide";
it("uses approved historic designations only for independently matched communes",()=>{
 expect(villages["51007"].designation).toBe("Grand Cru");
 expect(villages["51225"].designation).toBe("Premier Cru");
 expect(villages["51030"].designation).toBeUndefined(); // Aÿ-Champagne merged Grand and Premier Cru territories.
 expect(villages["51158"]?.designation).toBeUndefined(); // Coligny is not all of Val-des-Marais.
 expect(villages["51599"].designation).toBe("Premier Cru"); // Vaudemanges / Vaudemange unique match
 expect(villages["51627"].designation).toBe("Premier Cru"); // Villeneuve-Renneville name difference noted
 expect(villages["51058"].designation).toBe("Premier Cru");
 expect(Object.values(villages).filter(v=>v.designation==="Grand Cru")).toHaveLength(14);
 expect(Object.values(villages).filter(v=>v.designation==="Premier Cru")).toHaveLength(36);
 expect(designationSource).toMatch(/^https:\/\/info\.agriculture\.gouv\.fr\//);
});

import {cruVillages,cruVillage,CRU_COLORS} from "./champagneGuide";
it("maps all 17 Grand Cru and 42 Premier Cru villages onto historic or unique commune areas",()=>{
 expect(cruVillages.filter(v=>v.designation==="Grand Cru")).toHaveLength(17);
 expect(cruVillages.filter(v=>v.designation==="Premier Cru")).toHaveLength(42);
 expect(new Set(cruVillages.map(v=>v.id)).size).toBe(59);
 expect(cruVillage("51030-ay")).toMatchObject({cdc_name:"Ay",designation:"Grand Cru",current_insee:"51030",geometry_kind:"deleguee"});
 expect(cruVillage("51331")).toMatchObject({cdc_name:"Louvois",designation:"Grand Cru",current_insee:"51564"});
 expect(cruVillage("51411")).toMatchObject({cdc_name:"Oger",designation:"Grand Cru",current_insee:"51612"});
 expect(cruVillage("51064")).toMatchObject({cdc_name:"Bisseuil",designation:"Premier Cru"});
 expect(cruVillage("51347")).toMatchObject({cdc_name:"Mareuil-sur-Ay",designation:"Premier Cru"});
 expect(cruVillage("51612-vertus")).toMatchObject({cdc_name:"Vertus",designation:"Premier Cru",geometry_kind:"deleguee"});
 expect(cruVillage("51651")).toMatchObject({cdc_name:"Voipreux",designation:"Premier Cru"});
 expect(cruVillage("51564-tauxieres")).toMatchObject({cdc_name:"Tauxières",geometry_kind:"deleguee"});
 expect(cruVillage("51158-coligny")).toMatchObject({cdc_name:"Coligny (Val-des-Marais)",geometry_kind:"coligny"});
 expect(CRU_COLORS["Grand Cru"]).toBe("#7a1631");
 expect(CRU_COLORS["Premier Cru"]).toBe("#e2a64f");
 const cru=champagneLayers(true,[],true,true);
 expect(cru.find(l=>l.id==="cp-cru-fill")).toMatchObject({type:"fill",layout:{visibility:"visible"}});
 expect(champagneLayers(true,[],true,false).find(l=>l.id==="cp-cru-fill")?.layout?.visibility).toBe("none");
 expect(REGIONS.champagne.overlays).toContain("crus");
 expect(REGIONS.champagne.features).toContain("champagne-cru");
});
