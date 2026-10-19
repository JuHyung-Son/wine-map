import { BRAND } from "../brand";
import type { PageId } from "./routes";

export const META: Record<PageId, [string, string]> = {
  releases: ["업데이트 내역", "WineGIS에 새로 추가되고 개선된 내용을 확인하세요."],
  about: ["소개", `${BRAND.name}는 공개 지리 데이터로 와인 산지의 밭 경계, 지형, 토양, 등급을 한국어로 보여주는 학습용 지도입니다.`],
  guide: ["사용 가이드", `${BRAND.name} 사용법: 검색과 라벨 읽기, 밭 정보, 레이어, 3D와 단면, 사진 저장, 장면 저장과 공유, 영상 제작, 투어와 역사, 조작법, 용어.`],
  privacy: ["개인정보처리방침", `${BRAND.name}의 개인정보처리방침`],
  contact: ["문의", `${BRAND.name}에 데이터 오류나 제안을 보내 주세요.`],
};
