# 제작 결과 — 2026-11-06

- 사용자 승인: “모든 이동은 부드럽게 해. 만들어봐.”
- 최종: 46초 / 1080×1920 / 30fps / H.264 + AAC. 운영 배포·게시 없음.
- 실제 WineGIS 위성·3D 지도. 생성형 모델로 지형·경계 재구성하지 않음.
- 7개 카메라 구간의 끝/시작 중심·줌·방향·피치 일치. smootherstep 가감속. 0.4초 병 카드·제목 페이드.
- 현재 API 계약에 easing 옵션을 추가한 것은 아님. 에피소드 render.mjs에서 빌드된 브라우저 코드의 선형 easing을 검증 후 교체.
- 지도 선택 강조는 사용하지 않음. 공통 산지 경계·라벨을 유지하고 각 산지 중심으로 이동. 생산자 소유 필지를 표시하지 않음.
- 병 사진: 공식 홈페이지의 Échezeaux / Clos-Vougeot / Richebourg 2022. 사진과 라벨은 생성·변조하지 않고 흰색 카드에 축소 배치.
- 내레이션: Higgsfield seed_audio / Arthur. job `27ac9198-0cf9-421a-a256-0fd47b924a55`, 사전 표시 3.5 credits. 실제 음성 41.28초.
- 외부 SRT: 승인 대본 + ASR 단어 시점 참고. 문장 자막 영상에 굽지 않음.

## 확정 타임라인

| 초 | 내용 |
|---|---|
| 0–8.5 | 도입, 조망에서 Échezeaux로 이동 |
| 8.5–14.5 | Échezeaux, 느린 접근 |
| 14.5–17.5 | Clos de Vougeot로 이동 |
| 17.5–25 | Clos de Vougeot, 느린 접근 |
| 25–28.5 | Richebourg로 이동 |
| 28.5–35 | Richebourg, 느린 접근 |
| 35–43 | 조망으로 물러나며 세 병 비교 |
| 43–46 | 주소·출처·지형 배율·경계 해석·AI 음성 고지 |

## 검증과 한계

FFprobe 크기·길이·30fps 확인, FFmpeg 전체 디코딩 성공. 대표 5프레임과 장면 연결 6곳의 끝/시작 프레임 육안 대조. 병 라벨 3종 원본 대조. 실제 도멘 소유 경계나 원어민 발음 검수는 아님. 공개 사진 사용 권한 미확인: 공개 게시 준비 완료로 보지 않는다.

## 로컬 산출물

저장소 루트 기준 `.tmp/gros-frere-et-soeur/`에 최종 MP4, final-preview.jpg, captions.en.srt, instagram-caption.txt, narration.wav, manifest.json, qa.json, render.mjs, compose.py와 패키지가 있다. `.tmp`는 Git 제외이며 다른 환경에 자동 복원되지 않는다. 실행 코드·지도 데이터 변경은 없어서 전체 제품 빌드·테스트는 반복하지 않았다.
