# 미국 밭 위치 연결 조사 — 2026-10-19

## 상태: 로컬 일부 구현, 전체 요청 미완료

| 범위 | 결과 |
|---|---:|
| 기존 공식 이름 목록 | 176곳 |
| 기존 목록 중 지도 위치 연결 | 17곳 (이전 7곳 포함) |
| 새로 확인한 공식 이름 | 26곳 |
| 현재 전체 목록 | 202곳 |
| 경계 연결 | 35곳 |
| 대표 위치 점 연결 | 8곳 |
| 위치 미연결 | 159곳 |

이 수치는 이름 목록의 연결 현황이다. 익명 Napa County/OSM 구역과 별도로 집계한다. 미국 전체의 밭 전수 조사가 완료된 것이 아니다. 원본 페이지를 가져온 것과 좌표를 검증한 것은 별개다. 모든 항목의 상태와 출처는 `us-vineyard-location-audit-2026-10-19.json`에 기록했다.

## 확인한 원인과 구현

- 기존 목록 대부분은 밭의 이름·와인 관계만 있고 지도 geometry와 연결되지 않았다.
- 기존 7곳도 source polygon의 이름을 지도에 사용했으므로 공식 이름과 다르거나 여러 블록에서 이름이 반복됐다. 지도 클릭은 공식 밭이 아닌 OSM 구역 상세를 열었다.
- 공식 밭의 공통 ID와 source geometry ID를 연결했다. 클릭·라벨·검색·선택 강조가 같은 밭을 가리킨다. 여러 블록의 경계는 보존하고 이름은 한 번 표시한다.
- 이름은 줌 12부터 선택 전에도 표시한다. 대표 위치만 확보한 경우 점으로 표시하고 식재·소유 경계가 아님을 한영으로 설명한다. 위치가 없는 밭은 그대로 미확인 상태로 둔다.
- 공식 위치/경계 자료를 `content/us-vineyard-geography.geojson`에 수록했다. 기존 익명 원본을 이름만 보고 임의로 연결하지 않았다.

## 출처 1: B Cellars의 직접 게시한 밭 지도

- 설명: https://www.bcellars.com/vineyard-maps/
- 원본 지도: https://maps.bcellars.com/
- 지도 자체가 공개한 Mapbox dataset을 읽었다. 공개 토큰은 실행 시 원본 페이지에서 읽으며 저장소에 복사하지 않는다. Google 장소·geocode는 호출하지 않았다.
- 55개 source records 중 `Property=Winery` 1개와 `Property`가 없는 Sugarloaf 1개를 제외했다. `Property=Vineyard`가 명시된 **53개 폴리곤/28개 이름**만 수록했다.
- Beckstoffer 6곳, Hudson, Morisoli, Kenefick은 기존 이름과 명시적으로 대조했다. 19개 이름은 새로 추가했다. Hudson의 지역은 원본이 명시한 Napa Valley/Los Carneros로 수정했다.
- 원본 폴리곤을 보존했다. 표시용 대표점만 polygon 내부점으로 생성했다. 생산자 지도 경계는 참고용이며 지적·측량·소유 경계가 아니므로 `approx: true`다.
- 원본에 쓰인 `AVA` 값으로 Napa/Sonoma를 구분했다. 근거리·카메라 범위로 소속을 추정하지 않았다.
- 원본 SHA-256: `93060e095f91582ce3ffbf0c6d741fb55e1bfec10bed6fe75d1e9f6df4500d62`.

재현:

```sh
uv run scripts/import_bcellars_vineyards.py
# 기존 원본 snapshot을 이용할 때:
uv run scripts/import_bcellars_vineyards.py --raw .data/raw/named-vineyards/bcellars.geojson
```

## 출처 2: Twomey가 직접 게시한 밭 GPS 목록

- 공식 진입: https://twomey.com/vineyards/
- 이 공식 페이지의 iframe: https://offset-react-gmaps.vercel.app/
- iframe application에 생산자가 원래 게시한 `lat`/`lng` records를 읽었다. Google Maps 장소 검색·geocoding·지도 좌표 추출이 아니다.
- WineGIS의 현재 대상 지역에 해당하는 **7곳**만 수록: Hirsch, Healdsburg Estate, Last Stop, Merino, Westpin, Calistoga Estate, Oakville Estate. Anderson Valley와 Central Coast는 이번 서비스 범위 밖이므로 넣지 않았다.
- Hirsch: https://twomey.com/vineyards/north-coast/hirsch-vineyard/ 와 https://hirschvineyards.com/vineyards/ 를 교차 확인. 지도는 실제 Cazadero/Fort Ross-Seaview의 밭 대표 위치를 가리킨다. Healdsburg 시음장 주소를 옮기지 않았다. 원본 application의 부정확한 광역 지역 문구 `Sonoma Valley`는 복사하지 않았다.
- 점은 밭의 대표 위치이며 식재·소유 경계가 아니다. Hirsch의 67개 블록 경계를 확보했다고 해석하면 안 된다.

```sh
python3 scripts/import_twomey_vineyards.py
```

## 출처 3: Wikidata CC0

- 미연결 160개 이름 전체를 Wikidata 이름 검색으로 확인했다. winery 주소를 대신 쓰지 않고, 이름이 일치하며 vineyard로 설명된 entity만 대조했다. Durell(Q63866880)과 Terra de Promissio(Q7703156)가 일치했으며 좌표가 있는 Terra de Promissio 1곳을 연결했다.
- 좌표와 vineyard 설명은 entity 원문에서 재확인했다: https://www.wikidata.org/wiki/Q7703156 / https://www.wikidata.org/wiki/Special:EntityData/Q7703156.json
- Durell은 이름 entity만 있고 좌표가 없어 여전히 미연결이다.

## 확보했지만 미연결인 자료와 한계

- Cristom: https://cristomvineyards.com/vineyards/ 의 공식 항공 사진 지도는 Jessie/Eileen/Louise/Marjorie/Paul Gerrie의 영역을 구분한다. 그러나 좌표 없는 oblique 사진의 image-map 좌표라서 아직 지리좌표로 등록하지 못했다. **Jessie는 미완료다.**
- Cristom 원본 항공 지도와 USGS orthophoto를 확보·비교했으나, 미검증 변환이나 와이너리 점을 대신 게시하지 않았다.
- Martinelli 공식 지도는 2D 이미지 위의 밭별 marker를 제공한다. 픽셀 위치를 지리좌표로 정합하는 작업은 미완료다: https://www.martinelliwinery.com/vineyards/
- Eola-Amity Hills 협회의 124개 밭 번호 지도도 확인했으나 GPS나 GeoPDF가 아니므로 이번 수치에는 넣지 않았다: https://eolaamityhills.com/wp-content/uploads/2024/04/Eola-Amity-Hills-Map-2023-Web-OPT.pdf
- Hirsch가 제공하는 Vinous PDF에는 복제 제한이 있어 그 지도 artwork나 블록 도형을 복사하지 않았다. 독립된 생산자 원본 GPS만 사용했다.
- 일부 공식 페이지의 직접 요청은 HTTP 403이었다. 이를 위치 부재의 증거로 해석하지 않는다.
- 검색엔진에 남아 있던 `oregonpinotnoirwine.com/vineyards-list.php`는 실제 브라우저에서 무관한 카지노 404로 바뀌어 있어 자료로 사용하지 않았다.
- 운영 배포, 커밋, push, AWS/S3 변경은 하지 않았다.

## 검증

- 전체 `go test ./...`·`go vet ./...`·`scripts/staticcheck.sh ./...` 통과.
- 서버: 생산자 polygon/point 로딩, 출처 검증, 공식 ID 연결, 지역별 다운로드, 검색 위치, 기존 OSM 연결 회귀 테스트.
- 웹 build/타입 검사와 Vitest 113개 통과. Python 단위 검사 2개 통과.
- Python: 원본 도형 보존, 와이너리 제외, 명시적 이름 연결, 중복 실행, 원본 schema 변경 시 실패.
- 브라우저 `us-vineyard-locations.mjs`: **202개 상세 API 전수 조회**, geometry가 연결된 항목만 bbox가 있는지 확인, 새 source geometry 전체의 원본 일치와 canonical ID 검사. Hirsch 실제 위치·검색·지도 직접 클릭·한영·모바일·새로고침, To Kalon의 실제 경계와 이름 검사.
- 브라우저 `named-vineyards.mjs`: 위치 미확인 밭의 카메라 유지, Hudson의 새 경계, Shea의 단일 이름·다중 geometry 강조, 한영·모바일 검사.
- 이 검증은 지도에 연결된 부분의 동작 검증이며 **159개 미연결 밭을 통과로 처리한 것이 아니다.**
