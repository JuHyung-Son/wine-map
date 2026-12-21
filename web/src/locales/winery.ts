import type { Locale } from "../locale";

const en = {
  sample: "Sample Winery", overview: "Estate overview", sites: "Vineyards", wines: "Sample wines",
  disclaimer: "Fictional estate and wines. INAO outlines show appellations, not ownership.",
  sun: "Summer Sun", elevation: "Elevation", aspect: "Aspect", soil: "Soil · surface geology",
  limestone: "Limestone", scree: "Slope deposits", error: "Unable to load vineyards. Please reload.",
  notes: [
    "Black cherry and clove, with a firm, savoury finish.",
    "Wild strawberry, tea leaf and fine tannins.",
    "Redcurrant and violet with a silky texture.",
    "Dark plum and rose petals, followed by a hint of spice.",
  ],
};

export const wineryCopy: Record<Locale, typeof en> = {
  en,
  ko: {
    sample: "가상 와이너리", overview: "전체 보기", sites: "포도밭", wines: "예시 와인",
    disclaimer: "와이너리와 와인은 가상입니다. INAO 경계는 소유지가 아닌 원산지 명칭 구역입니다.",
    sun: "여름 햇빛", elevation: "고도", aspect: "사면 방향", soil: "토양 · 지표 지질",
    limestone: "석회암", scree: "사면 퇴적물", error: "포도밭을 불러오지 못했습니다. 새로고침해 주세요.",
    notes: [
      "블랙 체리와 정향, 단단하고 감칠맛이 도는 여운.",
      "산딸기와 찻잎 향에 고운 타닌이 어우러집니다.",
      "레드커런트와 제비꽃 향, 실크처럼 부드러운 질감.",
      "검붉은 자두와 장미 꽃잎 향 뒤로 은은한 향신료가 남습니다.",
    ],
  },
  ja: {
    sample: "架空のワイナリー", overview: "全体を見る", sites: "ブドウ畑", wines: "ワイン例",
    disclaimer: "ワイナリーとワインは架空です。INAOの境界は所有地ではなく原産地呼称の区域です。",
    sun: "夏の日差し", elevation: "標高", aspect: "斜面の向き", soil: "土壌・表層地質",
    limestone: "石灰岩", scree: "斜面堆積物", error: "畑を読み込めません。再読み込みしてください。",
    notes: [
      "ブラックチェリーとクローブ。旨味のある引き締まった余韻。",
      "野いちごと茶葉の香りに、きめ細かなタンニン。",
      "赤スグリとスミレの香り、絹のような口当たり。",
      "黒プラムとバラの花びら、ほのかなスパイスの余韻。",
    ],
  },
};
