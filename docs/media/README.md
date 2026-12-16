# WineGIS 영상 제작 기준 v1

기준일: 2026-11-06. 꼬슈 듀리 첫 영상에서 사용자가 승인한 구성과 실제 최종 산출물을 기준으로 한다.

- [제작 파이프라인](pipeline.md): 실행 순서, 도구 역할, 승인 및 검증
- [내레이션 개선 기준](narration-quality.md): AI 낭독 피드백 조사, 대본·호흡·발음 검수, 짧은 비교 청취. 향후 내레이션 제작에 적용하며 기존 승인 기록은 유지한다.
- [룩앤필](look-and-feel.md): 지도, 병 카드, 글자, 장면 구성
- [디자인 토큰](design-tokens.json): 현재 편집본에서 추출한 색상·좌표·타이포 명세
- [첫 에피소드 기록](coche-dury.episode.json): 승인 내용과 로컬 산출물 연결

**범위:** 제작 규격과 작업 기록이다. 공용 자동 편집기나 예약 게시 시스템을 구현한 것은 아니다. 디자인 토큰 JSON은 편집 참고용이다.

## 릴스 지도 촬영

릴스 지도 원본은 winegis.com 또는 로컬에서 띄운 같은 앱의 **촬영하기** 기능으로만 실시간 촬영한다. 영어권 시리즈는 위성 배경·3D 지형·영어 UI로 각 장면을 같은 폴더에 저장한다. 보관함에서 해당 폴더의 **촬영하기** → **촬영 영역 9:16** → **미리보기** 재생 → **MP4 저장** 순으로 진행한다. 편집에는 내려받은 MP4를 사용한다.

[촬영 절차](pipeline.md#winegis-지리적-사실과-지도-촬영)에 따라 줌 12 미만에서는 방위를 고정하고, 줌 12 이상으로 확대한 뒤에만 회전한다. 이동·회전·축소에서 끊김이나 고도 출렁임이 보이면 장면 구도와 전환 시간을 고쳐 다시 촬영한다.

아래 에피소드에 남아 있는 촬영 스크립트와 프레임 수는 과거 제작 기록이다. 재촬영에도 같은 앱의 촬영 기능만 사용한다. 임시 캡처 스크립트와 프레임 단위 스크린샷 렌더는 금지한다.

## 최종 기준 화면과 영상

- [4장면 비교](../../.tmp/coche-dury-three/final-preview.jpg)
- [최종 MP4](../../.tmp/coche-dury-three/coche-dury-three-cuvees-final.mp4)
- [편집 스크립트](../../.tmp/coche-dury-three/compose-final.py)
- [사진 출처](../../.tmp/coche-dury-three/photo-sources.json)

위 `.tmp` 링크는 이 작업 환경의 로컬 증거이며 저장소에 포함되지 않는다. 다른 환경에서 재현하려면 원본 지도 영상·음성·사진·편집 스크립트를 함께 옮겨야 한다. 외부 사진을 문서용으로 저장소에 복제하지 않았다.

## 승인된 순서

소재·목적 → 사실 확인 → 영어 대본·장면표 승인 → 화면 시안 승인 → 지도·음성 제작 → 합성 → QA → 영상 검토 → 권리 확인 → 별도 게시 승인.

시나리오 승인 전에 영상을 먼저 만들지 않는다. 병 사진의 사용 권한이 미확인인 결과물은 공개 게시 준비 완료로 보고하지 않는다.

## 후속 에피소드

- [Domaine Gros Frère et Sœur](episodes/gros-frere-et-soeur/scenario.md): 세 그랑 크뤼. 승인 후 46초 로컬 영상 제작 완료. [제작 결과](episodes/gros-frere-et-soeur/production.md). 사진 공개 사용 권한은 미확인.

- [Gros Frère et Sœur v2 제작 기록](episodes/gros-frere-et-soeur/production-v2.md): 새 시나리오, 오른쪽 핵심 정보, 실제 단면·경계 강조. 결제 후 빠른 새 음성 생성 및 49초 편집 완료. 사진 공개 사용권 미확인.

- [Gros v3](episodes/gros-frere-et-soeur/production-v3.md): 61초, speech_rate +8, 실제 WineGIS 단면 UI 캡처로 교체.

- [WineGIS 기능 조사와 릴스 적용](winegis-feature-audit.md): 실제 기능군·도멘 마커·촬영 누락 제한·라벨 해석 오인 및 적용 기준.

- [Gros v4 최신 영상](episodes/gros-frere-et-soeur/production-v4.md): 실제 도멘 마커 클릭, WineGIS 지명 목록·고도 단면 UI, 자연스러운 음성 유지. 61초 로컬 완성.

- [Gros v5 최신 영상](episodes/gros-frere-et-soeur/production-v5.md): 도멘 위치 장면을 36초 이동 구간으로 옮김. 세 병 오프닝과 자연스러운 내레이션 유지, 68.1초.

- [Gros v6 최신 영상](episodes/gros-frere-et-soeur/production-v6.md): 촬영 전 도멘 마커를 넣고 전체 지도 재촬영. 전체 앱 UI 전환 없이 병·정보 레이아웃 유지.

- [Gros v7 최신 30초 릴스](episodes/gros-frere-et-soeur/production-v7.md): 도멘 전용 구간 삭제, 마커만 유지. 축약 대본으로 새 자연스러운 음성 제작.

- [Gros v8 최신 30초 릴스](episodes/gros-frere-et-soeur/production-v8.md): 5개 실제 지도 클릭·선택 검증. 도멘의 Clos 위치 및 Richebourg의 Cros Parantoux 인접·1882년 취득 정보로 구체화.

## 마케팅 기획

- 역할·개발 분리: 루트 [AGENTS.md](../../AGENTS.md)의 마케팅 전용 페르소나.
- [Gros 마케팅 재기획 초안](episodes/gros-frere-et-soeur/marketing-draft.md): 영어권 대상 라벨→장소 이야기. 대본·시안 미승인, 미제작·미게시. 기존 제작 기준을 대체하지 않는다.
