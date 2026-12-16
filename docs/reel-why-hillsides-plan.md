# 릴스 기획: 왜 포도밭은 언덕에 있을까?

- 요청일: 2026-11-08. 상태: 사용자 시나리오·제작 승인 완료(2026-11-08), 로컬 영상 제작·검증 완료, 게시 미실시.
- 형식: 영어권 세로 릴스, 40~45초 승인, 실제 편집 목표 43초. Arthur 기본 속도. 실제 음성 길이에 따라 장면 길이를 조정하며 배속하지 않는다.
- 핵심: 경사는 햇빛·물·찬 공기의 움직임에 영향을 준다. 언덕이 무조건 더 좋은 와인을 만든다는 이야기는 하지 않는다.
- 촬영 대상: 사용자 승인한 부르고뉴 코르통 언덕. WineGIS 실제 지도와 설명 도식을 사용한다. 로컬 3D 구도 확인 완료. 특정 밭의 실제 배수·서리·일조 측정 결과로 제시하지 않는다.

## 승인용 장면·내레이션·자막

시간은 편집 목표이며 확정 음성 타이밍이 아니다. 영어 전체 내레이션을 자막으로 제공하고 아래 핵심 문구는 별도 강조한다.

| 시간 | 장면 | 영어 내레이션 | 핵심 화면 문구 |
|---|---|---|---|
| 0–5초 | 포도밭 평면 지도에서 시작해 카메라를 기울여 언덕을 드러낸다. | Why plant a vineyard on a hillside? It’s not just for the view. | WHY HILLSIDES? |
| 5–14초 | 같은 경사면에 햇빛 방향 개념 화살표. 방위 표시 유지. | First, sunlight. The direction a slope faces changes its exposure to the sun—and how warm the vineyard gets. | 1. SUNLIGHT |
| 14–22초 | 지형 단면과 지표수 흐름 개념 표시. 지하 배수는 시뮬레이션하지 않는다. | Second, water. Slopes can help excess water drain away, though the soil underneath matters too. | 2. WATER |
| 22–33초 | 맑고 잔잔한 밤을 나타내는 색조. 파란 화살표가 낮은 곳으로 이동하고 움푹한 곳에 모인다. | Third, cold air. On clear, calm nights, it can flow downhill and collect in low spots, increasing frost risk there. | 3. COLD AIR / Clear, calm nights |
| 33–39초 | 화살표를 지우고 실제 지도 경사면과 평지를 함께 보여준다. | But steeper doesn’t mean better. Climate, soil, and farming all matter. | STEEPER ≠ BETTER |
| 39–44초 | 처음 구도로 돌아가 짧게 정지. | Next time you open a bottle, explore the land behind it. | Explore at winegis.com |

## 사실 근거와 표현 한계

- 햇빛: 경사·방향이 일조 노출과 열 축적에 영향을 준다. 남향·동향이 전 세계에서 무조건 유리하다고 표현하지 않는다.
  - Washington State University: https://pubs.extension.wsu.edu/product/considerations-and-resources-for-vineyard-establishment-in-the-inland-pacific-northwest/
- 물: 경사가 배수에 도움을 줄 수 있지만 토양 깊이·불투수층·지하수 조건도 중요하다. 지표 흐름만으로 특정 밭의 뿌리층 배수 성능을 단정하지 않는다.
  - Penn State Extension: https://extension.psu.edu/wine-grape-production
  - WSU: 위 자료.
- 찬 공기: 맑고 바람이 약한 밤의 복사서리 조건에 한정해 설명한다. 경사면은 서리 피해가 없다는 뜻이 아니며 찬 공기 이동을 막는 장애물도 영향을 준다.
  - Penn State Extension: https://extension.psu.edu/understanding-and-preventing-spring-frost-and-freeze-damage-to-grapes
  - UGA Extension: https://extension.uga.edu/publications/detail.html?number=B1490
- 화살표는 원리 설명용 도식이다. 실제 측정·일조/배수/냉기 시뮬레이션처럼 표현하지 않는다. 도식 장면에 작은 `Illustration` 표시를 둔다.

## 승인 후 제작·검증

- 지도 UI·자막·내레이션은 영어. winegis.com은 왼쪽 아래 안전 여백 안에 작게 유지한다.
- 자료별 영상 재사용·필수 표기 조건 확인 후 출처를 게시물 설명란에 기록한다. 영상 내 표기가 필수라면 대체 자료 또는 최소 표기를 먼저 협의한다.
- 재촬영은 [WineGIS 촬영 기능](media/pipeline.md#winegis-지리적-사실과-지도-촬영)으로 한다. 이동 경로·중간 줌 타일을 미리 보고, 저장한 MP4에서 기울이기·이동 장면, 라벨 로딩, 자막 가독성과 플랫폼 UI 안전 여백을 검증한다.
- 촬영 구도·표기 조건·음성 길이·최종 영상 검증 결과와 남은 한계는 아래 완료 기록 및 결과 README에 기록했다.

## 제작 진행 기록

- 당시 출력 목표는 1080×1920, 30 fps, 43초였다. 실제 WineGIS 지도를 사용했고 생성형 AI로 지도를 변형하지 않았다.
- Arthur 내레이션: Higgsfield Text to Speech V2 / ElevenLabs, 작업 `c248c829-45f9-4fae-9858-4b609143a15a`, 원본 41.52초, 속도 변경 없음. 기본 Seed Audio 작업 `23f4c701-7532-4fa8-a62e-5f79f5caa52d`는 실패로 확인 후 대체 엔진에서 생성했다.
- 지형: WineGIS 기본 지형 강조 1.6배를 유지한다. 영상에 수치 측정이나 실제 경사각으로 제시하지 않는다.
- 제작 파일: `outputs/corton-hillsides/`. 로컬 영상 제작 완료. 게시·운영 배포는 하지 않았다.

## 로컬 제작 완료

- 최종 파일: `outputs/corton-hillsides/v3/winegis-corton-why-hillsides-v3.mp4`, 43초, 1080×1920, 30 fps, H.264/AAC.
- 실제 검증: 1,290프레임 로딩 완료·지도 오류 0건, 5개 이동 구간 연속 동일 프레임 0건, 전체 영상·음성 디코딩 통과. 최종 대표 16장면을 시각 확인했다.
- 음성은 자동 전사로 문장·타이밍을 대조했으며 별도 사람 청취 평가는 미실시. 특정 코르통 밭의 일조·배수·서리를 측정한 영상이 아니다. 원본 타일별 정확한 촬영일은 미확인으로 남기고 출처 데이터셋 URL을 보존했다.
- 게시용 설명·출처: `outputs/corton-hillsides/caption-and-sources.md`. 결과·실행 근거·한계: `outputs/corton-hillsides/README.md`. 커밋·배포·SNS 게시 미실시.

- v2 수정(2026-11-08): 사용자 요청대로 winegis.com 배경 박스·프로그레스바 제거. 글자만 유지. 43초·1,290프레임·전체 디코딩 재검증 및 v1 대비 음성 동일 확인.

- v3 수정(2026-11-08): 사용자 요청으로 마지막 33.9초부터 3D를 유지하면서 카메라 pitch 55°→72°로 낮은 앵글에 전환, 종료까지 유지. 마지막 273 지도 프레임 재렌더링, 앞 1,017프레임·음성 유지. 전환·실제 pitch·지형 활성화·전체 디코딩 검증 완료. `outputs/corton-hillsides/v3/` 참조.
