# 아르헨티나·칠레 산지 출처 (2026-12-22, #162)

법령이나 관청 자료가 **코무나·주·데파르타멘토 전체**로 정한 산지만 그 행정 경계를 합쳐 그렸다. `scripts/build_south_america.py`가 원본 해시와 단위 개수를 검사하고 경계와 카탈로그를 만든다.

| 구분 | 경계를 그린 수 |
|---|---|
| 칠레 DO 산지(subregión·zona와 독립 área) | 29 |
| 칠레 하위 área | 78 (83개 중 5개는 이름만) |
| 아르헨티나 IG | 12 (멘도사, 우코 밸리, 쿠요, 그 밖의 주 9곳) |

## 법적 정의

- 칠레: [Decreto 464, SAG 게시본](https://sag.cl/sites/default/files/decreto_ndeg_464.pdf), [2025-05-14 개정(Austral, Rapa Nui)](https://www.diariooficial.interior.gob.cl/publicaciones/2025/05/14/44148/01/2643653.pdf), 개정이 반영된 [제1조 사본(iura.cl, 2차)](https://iura.cl/dto-464-minagri/1). BCN 원문 페이지는 본문을 읽지 못했다. [2026-07-14 개정](https://www.diariooficial.interior.gob.cl/publicaciones/2026/07/14/44499/01/2835807.pdf)은 Secano Interior와 무알코올 와인 조항만 바꾼다.
- 아르헨티나: [INV IG·DOC 목록(2024-04-18)](https://www.argentina.gob.ar/sites/default/files/i.g._y_d.o.c._de_la_republica_argentina18_de_abril_2024.pdf)이 우코 밸리를 San Carlos·Tunuyán·Tupungato 데파르타멘토로, 쿠요를 Mendoza·San Juan·San Luis주로 적는다. [C.32/2002](https://www.argentina.gob.ar/normativa/nacional/norma-79896/texto) 제1조는 열 개 주를 이름으로 든다. 주 이름을 쓰는 IG가 그 주 전체라는 것은 이 조항에 따른 해석이다.
- 법령은 WebFetch 요약으로 읽었다. 코무나 목록은 여러 번 나누어 대조했지만 원문 PDF를 직접 파싱하지는 않았다.

## 행정 경계

| 자료 | 받은 곳 | 이용 조건 |
|---|---|---|
| INE 칠레 2017 인구조사 코무나 | [chilemapas](https://github.com/pachadotdev/chilemapas) 커밋 `3642507` | 패키지는 Apache-2.0, 원자료인 [INE 조건은 CC BY-SA 4.0](https://www.ine.gob.cl/terminos-de-uso-y-licencia-de-datos-abiertos). 상업 이용·가공 가능, 출처·변경 표시와 **동일 조건 공유** 필요. 그래서 칠레 GeoJSON은 CC BY-SA 4.0으로 표시한다. |
| IGN 아르헨티나 SIG 250 데파르타멘토 | [departamentos_argentina](https://github.com/mgaitan/departamentos_argentina) 커밋 `a3b3e10` (저장소에 별도 라이선스 없음) | [IGN 조건](https://www.ign.gob.ar/descargas/Terminos-y-condiciones-de-uso-IGN.pdf): 상업 이용은 파생물에 한해 허용, "FUENTE: Instituto Geográfico Nacional de la República Argentina" 표기, 원자료 날짜 표시. |

- 둘 다 공식 자료를 옮긴 공개 사본이다. chilemapas는 원본을 이미 단순화했다. BCN 코무나 지도의 다른 사본과 비교했을 때 면적 차이 중앙값은 약 8%였다. 그 사본은 2km로 단순화돼 있어 정밀도 검증으로는 쓸 수 없다.
- IGN 사본에는 원자료 날짜가 없다. IGN 조건이 날짜 표시를 요구하므로 공식 파일로 바꾸거나 날짜를 확인해야 한다.
- 표시용으로 칠레 약 0.001°, 아르헨티나 약 0.002° 단순화했다. 주 안쪽의 데파르타멘토 사이 틈은 메웠다. 측량이나 국경 판단에 쓸 수 없다.

## 그리지 않은 산지

- 칠레, 마을 단위이거나 범위를 확정하지 못한 área: Apalta, Los Lingues, Lo Abarca, San Juan(Leyda), Licantén. Licantén은 Teno의 área이지만 Teno의 코무나 목록에는 없다.
- 칠레: Secano Interior, Costa·Entre Cordilleras·Andes 표기, 여섯 región vitícola 전체 외곽.
- 아르헨티나, 이름은 데파르타멘토와 같지만 범위를 적은 문구를 찾지 못한 IG(C.32/2002)
  - Mendoza: General Alvear, Godoy Cruz, Guaymallén, Junín, La Paz, Las Heras, Lavalle, Luján de Cuyo, Maipú, Rivadavia, San Carlos, San Martín, San Rafael, Santa Rosa, Tunuyán, Tupungato
  - San Juan: 25 de Mayo, 9 de Julio, Albardón, Angaco, Calingasta, Caucete, Chimbas, Iglesia, Jáchal, Pocito, Rawson, Rivadavia, San Martín, Santa Lucía, Sarmiento, Ullum, Valle Fértil, Zonda
  - Salta: Cachi, Cafayate, Molinos, San Carlos. Catamarca: Belén, Pomán, Santa María, Tinogasta. Tucumán: Tafí
  - La Rioja: Arauco, Castro Barros, Chilecito, Famatina, Felipe Varela, General Lamadrid, San Blas de los Sauces, Sanagasta, Vinchina
  - Córdoba: Colón, Cruz del Eje, San Javier. Neuquén: Añelo, Confluencia. Río Negro: Avellaneda, General Conesa, General Roca, Pichimahuida
  - INV가 "데파르타멘토 전체"라고 확인해 주면 같은 스크립트로 바로 추가할 수 있다.
- 아르헨티나 DOC: Luján de Cuyo, San Rafael.
- 아르헨티나, 데파르타멘토보다 작거나 여러 주에 걸치거나 범위를 확인하지 못한 IG: Agrelo, Barrancas, Canota, Cordón el Cepillo, Distrito Medrano, El Paraíso, El Peral, La Consulta, Las Compuertas, Los Chacayes, Lunlunta, Pampa el Cepillo, Paraje Altamira, Reducción, Russel, San Pablo, Vista Flores, Vistalba, Alto Valle de Río Negro, Balcarce, Barreal, Chapadmalal, Colonia Caroya, El Hoyo, Hilario, Pozo de los Algarrobos, Quebrada de Humahuaca, San Luis, Sarmiento(Chubut), Sorocayense, Tamberías, Trevelin, Valle de Chañarmuyo, Valle del Pedernal, Valle del Tulum, Valle de Zonda, Valles del Famatina, Victoria, Villa Ventana, Patagonia, Valles Calchaquíes. 2024년 4월 이후 새로 인정된 IG는 조사하지 않았다.

## 남은 한계

- 경계에는 도심과 고산 지대가 들어 있다. 실제 포도밭 범위가 아니다.
- 규정의 Itata 코무나 목록에는 Chillán Viejo와 Ñiquén이 없지만 Chillán área에는 있다. 문구 그대로 두 경계를 그렸다.
- Valle del Aconcagua는 현재의 Quillota주로 그렸다. 2010년 주 개편으로 빠진 Limache·Olmué는 포함하지 않는다.
- 생산자·와이너리 핀은 수집하지 않았다.
