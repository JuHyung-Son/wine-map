import { REGION_LIST } from "../regions";
import { regionCountry, VISIT_COUNTRIES } from "../visitIntent";

const labels = { france: "프랑스", italy: "이탈리아", spain: "스페인", united_states: "미국", australia: "호주" };

export const countries = VISIT_COUNTRIES.map(country => ({
  label: labels[country],
  regions: REGION_LIST.filter(r => regionCountry(r.id) === country),
}));
