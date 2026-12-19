import { REGION_LIST } from "../regions";
import { regionCountry, VISIT_COUNTRIES } from "../visitIntent";

const labels = { france: "프랑스", italy: "이탈리아", spain: "스페인", united_states: "미국", australia: "호주" };

const codes = { france: "FR", italy: "IT", spain: "ES", united_states: "US", australia: "AU" };

export const countries = VISIT_COUNTRIES.map(id => {
  const regions = REGION_LIST.filter(r => regionCountry(r.id) === id);
  const west = Math.min(...regions.map(r => r.box[0]));
  const south = Math.min(...regions.map(r => r.box[1]));
  const east = Math.max(...regions.map(r => r.box[2]));
  const north = Math.max(...regions.map(r => r.box[3]));
  const dx = (east - west) * 0.04, dy = (north - south) * 0.04;
  const box: [number, number, number, number] = [west - dx, south - dy, east + dx, north + dy];
  return { id, code: codes[id], label: labels[id], regions, box };
});

export type Country = (typeof countries)[number];
