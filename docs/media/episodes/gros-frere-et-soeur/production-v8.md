# v8 — 실제 밭 선택과 생산자별 지리 정보

사용자 승인: 30초를 유지하며 실제 WineGIS에서 각 밭을 클릭·강조하고, 부르고뉴 팬에게 도움이 되는 구체적인 정보로 교체.

## 대본과 출처

- Échezeaux와 Grands-Échezeaux는 별개의 Grand Cru. BIVB: https://www.bourgogne-wines.com/wine-and-terroir/bourgogne-and-its-appellations/gallery_files/site/321/402/79294/79368.pdf
- 도멘의 Clos de Vougeot 위치: 위쪽 담장에 접하고 성 북서쪽. 도멘 공식 영문 설명: https://www.gros-frere-et-soeur.com/en_US/wines
- Clos 상단의 얕고 자갈 많은 석회암 기반 토양은 BIVB의 일반 지형 설명. 개별 소유 필지의 실측 토양으로 주장하지 않음: https://www.bourgogne-wines.com/our-wines-our-terroir/the-bourgogne-winegrowing-region-and-its-appellations/gallery_files/site/321/402/57644/57673.pdf
- 도멘의 Richebourg는 Cros Parantoux 바로 아래, 1882년 가족 취득이라는 도멘 공식 설명을 사용. 단순 'flagship' 표현 삭제. Cros Parantoux의 Premier Cru 등급은 WineGIS 해당 객체와 대조.
- 별도 소유 필지 경계는 생성하지 않음. 선택 강조는 전체 아펠라시옹·클리마 경계다.

## 실제 UI 선택 촬영

- WineGIS 지도에 `page.mouse.click`을 실행하고 실제 `selection-area`에 대상 ID가 들어오는지 assert. 직접 도형을 그려 선택된 것처럼 꾸미지 않는다.
- Échezeaux → Grands-Échezeaux를 차례로 클릭해 두 경계 유지. 다음 밭으로 이동 전 실제 'Clear all highlights'로 해제.
- Clos de Vougeot 클릭, 다음 구간에서 Richebourg와 Cros Parantoux 클릭. 각 클릭의 픽셀·선택 ID·패널 제목과 원본 화면을 로컬 증거로 저장.
- 선택 후 상세 패널은 닫고 지도 캔버스만 추출. 검색창·버튼·팝업·전체 UI 전환 없음. 작은 기존 고도 단면 UI만 보조 자료로 유지.
- 촬영 시 리외디 레이어는 꺼서 상세 필지가 아펠라시옹 클릭을 가로채지 않도록 함. 지도 제품 코드 수정 없음.
- 도멘 마커는 처음부터 유지하되 도멘 전용 이동·정지 없음. 30fps 최종 시간축의 카메라 프레임으로 재촬영.

## 음성

Seed Audio 1.0 / 기존 Arthur / speech_rate +8, job `eff4f723-cdc5-4c87-a7fc-d1fe4fb167f3`, 완료. 견적 2 credits. 원본 19.909083초. 발화 가속·감속 없이 도입 2초와 두 주제 전환에 각각 2.5초의 쉼을 넣어 지도·문장을 정렬. 전체 영상 30초. ASR은 구간 정렬용이며 말미 무음의 환각 문자열은 대본·자막에 넣지 않음. 프랑스어 원어민 발음 검수 미실시.

## 산출물과 범위

`.tmp/gros-frere-et-soeur-v8/`: 촬영·합성 스크립트, 실제 클릭 증거, MP4, 영어 SRT, 게시글, 출처, QA와 전달 ZIP. Git 제외 로컬 산출물. 기존 버전 유지. 운영 배포·게시 없음. 병 사진 공개 사용권 미확인.

## 검증 완료

5개 대상 실제 클릭 후 선택 ID·패널 제목 일치 확인. 다른 구간의 불필요한 선택 해제 확인. 대표 프레임 1·3·6·12·16·22.8·25.8·28초에서 실제 금색 면·경계 강조, 기존 병·오른쪽 정보 유지 확인. FFprobe 30.000초·1080×1920·30fps, 전체 디코딩 통과.
