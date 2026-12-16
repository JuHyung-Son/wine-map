# Beyond the label — v2 제작 기록

2026-11-06. 사용자 승인: 새 시나리오로 제작, 더 빠른 내레이션, 부드러운 지도 이동, 오른쪽 핵심 정보.

## 목적과 내용

기능 시연 대신 세 라벨의 지리적 의미를 설명한다. Échezeaux와 Grands-Échezeaux 구분 → Clos de Vougeot 내부의 지형·토양 차이 → Richebourg의 두 지명. 취득 연도 나열과 불필요한 향 분석은 제외.

- 0–5초: 세 병과 Beyond the label.
- 5–19초: Échezeaux / Grands-Échezeaux 실제 AOC 테두리를 골드·청록으로 구분. 오른쪽 핵심 정보 교체.
- 19–22초: Clos de Vougeot로 연속 이동.
- 22–32초: 실제 A–B 측정선과 고도 단면. 오른쪽 uphill/downhill 토양 설명.
- 32–36초: 성 주변으로 접근. 도멘 공식 설명의 위치를 텍스트로 소개하되 소유 면은 그리지 않음.
- 36–39초: Richebourg로 연속 이동.
- 39–49초: 실제 리외디 경계 두 개를 구분. 두 지명과 도멘 자신의 flagship 설명.
- 49–55초: 세 병과 서비스 안내, 끝 3초 출처.

시간은 화면 편집본 기준. 새 음성 확보 후 발화 시점에 맞춰 최종 확정해야 한다.

## 실제 기능·데이터

- WineGIS 위성·3D 지도를 사용했고 지도를 AI로 생성하지 않았다. 재촬영에는 [촬영하기로 저장한 MP4](../../pipeline.md#winegis-지리적-사실과-지도-촬영)를 쓴다.
- AOC 및 리외디 벡터 타일에 실제 ID 필터를 적용한 추가 강조선. 소스 조회로 각 대상 존재를 assert. 임의 다각형·소유 경계 없음.
- 구간 8개, 각 끝/시작 카메라 동일. smootherstep. 강조선 0.6초 및 정보 카드 0.4초 페이드.
- 단면: WineGIS `/api/profile?from=4.9538,47.1745&to=4.9627,47.1745`. 674m, 서쪽 A 259.5m → 동쪽 B 243.2m. 전체 구간이 Clos de Vougeot로 반환됨.
- 단면 그래프는 실제 API samples로 구성한 영상용 그래프다. 기존 앱 단면 UI를 촬영한 것은 아님. 고도 그래프이며 토양층 구조가 아님. 토양 문구는 BIVB 문헌 설명.
- 원본 응답·렌더 요청·편집 스크립트: `.tmp/gros-frere-et-soeur-v2/` (Git 제외).

## 음성 차단 이력 — 결제 후 해결

- 승인 대본: narration-v2.en.txt.
- Higgsfield seed_audio, 기존 Arthur preset, speech_rate=22로 생성 요청.
- 견적 4.9 credits. 실제 제출은 `Out of credits on free (null) plan in Private workspace`로 거절됨. 생성 job ID 없음. 재시도/다른 워크스페이스 결제/다른 음성으로 임의 대체하지 않음.
- 현 산출물은 새 음성이 없는 화면 편집본. 최종 완성본이라고 보고하지 않는다.
- 크레딧 확보 후 동일 대본으로 음성을 생성하고 실제 발화에 맞춰 컷·핵심정보·SRT 시점을 조정해야 한다. 지도 전체를 음성과 함께 배속하지 않는다.

## 출처와 한계

- 도멘: https://www.gros-frere-et-soeur.com/en_US/wines
- Clos de Vougeot 지형·토양: https://www.bourgogne-wines.com/our-wines-our-terroir/the-bourgogne-winegrowing-region-and-its-appellations/gallery_files/site/321/402/57644/57673.pdf
- Richebourg 지명: https://www.vins-bourgogne.fr/vins-et-terroirs/la-bourgogne-et-ses-appellations/gallery_files/site/321/19990/20256.pdf
- 지도·고도는 INAO / IGN 참고 자료. 실제 소유자 구획 아님. 토양과 맛의 인과·등급 우열을 단정하지 않음.
- 공식 도멘의 2022 병 사진 재사용. 공개 사용권 미확인. 게시·배포·커밋 없음.

## 무음 초안 검증 결과

55초/1080×1920/30fps 확인. 전체 파일 디코딩 통과. 대표 5프레임의 오른쪽 정보·병·측정선·단면 배치를 확인했고, 카메라 연결 7곳의 끝/시작 프레임을 추출 대조했다. 소리 없는 화면 편집본: `.tmp/gros-frere-et-soeur-v2/winegis-gros-v2-visual-draft.mp4`. 음성 동기화·빠른 발화 검증은 미완료.

## 결제 후 최종 제작

- 사용자 “결제완료” 이후 동일 승인 대본으로 새 음성 생성 완료.
- Higgsfield Seed Audio 1.0 / Arthur / speech_rate=22. Job: `95e7be3e-5000-4eb6-888a-476f1692a97c`.
- ASR은 문장 시점 참고용이며 자막은 승인 대본을 유지. 프랑스어 원어민 발음 검수는 미실시.
- 최종 49초. 발화에 맞춘 카메라 구간: 0 / 6 / 16.55 / 20.9 / 26 / 29.9 / 32.9 / 40.15 / 49초. 기존 동일 끝/시작 카메라와 smootherstep 유지. 지도·음성을 일괄 배속하지 않음.
- 오른쪽 정보: 7.2–14초 두 AOC 구분, 14–16.55초 내부 밭, 20.9–23.4초 uphill, 23.4–26초 downhill, 26–29.9초 도멘 위치, 32.9–35.5초 두 지명, 35.5–40.15초 flagship.
- 단면 20.9–26초. 마지막 46–49초 출처·AI 음성 고지. 음성 -16 LUFS 목표 정규화.
- 최종 파일: `.tmp/gros-frere-et-soeur-v2/winegis-gros-frere-et-soeur-v2-final.mp4`.
- 외부 SRT, 게시글, 음성, 원본 지도/사진, 제작 스크립트를 같은 폴더에 보관. 공개 사진 사용권 미확인·미게시 상태는 유지.

최종 검증: FFprobe 49초/1080×1920/30fps/H.264+AAC 확인, 전체 디코딩 통과. 10·22·24.5·34·47초 프레임에서 핵심 정보 교체·단면·출처와 병 배치 확인. 음성은 ASR로 대본 대비 시점 확인했으며 원어민 발음 청취 검수는 아님.
