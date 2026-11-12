# 보르도 주요 산지 생산자 보강 — 2026-11-12

[RVF 공개 생산자 명부](https://www.larvf.com/domaines/)와 [프로필 사이트맵](https://www.larvf.com/sitemap-1002-1.xml)에서 보르도 주요 8개 산지와 Barsac 관련 프로필 후보 603건을 확인했다. 공개 프로필에 Guide Vert 2025–2027 수록 표시가 있고 같은 프로필의 와인 카드에서 대표 와인의 AOC와 색상이 확인되는 곳을 우선 등록했다. 평점·리뷰·등급은 옮기지 않았다.

| 산지 | AOC에 연결된 생산자 수 (전 → 후) |
| --- | ---: |
| Margaux | 9 → 25 |
| Saint-Julien | 10 → 14 |
| Pauillac | 12 → 18 |
| Saint-Estèphe | 5 → 14 |
| Pomerol | 10 → 39 |
| Saint-Émilion Grand Cru | 23 → 56 |
| Pessac-Léognan | 7 → 21 |
| Sauternes | 7 → 20 |
| Barsac | 2 → 4 |

- 보르도 전체 등록 생산자는 86 → 212곳이다. 신규 126곳과 대표 와인 140종의 출처는 [대조표](bordeaux-rvf-producers-2026-11-12.csv)에 남겼다. 같은 생산자가 여러 AOC에 연결될 수 있으므로 표의 행은 합산하지 않는다.
- 신규 61곳은 좌표가 있는 기존 샤토에 연결했다. 같은 샤토 핀을 새로 만들지 않았다. 새 생산자 5곳과 기존 Vieux Château Certan은 생산자·산지 협회·공식 관광 안내의 위치 근거를 확인해 생산자 핀을 등록했다. 나머지 신규 60곳은 검색과 AOC 상세에는 나오지만 핀을 표시하지 않는다. RVF 연락처만 있거나 위치가 확인되지 않은 경우에는 좌표를 추정하지 않았다.
- Château Closiot는 기존 ID와 뀌베를 보존했다. 공개 프로필에 여러 AOC가 나와도 같은 생산자를 새로 만들지 않았다. Château Lafleur도 기존 빈티지별 AOC 판단을 유지했다. Saint-Émilion과 Saint-Émilion Grand Cru, Barsac과 Sauternes는 마을명이나 분류로 와인 AOC를 추정하지 않았다.
- 전체 RVF 보르도 명부나 전체 뀌베 목록은 아니다. 오래된 가이드 기록만 있거나 대표 와인이 불명확한 생산자는 이번 추가에서 제외했다. 운영 배포는 하지 않았다.

## 로컬 검증

- 신규 생산자 126곳의 검색·상세, 와인 140종의 상세·9개 AOC 연결, 기존 샤토 상세 연결 62건을 API에서 확인했다.
- 최신 로컬 웹 빌드로 데스크톱(한국어·영어)과 모바일(일본어)에서 Pomerol AOC → Château Beauregard 생산자 → 와인·출처를 열었다. 생산자 핀, 모바일 AOC 링크 새로고침, 기존 Château Marquis de Terme 핀에 연결된 상세의 와인도 확인했다.
- 웹 빌드, `TestWinesBordeaux`, `TestContentAPI`, `go vet ./...`는 통과했다. 전체 Go 테스트는 기존 로컬 지도 산출물 불일치(보르도·부르고뉴·샤블리)로, Staticcheck는 변경하지 않은 `internal/share/share.go`의 ST1013 경고로 통과하지 못했다.
