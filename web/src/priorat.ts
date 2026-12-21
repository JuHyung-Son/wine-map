import { PALETTE as P } from "./map/cartography";
import type {FeatureCollection} from 'geojson';
export interface PrioratPlace {kind:'village'|'paratge'|'classified'|'region'; level?:number; registry_date?:string; source_url?:string; source_pages?:number[]; matched?:number;total?:number;invalid?:number;registered_area_ha?:number;gis_area_ha?:number; id:string; name:string; bbox:[number,number,number,number]; center:[number,number]}
export interface PrioratIndex {rasters?:{id:string;url:string;coordinates:[[number,number],[number,number],[number,number],[number,number]]}[];producer_grade_records?:{name:string;vintage:number;level:number;source:string}[];unresolved_candidates?:{name:string;source:string}[];entries:PrioratPlace[]; boundaries:FeatureCollection; accessed:string; source_url:string; usage:'user-approved'}
// Original scene keys, in the same order as PRIORAT_VILLAGES.
export const PRIORAT_LEGEND_KEYS = ["#c3b0a2","#cdb9a4","#d1c0a8","#adbaab","#b8a5a9","#b4c0b8","#c8bd9e","#adb8a0","#d4b8ab","#b9b6c9","#c5b5a1","#b9c1bf"];
export const PRIORAT_COLORS = [P.sand, P.pine, P.rose, P.sage, P.mutedWine, P.blueGrey, P.ochre, P.olive, P.terracotta, P.mauve, P.bronze, P.slate];

export const PRIORAT_VILLAGES = [{'id': 'priorat-village-12', 'name': 'Vilella Baixa'}, {'id': 'priorat-village-11', 'name': 'Vilella Alta'}, {'id': 'priorat-village-3', 'name': 'Masos de Falset'}, {'id': 'priorat-village-10', 'name': 'Torroja'}, {'id': 'priorat-village-4', 'name': 'Gratallops'}, {'id': 'priorat-village-9', 'name': 'Porrera'}, {'id': 'priorat-village-2', 'name': 'Escaladei'}, {'id': 'priorat-village-5', 'name': 'La Morera'}, {'id': 'priorat-village-8', 'name': 'Poboleda'}, {'id': 'priorat-village-6', 'name': 'Lloar'}, {'id': 'priorat-village-7', 'name': 'Solanes Molar'}, {'id': 'priorat-village-1', 'name': 'Bellmunt'}];

export const PRIORAT_LEVELS=["DOQ Priorat","Vi de Vila","Vi de Paratge","Vinya Classificada","Gran Vinya Classificada"];
