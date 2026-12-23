import { REGION_LIST } from "../regions";
import { regionCountry, VISIT_COUNTRIES } from "../visitIntent";

const labels = { france: "프랑스", italy: "이탈리아", spain: "스페인", portugal: "포르투갈", germany: "독일", austria: "오스트리아", united_states: "미국", chile: "칠레", argentina: "아르헨티나", south_africa: "남아프리카공화국", australia: "호주", new_zealand: "뉴질랜드" };

const codes = { france: "FR", italy: "IT", spain: "ES", portugal: "PT", germany: "DE", austria: "AT", united_states: "US", chile: "CL", argentina: "AR", south_africa: "ZA", australia: "AU", new_zealand: "NZ" };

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
