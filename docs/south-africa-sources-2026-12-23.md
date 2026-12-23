# 남아프리카공화국 산지 출처 (2026-12-23, #165)

Wine of Origin(WO) 제도의 이름 150곳을 계층·출처와 함께 싣는다. **공식 경계는 싣지 않는다.** 상업 서비스에서 재배포해도 된다는 허락이 없다.

| 단계 | 이름 | 지도에 이름을 놓은 수 |
|---|---|---|
| 상위 지리 단위(Greater Cape) | 1 | 0 |
| Geographical Unit | 7 | 7 |
| 상위 지역(Cape Coast) | 1 | 0 |
| Region | 6 | 3 |
| Subregion(Cape West Coast) | 1 | 0 |
| District | 32 | 30 |
| Ward | 102 | 85 |

이슈 #165의 25개 District·87개 Ward는 이전 자료의 수다. Vinpro의 2026-06-26판은 32개와 102개다.

## 라이선스 확인 결과: 재배포 불가로 처리

- [Vinpro·SAWIS 레이어](https://www.arcgis.com/home/item.html?id=d038d5ed1b9e4e54b86be7da14cf97fb)는 누구나 조회할 수 있지만 `licenseInfo`·`accessInformation`·`copyrightText`가 모두 비어 있다. 조회할 수 있다는 사실은 이용 허락이 아니다.
- [Vinpro 고지](https://vinpro.co.za/disclaimer/)는 웹사이트 자료의 재게시("You must not republish material from this website")와 서면 동의 없는 상업 이용을 금지한다. ArcGIS 레이어에도 적용된다고 적혀 있지는 않지만, 같은 권리자의 유일한 이용 조건이다.
- [WOSA 고지](https://www.wosa.co.za/Disclaimer/)도 허락 없는 복제를 금지한다.
- SAWIS 사이트(sawis.co.za)는 접속이 끊겨 약관 원문을 읽지 못했다.
- 필요한 허락: Vinpro와 SAWIS에 WO 여섯 레이어의 가공·상업 이용·재배포를 서면으로 문의한다.

## 실은 자료

| 자료 | 쓰임 | 이용 조건 |
|---|---|---|
| Vinpro·SAWIS 레이어의 속성 | 이름과 소속 | 사실만 옮김. 도형은 옮기지 않음 |
| 관보(Board Notice 56/2004, 71/2005, 129/2009, 67/2011, 38/2017, 20/2020, 486/2023) | Geographical Unit과 Greater Cape의 근거 | 사실만 옮김 |
| [GeoNames](https://www.geonames.org/) | 이름을 놓을 지명의 좌표 | CC BY 4.0 |
| Mapzen Terrain Tiles | 3D 지형 | [출처 표기](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |

- North West는 2023년 관보로 정해졌지만 Vinpro 레이어에는 없다. 관보를 따라 넣었다.
- 관보는 Geographical Unit을 주(province) 단위로 정한다(Western Cape·Northern Cape는 Calvinia 일부를 조정). 주 경계로 그릴 수도 있지만, 행정 경계를 WO 경계처럼 보이게 하지 말라는 소유자 지시에 따라 그리지 않았다.
- 원본 속성은 Lanseria 와드를 Western Cape로 적지만 도형은 Gauteng 안에 있다. Gauteng은 Geographical Unit이 아니므로 상위 산지 없이 실었다.
- Sutherland-Karoo의 Region은 속성에 비어 있어 도형의 포함 관계에 따라 Karoo-Hoogland로 적었다.

## 이름의 위치

- 같은 이름의 지명, 또는 그 근처의 대표 지명에 놓았다(예: Tradouw → Barrydale, Breedekloof → Rawsonville). 산지의 중심이나 범위가 아니다.
- 마땅한 지명을 찾지 못한 25곳은 이름만 싣는다. 검색하면 와드는 상위 디스트릭트의 위치를 보여 준다. 디스트릭트에 속하지 않으면 지도와 산지를 바꾸지 않고 정보만 연다: Greater Cape, Cape Coast, Breede River Valley, Cape South Coast, Coastal Region, Cape West Coast, Citrusdal Mountain, Langeberg-Garcia, Agter-Paarl, Blouvlei, Devon Valley, Goedemoed, Goree, Hemel-en-Aarde Ridge, Klein River, Kweekvallei, Nieuwoudtville, Polkadraai Hills, Prince Albert Valley, Rooikrans, Scherpenheuvel, Sunday's Glen, Swartberg, Upper Langkloof, Voor-Paardeberg.
- 위치는 공식 경계와 **로컬에서만** 대조했다. 모두 구역 안이거나 약 4km 안이다. 두 이름이 한 점에 겹치면 하나가 늘 가려지므로 서로 다른 지명에 놓았다. 다른 지명이 없는 Voor-Paardeberg와 Kweekvallei는 놓지 않았다.

## 허락을 받은 뒤

`uv run scripts/convert_official_boundaries.py --download`가 WO 148개 면을 검사해 `.tmp/official-boundaries/`에 쓴다. 이 폴더는 git이 무시한다. 2026-12-23 실행 결과 모두 유효했다. 원본의 Limietberg·Springfontein Rim·Eilandia 도형은 유효하지 않아 보정했다.

## 남은 한계

- Mapzen 원본 z8~12에는 한 칸짜리 고도 오류가 있다(Somerset West 부근 5,867 m 봉우리 등). `cmd/great-southern-terrain`이 주변 중앙값으로 바꾼다. 이 과정에서 급한 절벽 일부는 낮아진다. 기존 산지의 Mapzen 파일은 점검하거나 다시 만들지 않았다.
- 생산자·와이너리 핀은 수집하지 않았다.
- 2026-06-26 이후 바뀐 구역은 조사하지 않았다.
