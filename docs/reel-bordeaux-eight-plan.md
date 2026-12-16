# Bordeaux, Mapped — 승인된 제작 계획

2026-11-10: 사용자 8개 산지·45초 시나리오 및 흰색/금색 4화면 디자인 승인 후 실제 WineGIS 영상 제작 요청. 공개 게시 승인 아님.

## 시나리오

| 구간 | 화면 | 영어 내레이션 |
|---|---|---|
| 0–4 | 보르도 전체 | Eight famous Bordeaux appellations. Let’s put them on the map. |
| 4–8 | 메독 접근 | Start north of Bordeaux, in the Médoc, on the Left Bank. |
| 8–11 | Margaux | First, Margaux. |
| 11–14 | Saint-Julien | Head north to Saint-Julien. |
| 14–17 | Pauillac | Then, Pauillac. |
| 17–21 | Saint-Estèphe | And farther north, Saint-Estèphe. |
| 21–25 | Pomerol | Now to the Right Bank: Pomerol. |
| 25–29 | Saint-Émilion | Just to the east, Saint-Émilion. |
| 29–33 | Pessac-Léognan | Back near Bordeaux, find Pessac-Léognan. |
| 33–37 | Sauternes | Farther southeast lies Sauternes. |
| 37–45 | 낮은 3D 시점 전체 정리 | Eight names, one Bordeaux map. Which would you explore first? |

- 1080×1920, 30fps, Arthur 자연 속도. 문장 사이 여백만 조정하고 속도를 바꾸지 않는다.
- 당시 실제 WineGIS 지도·IGN 영상·INAO 참고 경계를 사용했다. 재촬영은 [앱의 촬영 기능](media/pipeline.md#winegis-지리적-사실과-지도-촬영)으로만 한다. 생성 지도는 사용하지 않는다.
- 흰색 글자·금색 강조. 마우스·프로그레스바·병 사진·소유 경계 없음.
- `winegis.com` 왼쪽 아래 텍스트만, 안전 여백 유지.
- 보르도의 모든 산지를 다룬다는 주장 없음. 남쪽을 좌안과 별개의 분류로 설명하지 않는다.
- 북쪽 위에 가까운 방향 유지, 마지막 pitch 53도, 마지막 약 3초 정지하여 8개 이름을 읽게 한다.
- 당시 보르도 기본 지도에 DEM이 없어 해당 영상의 세션에만 공개 Mapzen DEM을 추가했다(배율 1). 서비스 코드·배포에 반영하지 않았으며 새 촬영의 지형 설정 기준이 아니다.

## 근거

- https://www.medoc-bordeaux.com/en/appellations-medoc/?age_legal=true
- https://www.bordeaux.com/en/designations/saint-emilion-pomerol-fronsac/
- https://www.bordeaux.com/en/designations/saint-emilion-pomerol-fronsac/pomerol
- https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao

산출물·실행·한계는 `outputs/bordeaux-eight/README.md` 참조.
