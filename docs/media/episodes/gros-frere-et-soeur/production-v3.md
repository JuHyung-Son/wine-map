# v3 — 자연스러운 발화와 실제 UI

2026-11-06 사용자 수정 요청: 빠른 구간이 부자연스럽고 단면도 등은 실제 WineGIS UI를 사용할 것.

## 변경

- 같은 승인 대본과 Arthur 음성 유지. Seed Audio speech_rate +22 → +8로 재생성. 단순 감속 처리나 음성 타임스트레치 없음.
- Job `f5f03fb6-4478-4806-9a8d-57b8efc81cbe`, 사전 견적 4.9 credits, 생성 완료. 원어민 발음 청취 검수는 별도 미실시.
- 61초로 확장. 문장 시점에 맞춰 지도·핵심 정보·외부 SRT 재동기화. smootherstep와 동일 카메라 끝/시작 유지.
- 재작성한 단면 그래프 제거. 실제 로컬 WineGIS에서 영어 Elevation profile 도구를 열고 동일 A–B 좌표를 지도에서 클릭하여 표시된 패널을 Playwright로 캡처.
- 실제 패널: 674 m / Elevation 243–260 m / Mean slope between endpoints 1.4° / Clos de Vougeot. 값·축·그래프·색·타이포 수정 없음. 패널 영역 캡처를 영상에 맞게 비율 유지 확대만 수행.
- 패널 원본: `output/playwright/clos-vougeot-profile-native.png`; 전체 화면 증거: `output/playwright/clos-vougeot-native-full.png`.
- UI에서 기존 선택 강조를 해제하여 패널에 겹치던 kept highlights 팝오버를 없앤 뒤 촬영. CSS/DOM을 수정해 앱 스타일을 꾸미지 않음.
- 지도 원본은 v2 실제 WineGIS 촬영 재사용. 오른쪽 핵심 문구는 요청된 영상 편집용 텍스트로 유지하며 WineGIS UI라고 소개하지 않음.

## 산출물

`.tmp/gros-frere-et-soeur-v3/`의 최종 MP4·영어 SRT·게시글·음성·native UI 이미지·편집 스크립트. `.tmp`는 Git 제외. 공개 병 사진 권한 미확인, 미게시 상태 유지.

검증: FFprobe 61초/1080×1920/30fps/H.264+AAC 확인, 전체 디코딩 통과. 대표 프레임 10·26·29·42초와 실제 UI 캡처를 대조. 생성형 음성의 자연스러움·프랑스어 발음은 원어민 청취 검수 미실시.
