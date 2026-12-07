# 샹파뉴 Grand Cru·Premier Cru 마을 명칭

확인일: 2026-12-07. **승인 규정의 마을 명칭이며, 필지·와인 자격이나 공식 AOC 경계가 아닙니다.**

## 출처

- 명칭: [Cahier des charges AOC Champagne](https://info.agriculture.gouv.fr/boagri/document_administratif-677d59b2-d392-4220-9fa3-e65dbc723244/telechargement), 2025-07-31 승인(제I장 II.b 그랑 크뤼 17곳, II.c 프르미에 크뤼 42곳). [INAO 제품 페이지](https://www.inao.gouv.fr/produit/champagne-21054).
- 경계: [IGN ADMIN EXPRESS COG](https://geoservices.ign.fr/adminexpress) (WFS `ADMINEXPRESS-COG.LATEST`, Licence Ouverte 2.0). 현행 단순 코뮌은 `commune` 층, 합병 전 마을은 `commune_associee_ou_deleguee` 층.
- 코드·합병: [INSEE COG](https://www.insee.fr/fr/information/2560452) 및 코뮌 위임·연합 이력. [geo.api.gouv.fr 위임 코뮌](https://geo.api.gouv.fr/communes_associees_deleguees?codeDepartement=51)로 대조.

## 표시 규칙

- 규정에 적힌 역사적 마을 이름에 맞춰 경계를 붙인다. 합병된 현행 코뮌(Aÿ-Champagne, Blancs-Coteaux, Val de Livre, Val-des-Marais)에는 단일 등급을 붙이지 않는다.
- Coligny는 Val-des-Marais에서 연합 코뮌 Aulnay-aux-Planches·Aulnizeux·Morains를 뺀 잔여 영역이다.
- 규정 표기와 INSEE 명칭이 다른 경우(Vaudemanges/Vaudemange, Villeneuve-Renneville/Villeneuve-Renneville-Chevigny 등)는 고유 대조가 되면 현행 코뮌을 쓰되 차이를 기록한다.
- Tauxières는 위임 코뮌 Tauxières-Mutry 경계를 쓰며, 별도 Mutry 도형은 찾지 못했다.
- 산출: `content/champagne-crus.json`, `web/public/data/champagne-crus.geojson`. 재생성은 `scripts/build_champagne_crus.py`(원본 WFS 스냅샷 필요).
