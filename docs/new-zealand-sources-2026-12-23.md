# 뉴질랜드 산지 출처 (2026-12-23, #158)

IPONZ 등록부의 와인 GI 19곳을 이름·등록 정보·소속으로 싣는다. **공식 경계는 싣지 않는다.** 재배포를 허락하는 공개 라이선스를 확인하지 못했고, 공개 여부는 저장소 소유자가 결정한다(2026-12-23 지시).

| 구분 | 수 |
|---|---|
| 등록된 뉴질랜드 와인 GI | 19 |
| 지도에 이름을 놓은 GI | 19 |
| 커밋한 공식 경계 | 0 |

New Zealand·North Island·South Island는 법률로 정한 지속(enduring) GI이고 경계 파일이 없어 목록에서 뺐다. 외국 GI와 증류주 GI도 대상이 아니다.

## 경계 이용 조건

- 각 GI 페이지는 경계를 ZIP(Shapefile, NZGD2000 EPSG:4167)으로 공개한다. 예: [Marlborough](https://www.iponz.govt.nz/get-ip/geographical-indications/register/marlborough/). ZIP의 readme와 메타데이터에는 이용 조건이 없다.
- [IPONZ 저작권 안내](https://www.iponz.govt.nz/about-iponz/copyright/)는 사이트 정보를 개인·내부 용도로 복제하게 허락하면서 **지식재산 등록부를 그 범위에서 제외**한다. 원문: "excluding the intellectual property registers".
- [이용 약관](https://www.iponz.govt.nz/about-iponz/terms-of-use/)에서도 등록부 자료의 공개 라이선스를 찾지 못했다. MBIE 저작권 페이지와 data.govt.nz는 자동 접속이 막혀 원문을 읽지 못했다.
- 이 저장소는 공개라 커밋만 해도 재배포가 된다. 그래서 파일을 넣지 않았다. 필요한 허락: IPONZ(MBIE)에 등록부 경계 19개의 가공·상업 이용·재배포를 문의한다.

## 실은 자료

| 자료 | 쓰임 | 이용 조건 |
|---|---|---|
| [IPONZ GI 등록부](https://www.iponz.govt.nz/get-ip/geographical-indications/register/) | 이름, 등록 번호 | 사실만 옮김 |
| [LINZ NZ Gazetteer](https://gazetteer.linz.govt.nz/) | 이름을 놓을 지명의 좌표 | CC BY 4.0 |
| [LINZ LiDAR 1 m · 8 m DEM](https://github.com/linz/elevation) | 3D 지형 | CC BY 4.0. [지형 문서](new-zealand-terrain-2026-12-23.md) |
| [LINZ Basemaps](https://basemaps.linz.govt.nz/) 항공영상 | 위성 배경 | CC BY 4.0. 개발자 키가 있어야 켜진다 |

- 이름은 같은 이름의 지명에 놓았다. 같은 이름의 지명이 마땅하지 않은 곳은 구역 안의 대표 마을에 놓았다: Hawke's Bay(Hastings), Central Hawke's Bay(Waipukurau), Wairarapa(Masterton), Marlborough(Blenheim), Canterbury(Christchurch), North Canterbury(Amberley), Waipara Valley(Waipara), Waitaki Valley North Otago(Kurow). 산지의 중심이나 범위가 아니다.
- 19곳의 위치가 공식 경계 안에 있는지, 어느 GI가 어느 GI 안에 있는지는 공식 파일로 **로컬에서만** 대조했다.
- 행정 경계를 GI 대신 그리지 않는다.

## 허락을 받은 뒤

`uv run scripts/convert_official_boundaries.py --download`가 공식 경계를 받아 좌표계(EPSG:4167/4326)·유효성·개수를 검사하고 `.tmp/official-boundaries/`에 사이트 형식으로 쓴다. 이 폴더는 git이 무시한다. 2026-12-23 실행 결과 19곳 모두 유효했다. 원본 Marlborough 도형 하나는 유효하지 않아 보정했다.

## 남은 한계

- LINZ Basemaps는 공개 서비스에 쓰려면 이메일로 [개발자 키](https://basemaps.linz.govt.nz/docs/user-guide/_get-started/)를 받아야 한다. 신청하지 않았다. 키가 없으면 Esri 영상을 보여 준다. 그래서 LINZ 영상은 실제 화면에서 확인하지 못했다. 키를 넣은 뒤에도 이미 본 Esri 타일은 브라우저에 최대 30일 남는다.
- 생산자·와이너리·포도밭 핀은 수집하지 않았다.
