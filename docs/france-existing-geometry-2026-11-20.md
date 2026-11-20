# 프랑스 기존 산지의 경계·검색 검증 (2026-11-20)

## 로컬 재생성과 확인 결과

- **샤블리 Butteaux:** 종전 공개 인덱스(851개)에서는 독립 ID가 없었다. 기존 샤블리 재구성 코드를 2026-10-12 원본과 지적도에 다시 적용하여 870개 인덱스, 샤블리 근사 경계 27개, Butteaux 독립 검색 결과와 벡터 타일을 재생성했다. Butteaux 면적은 재구성한 참고 도형의 약 51.26 ha이며 법정 경계·식재·소유 면적이 아니다. [BIVB의 Montmains·Forêts·Butteaux 설명](https://www.chablis-wines.com/explore/the-terroir/the-climats-of-chablis-micro-terroirs/montmains-forets-butteaux%2C3251%2C15617.html).
- **보르도 Sainte-Foy:** 11월 원본 및 WFS에도 해당 필지 경계가 없다. 현행 파이프라인의 목록 전용 항목을 포함해 보르도 43개 명칭을 재생성했다. 검색·상세는 제공하되 도형·대표점·면적을 만들지 않는다. [INAO 항목](https://www.inao.gouv.fr/produit/cotes-de-bordeaux-sainte-foy-rouge-25277) · [2026-06-04 승인 규정](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000054210242).
- 경계가 없는 보르도 AOC는 라벨 해석뿐 아니라 이름 검색 결과에서도 상세를 열 수 있다. 보르도·론의 이 상세에는 확대와 현재 강조가 없고, 지도 렌더링이 끝나면 다른 곳의 이전 강조도 보이지 않는다. 기존 유지 목록·보관함은 지우지 않고 해당 AOC의 임의 위치로 카메라를 이동하지 않는다.
- 검증 입력: 부르고뉴 2026-10-12, 보르도 2026-11-09. 부르고뉴 지질·리외디도 같은 부르고뉴 원본으로 별도 재생성했다. Beugnons·Chatains·Forêts·Roncières의 기존 리외디 ID는 새 클리마 이름이 연결돼도 유지한다. 다른 산지 타일·공통 DEM 등은 기존 산출물을 읽기만 하였다. 배포·업로드·기본 원본이나 운영 데이터 버전 교체는 하지 않았다.

### 재현 및 확인

```sh
go run ./cmd/pipeline build -inao "$INAO_OCTOBER" -dem "$DEM_DIR" -cadastre "$CADASTRE_DIR" -out "$STAGING_DIR" -skip-terrain
go run ./cmd/pipeline extras -only bordeaux -inao "$INAO_NOVEMBER" -bordeaux "$BORDEAUX_RAW" -out "$STAGING_DIR"
go run ./cmd/pipeline extras -only geology,lieuxdits -inao "$INAO_OCTOBER" -dem "$DEM_DIR" -geology "$BRGM_DIR" -cadastre "$CADASTRE_DIR" -out "$STAGING_DIR"
CHROME=... node web/scripts/france-existing-geometry.mjs http://127.0.0.1:8095
```

각 `INAO_*` 경로는 확장자 없는 shapefile base다. `STAGING_DIR`은 새 격리 디렉터리를 지정하고 기존 terrain 등 변경하지 않은 파일은 별도로 가져온다. 코드 변경 검사는 `TestKeepLadoixWithoutCurrentCommuneCode`와 `TestGroupBurgundyRejectsAmbiguousLadoixGeometry`, 실산출물 검사는 `TestChablisPremierCru`·`TestSainteFoySearchWithoutInventedBoundary`·`TestChablisLieuDitStableIDs`로 수행한다.

실산출물 파이프라인 8개 검사와 서버 검색 검사 2개, 웹 빌드, 선택·언어 단위 검사 15개가 통과했다. 지질 26,457타일과 리외디 441타일을 생성했으며 리외디 3,075개 ID의 집합이 이전과 동일하다. 한국어 데스크톱·영어 및 일본어 모바일 브라우저에서 Butteaux 실제 도형, Sainte-Foy·Visan의 경계 없음 안내와 기존 강조 복귀, 새로고침을 확인했다.

## Ladoix: 코뮌 코드 복원, 상충하는 면적·도형 갱신 보류

1. [INAO 2026-11-09 공개본](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)에 Ladoix 행 22건(원본 명칭 ID 14개)이 있고 8건의 현행 `insee`가 비어 있다. 빈 값에 한해 Ladoix의 `insee2011`에서 [Magny-lès-Villers 21368](https://www.insee.fr/fr/metadonnees/geographie/commune/21368-magny-les-villers), [Ladoix-Serrigny 21606](https://www.insee.fr/fr/metadonnees/geographie/commune/21606-ladoix-serrigny) 두 코드만 복원한다. [승인 규정](https://www.cavb.fr/wp-content/uploads/2026/09/CDC_Ladoix_26.pdf) IV절에 두 코뮌이 포함되며, Magny 레코드(0.561 ha, EPSG:2154)는 [해당 코뮌 경계](https://geo.api.gouv.fr/communes/21368?geometry=contour&format=geojson) 안에 있다.
2. 코드를 복원한 뒤 추가 제어 없이 빌드하면 **Ladoix 기본 항목 250.40 ha**가 나온다. **오류 수치이므로 제공하지 않는다.** 11월 원본은 최신 기본 행(백색 CVI)과 이전 판본에서도 동일했던 별칭 행(적색 CVI)을 함께 제공하며 두 도형이 겹친다. 또 Basses Mourottes, Hautes Mourottes, La Micaude, Le Clou d’Orge, Le Rognet et Corton, Les Buis, Les Joyeuses에 동일 명칭·코뮌의 서로 다른 겹치는 도형 쌍이 있다. 도형 본문과 GEOS 교차면적을 비교했으며, 일부 쌍에 이전 판본과 동일한 도형이 남아 있음을 확인했다. 최신 승인 의미를 모두 식별하지 않았으므로 양쪽을 단순 합산·합집합하거나 임의로 하나를 선택하지 않는다.
3. 같은 Ladoix 표시 항목·코뮌에 다른 도형이 있으면 부르고뉴 기본 빌드와 리외디·지질 빌드에서 오류를 반환한다. 중복 도형이 완전히 같으면 기존 방식으로 한 번만 쓰고, 다른 코뮌으로 분리된 원본 레코드는 통과한다. 기존 안전 입력을 유지하며, INAO에서 명칭·색상별 도면·효력일을 대조한 뒤 갱신한다. 보르도와 별도 신규 산지 파이프라인의 11월 원본 사용은 차단하지 않는다.
4. 두 판본의 DBF와 SHP 레코드 본문을 별도로 비교했다. Ladoix 외에 **Montlouis-sur-Loire·Rosé de Loire**(각 코뮌 3개, DBF 변경 없이 SHP 본문 변경), **Languedoc**(Arboras), **Montpeyroux**(신규 4건)에서 차이가 확인됐다. 대조 범위의 론·보르도 원본 레코드는 동일하다. SHP 바이트 차이 자체가 법적 경계 변경을 증명하지는 않는다.

## 공식 도면 확인 한계

2026-11-20 [INAO 공식 도면 포털](https://www.inao.gouv.fr/portail-plans-delimitation) 공개 WebDAV의 목록과 공개 인벤토리 `inventaire_etat_de_la_delimitation.xlsx`, [IGN AOC WFS](https://data.geopf.fr/wfs/ows)의 `AOC-VITICOLES:aire_parcellaire` 명칭 조회를 대조했다.

| 명칭 | 확인 결과 | 적용 |
| --- | --- | --- |
| Côtes du Rhône Villages Visan | 필지 디렉터리는 있지만 하위 도면 없음. 인벤토리 Visan 1행, WFS 0건 | 경계 없이 상세 유지 |
| Duché d’Uzès | 포털에 **지리 구역** PDF만 있으며 필지 디렉터리 없음. 인벤토리 77행은 개별 필지 식별 대상으로 표시. [생산자 협회](https://www.vinsducheduzes.com/adherents/)가 2027년도 식별 신청서 제공; WFS 명칭 0건 | 지리 도면을 필지 경계로 전용하지 않음 |
| Côtes de Bordeaux Sainte-Foy | 명칭 전용 필지 도면 디렉터리 없음. 인벤토리 19행은 검토 중으로 표시; WFS 0건 | 명칭·상세만 제공 |
| Ladoix | 인벤토리에서 Ladoix와 통합 Premier Cru의 Ladoix-Serrigny 계획도 항목은 제공으로, 같은 코뮌 세부 명칭·별칭은 제작 중으로 표시. Magny-lès-Villers 행의 도면 상태는 공란 | 최신 도형 여부·법적 적용을 확인 전 보류 |

포털 또는 WFS가 제공하지 않는다는 사실은 경계가 존재하지 않는다거나 와인 생산 자격이 없다는 뜻이 아니다.
