# 2026-12-05 프랑스 전 산지 3D 지형

## 변경
- [IGN RGE ALTI 5m](https://geoservices.ign.fr/rgealti) 데파르트망 자료로 산지별 지형 아카이브 `france-terrain/<산지>.pmtiles`를 만든다. 대상은 샹파뉴, 알자스, 보졸레, 루아르, 쥐라, 사부아, 랑그도크, 루시용, 프로방스, 쉬드웨스트, 코르스다. 기존 `terrain.pmtiles`(부르고뉴·론)와 `bordeaux-terrain.pmtiles`는 바꾸지 않는다.
- 서버는 `GET /tiles/france-terrain/{region}/{z}/{x}/{y}`로 산지별 아카이브를 서빙한다. 아카이브 밖의 줌은 상위 타일을 확대해 채운다.
- 프랑스 11개 산지에서 3D 버튼을 켠다. 표시용 지형만 제공하고, AOC별 고도 통계·경사/향 분석·단면은 제공하지 않는다.
- 파이프라인 `pipeline france-terrain -region <id> -dem <bin> -land ne_10m_land.geojson`을 추가한다. IGN 자료에 값이 없는 바다는 Natural Earth 육지 경계로 판별해 0 m로 고정한다. 바다가 보간으로 떠오르는 문제(코르스 앞바다 최대 131 m)를 막기 위해서다. 국경 밖 육지(스페인 등)는 기존처럼 보간한다.
- 코르스 원본은 IGN78C 수직 기준이고 본토는 NGF-IGN69다. 아카이브가 서로 겹치지 않아 이음매는 없다.

## 검증과 배포 상태
- 봉우리 고도 오차(z13): 몬테 친토 -1.9 m, 카니구 -1.5 m, 픽 생루 -0.9 m, 생트빅투아르 -1.7 m, 그라니에 -5.0 m.
- 웹 Vitest·tsc·빌드, Go vet·테스트를 통과했다. 기존 `internal/ign` TestRejected 실패는 그대로다.
- 로컬 프록시로 산지별 3D 화면과 모바일 화면을 확인했다.
- 운영 미배포. 지도 데이터 버전을 먼저 전환하고 이어서 코드를 배포한다.
