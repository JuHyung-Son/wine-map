# 론 생산자 위치와 대표 뀌베 보강 — 2026-11-12

- 생산자 946곳 중 위치 **85 → 307곳**. 신규 핀 **222곳**, 미확인 **639곳**.
- RVF 공개 주소 → [IGN BAN](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/) 대조 168곳. BAN이 번지 단위이고, 번지·도로·우편번호·코뮌이 일치하며 점수와 차점이 충분한 경우만 반영했다. 화면에서 RVF 공개 주소 기반임을 한·영·일로 표시한다. 방문 가능 여부·양조장 입구·밭 위치를 뜻하지 않는다.
- 생산자·협회·공공기관의 주소와 BAN 번지를 대조한 핀 10곳. [샤토뇌프 뒤 파프 생산자 조합](https://www.chateauneuf.com/cartes-caves-domaines-chateauneuf-du-pape/abecedaire-domaines/) 공개 GPS 44곳. 조합 명부 일괄 대조는 이름·코뮌이 유일하게 일치하고 해당 점이 공식 코뮌 경계 안에 있는 경우만 사용했다. 동일 위치 또는 20 m 이내 중복 의심, 번지 좌표와 수백 미터 이상 충돌, 양조장이 아닌 주소를 확인한 경우는 보류했다. 기존 핀은 그대로 유지했다.
- 대표 뀌베 **27곳 50종** 추가(공식 자료 47종·2차 자료 3종). RVF 2027 평가가 있고 기존 뀌베가 없던 25곳 및 Pierre Amadieu·De Boisseyt를 대상으로 삼았다. 평가·점수·리뷰·재고는 가져오지 않았다. 공식 산지와 이름이 같은 지적 구역을 함께 확인한 6종만 리외디에 연결했다. Côte Blonde, La Crau 등 경계가 확인되지 않은 구역에 임의로 연결하지 않았다.
- [위치 전체 판정·근거](rhone-rvf-locations-2026-11-12.csv) · [대표 뀌베 출처](rhone-rvf-representative-wines-2026-11-12.csv)

웹 빌드 및 데스크톱·모바일 브라우저 검증: Domaine Chambeyron 지도 핀 → 생산자 상세 → Chavaroche 뀌베, RVF 위치 출처 한·영·일 문구. 운영 배포하지 않았다.

최종 로컬 서버에서 신규 핀 222곳·미확인 639곳·뀌베 50종 상세·리외디 링크 6건을 전수 검증했다. 기존 위치·와인·타 지역 데이터가 바뀌지 않았음을 대조했고, 웹 관련 테스트 13개가 통과했다.
