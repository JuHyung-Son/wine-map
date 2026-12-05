# 보르도·론·샹파뉴 생산자 핀·와인 보강 (#13, 2026-12-05)

원칙은 #13 수락 기준과 같다. 확인된 좌표만 핀으로 만들고, 공식 상품 페이지에서 확인한 와인만 넣는다. 확인이 안 되면 넣지 않는다.

## 전후

| 산지 | 생산자 | 핀 | 와인이 있는 생산자 | 와인 |
|---|---|---|---|---|
| 보르도 | 290 | 30 → 34 | 290 | 429 |
| 론 | 946 | 307 → 327 | 223 | 1,779 |
| 샹파뉴 | 542 | 211 → 221 | 30 → 46 | 252 → 350 |

보르도 등급 샤토 191곳의 핀은 `raw/bordeaux/chateaux.json`의 별도 좌표이며 이번에 바꾸지 않았다.

## 방법

- **핀 (BAN)**: 생산자 공식 사이트의 연락처·법적 고지 페이지에 적힌 주소를 BAN(adresse.data.gouv.fr, Licence Ouverte)으로 변환했다. 번지(housenumber) 단계로 일치하고 우편번호·도로명이 같을 때만 쓴다. `coord_src: ban-housenumber`, `coord_evidence`에 공식 페이지 URL, 공식 주소, BAN 결과를 적었다.
- **핀 (OSM)**: 이름이 같고 `website` 태그가 공식 사이트이거나 주소가 공식 사이트와 일치하는 OSM 객체만 썼다. `coord_src: osm`, `coord_evidence`에 OSM URL과 일치 근거를 적었다. OSM 좌표를 쓰므로 '© OpenStreetMap contributors' 표기와 ODbL 공개 대상이 이 파일에 더해진다.
- **와인 (샹파뉴 16곳)**: 공식 사이트 상품 페이지에서 상품명을 확인한 것만 `source_url`과 함께 넣었다. 포도 품종은 블랑 드 블랑(샤르도네)과 Krug Clos du Mesnil·Clos d'Ambonnay처럼 라벨·공식 설명에 단일 품종이 드러난 것만 적었다. 원산지·밭 연결은 하지 않았다.

## 남은 일과 출처 한계

- 보르도: 등급 외 샤토 약 110곳은 공식 사이트가 없거나 봇 요청을 막아(500 응답) 주소를 확인하지 못했다. 막힌 사이트는 우회하지 않았다.
- 론: 좌표 없는 생산자는 639 → 619곳이다. Famille Perrin, Château Rayas, Jean-Louis Chave, Auguste Clape 등은 주소가 번지 없는 지명이거나 공식 사이트가 주소를 공개하지 않아 보류했다.
- 샹파뉴: 와인이 없는 생산자는 512 → 496곳이다. Moët 계열 Dom Pérignon, Pommery, Billecart-Salmon, Deutz, Salon, Perrier-Jouët은 사이트가 자바스크립트 전용이거나 접근이 막혀 상품 페이지를 확인하지 못했다.
- Piper-Heidsieck과 Charles Heidsieck의 공식 주소는 같아(12 Allée du Vignoble, Reims) 핀이 겹친다.
