# Languedoc-Roussillon 분지 선과 랑그도크 AOC 12개

확인일 2026-12-10. 지도에 그리는 분지 선과, 카탈로그에 추가한 명칭의 출처다. 프랑스 전체 타일은 이 커밋에 들어 있지 않다. 코드 배포 뒤에 Mac에서 INAO 2026-11-30판으로 `france.json`과 `france.pmtiles`를 다시 만든다.

## 분지 선

법적 범위는 [Code rural, annexe à l'article D665-16](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000036441438)(2017-12-29 시행본)이다. Aude, Hérault, Pyrénées-Orientales 전체와, Gard에서 다음 칸톤을 뺀 나머지다. Aramon, Bagnols-sur-Cèze, Beaucaire, Lussan, Marguerittes, Nîmes, Pont-Saint-Esprit, Remoulins, Rhony-Vidourle, Roquemaure, Saint-Gilles, Vauvert, Villeneuve-lès-Avignon, La Vistrenque.

칸톤에 속한 코뮌은 [INSEE COG 2014](https://www.insee.fr/fr/information/2560563) `france2014.txt`(코뮌별 칸톤 이름)와 `canton2014.txt`(칸톤 목록)로 정했다. 두 파일의 sha256은 `scripts/build_lr_basin.py`에 고정했다.

- 법령의 Rhony-Vidourle는 INSEE에서 Rhôny-Vidourle다. 악센트를 접어 같은 칸톤으로 맞췄다.
- 2014년 칸톤 중에 이름이 정확히 Nîmes인 것은 없다. 같은 부속서의 론 분지 칸에는 Nîmes ville이라고 적혀 있고, INSEE 칸톤 파일에는 Nîmes 1er Canton부터 Nîmes 6e Canton까지 여섯 개가 있다. 여섯 칸톤은 모두 코뮌 30189(Nîmes)의 시내 분할이다. 그래서 제외하는 것은 코뮌 하나다. La Vistrenque는 별도 칸톤이라 함께 제외한다.
- 이렇게 모으면 Gard 제외 코뮌은 111개다. [INAO 2026-11-30 필지](https://www.data.gouv.fr/datasets/delimitation-parcellaire-des-aoc-viticoles-de-linao)에서 Nîmes에 걸리는 행이 있으면 그 행은 분지 밖에 있는 것이 맞다.
- 2014년 이후 코뮌 병합은 [INSEE v_mvt_commune_2026.csv](https://www.insee.fr/fr/statistiques/fichier/8740222/v_mvt_commune_2026.csv)로 확인했다. 제외된 111개 코뮌은 다른 코드로 합쳐지지 않았다. Gard에서 합쳐진 Corbès, Mars, Notre-Dame-de-la-Rouvière는 분지 안쪽 코뮌이다. 현재 Gard 코뮌 350개 중 분지 안은 239개다.

기하 원본은 [IGN ADMIN EXPRESS COG](https://geoservices.ign.fr/adminexpress) 코뮌(Licence Ouverte 2.0)이다. Géoplateforme WFS `ADMINEXPRESS-COG.LATEST:commune`에서 Aude 433, Hérault 341, Pyrénées-Orientales 226, Gard 239개를 받아 합쳤다. 1 km² 미만 조각 35개를 빼고, 0.001°로 단순화한 뒤 좌표를 소수 4자리로 반올림했다. 본체는 다각형 하나다. 안에 남는 구멍 하나는 피레네조리앙탈에 둘러싸인 스페인 코뮌 Llívia(약 1.98°E, 42.47°N)다.

산출 파일은 `web/public/data/languedoc-roussillon-basin.geojson`이다. 다시 만들 때는 `python3 scripts/build_lr_basin.py`(의존성은 스크립트 머리의 shapely 2.1.2)를 쓴다. 라벨은 `Languedoc-Roussillon basin (renamed Sud de France)`이고, 점은 3.7°E, 44.05°N이며 `label_min_zoom`은 7이다. 나라 개요(줌 5)에서는 이 선을 그리지 않는다. 줌 6에서 0.45px로 시작해 줌 9부터 16까지 2px다. 분지 협의회는 2026-11-30 "Sud de France"로 개명하기로 했으나, 이 날짜에 법령은 아직 Languedoc-Roussillon이다. 병 라벨에 새 이름이 언제 나올지는 확정된 법령이 아니다.

이 선은 AOC 경계도, 필지도도, 생산자 소유도도 아니다. 남서부(South West France) 명칭과도 다른 범위다.

## 카탈로그에 넣은 AOC 12개

`internal/aoc/france_catalog_south.json`의 languedoc에 명칭만 추가했다. 스키마는 바꾸지 않았다. INAO 2026-11-30판 DBF에서 각 `id_denom`은 와인 행의 `denom`이 하나뿐이었다. 행 수는 Corbières 87, Minervois 61, Saint-Chinian 20, Saint-Chinian Berlou 5, Saint-Chinian Roquebrun 4, Faugères 7, Fitou 9, La Clape 6, Picpoul de Pinet 6, Limoux 40, Cabardès 18, Malepère 39다. 원본 zip sha256은 `150c177796d2e0ead49ae2a6591d8dddff3b3e75e68f9be695cf2514b48ffb37`(267,465,065바이트)이다.

같은 판에서 Saumur(`id_denom` 224, `denom`이 정확히 Saumur)는 63행이다. `Saumur (mousseux)` 6행은 기존 선택자가 제외한다. 11-09판의 66행에서 63행으로 바뀌는 것을 받아들인다.

넣지 않은 것: Boutenac, La Livinière, Crémant de Limoux(Limoux와 행 수가 같고 도형이 같다는 2026-12-10 조사), Rivesaltes 계열. 지형 DEM은 다시 만들지 않는다. Limoux·Malepère 서쪽(경도 약 2.31° 미만)의 높은 줌 지형은 개요 줌으로 채워져 거칠다.

카메라 상자 `languedoc`의 서쪽은 2.14에서 1.90으로 넓혔다. Malepère 서쪽 약 1.97°, Limoux 서쪽 약 2.07°가 상자 안에 들어온다.
