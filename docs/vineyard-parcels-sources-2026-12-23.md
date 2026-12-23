# 포도밭 필지 자료 (2026-12-23)

토스카나·포르투갈·캘리포니아의 포도 재배 필지를 지도 레이어 "포도밭 필지"로 표시한다. 원산지, 크뤼, 소유 경계가 아니다. 이름과 상세 패널이 없고 줌 12부터 보인다.

| 자료 | 원본 | 이용 조건 | 원본 좌표계 | 원본 → 표시 필지 |
|---|---|---|---|---|
| 토스카나 | [ARTEA Vigneti 2025](https://dati.toscana.it/dataset/vigneti-regione-toscana) SHP, 2026-02-26 갱신 | CC BY (데이터셋 페이지, 버전 미표기) | EPSG:3003 | 74,971 → 70,407 |
| 포르투갈 | [IFAP iSIP 2026](https://www.ifap.pt/isip/ows/) `Culturas_2026.gpkg` + `BD_alfanumerica.zip`, 작물 코드 034 VINHA | CC BY 4.0 | EPSG:4326 | 253,748 → 253,745 |
| 캘리포니아 | [DWR Statewide Crop Mapping 2023 Final](https://data.cnra.ca.gov/dataset/statewide-crop-mapping) SHP, `MAIN_CROP = 'V'` | 라이선스 미표기(`notspecified`), 공개 자료 | EPSG:4269 | 67,879 → 67,879 |

줄어든 수는 모두 도형이 완전히 같은 중복이다. 토스카나 원본에는 한 필지가 여러 번 실린 경우가 있다.

## 한계

- 토스카나 원본에는 2025년 중 유효 기간이 끝난 기록도 들어 있어 일부 필지가 서로 겹친다.
- 포르투갈은 보조금 신청 등으로 iSIP에 등록된 필지다. 등록하지 않은 포도밭은 빠질 수 있다. 식용 포도(코드 100) 4건은 제외했다.
- 캘리포니아는 원격탐사로 분류한 토지 이용 자료다. 양조용·식용·건포도용을 구분하지 않으므로 센트럴 밸리에는 식용·건포도용 밭이 많다. DWR은 정확성을 보증하지 않으며 필지 경계가 법적 경계가 아니라고 밝힌다.
- DWR 권장 인용: California Department of Water Resources. (Water Year 2023). Statewide Crop Mapping—California Natural Resources Agency Open Data. Retrieved December 23, 2026, from https://data.cnra.ca.gov/dataset/statewide-crop-mapping.
- 재배자 번호 등 원본 속성은 타일에 넣지 않는다.

## 재생성

```sh
uv run scripts/build_vineyard_parcels.py --download   # 약 3.4 GB, .data/raw/vineyard-parcels
TIPPECANOE=/path/to/tippecanoe uv run scripts/build_vineyard_parcels.py
CHROME=/path/to/chrome-headless-shell node web/scripts/vineyard-parcels.mjs http://127.0.0.1:8090
```

산출물은 `.data/build/{tuscany,portugal,california}-vineyard-parcels.pmtiles`(레이어 `parcels`, z12–14)이다. 코드를 배포하기 전에 세 파일을 R2 `current/`에 올려야 한다. 파일이 없으면 필지 타일 요청이 404가 된다.
