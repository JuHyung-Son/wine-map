# 포르투갈 와인 산지 자료 (2026-12-22)

`scripts/build_portugal.py`가 `scripts/portugal_areas.json`을 읽어 `web/public/data/`의 파일 9개를 만든다.

## 범위
- 와인 DOP 30곳, IGP 14곳, 하위 구역 44곳. 이슈 #160의 숫자와 같다. IVV의 DOP·IGP 목록과 법령, eAmbrosia 등록분(제3자 정리본)을 대조했다. IVV 목록 페이지 원문은 열지 못했다.
- Lourinhã DO는 증류주(aguardente) 원산지라 와인 수에 넣지 않았다.
- Beira Atlântico IGP의 Terras de Sicó는 범위 원문을 확보하지 못해 그리지 않았다.

## 경계를 만든 방법
법령과 명세서는 산지를 distrito, concelho, freguesia 이름으로 정한다. 그 이름의 freguesia 도형을 합쳐 40 m로 단순화했다. 이름을 찾지 못하거나 두 곳 이상 맞으면 빌드가 멈춘다. 하위 구역이 원산지 밖으로 나가도 멈춘다.

- 법이 일부만 포함한 freguesia는 전체를 그리고 `approx: true`로 표시했다.
- freguesia보다 작은 단위로 적힌 농지와 마을은 그리지 않았다.
- 고도 제한은 Mapzen terrarium z12 타일(약 30 m 격자)로 잘랐다.
- 마데이라에서는 Desertas와 Selvagens 제도를 뺐다. 규정의 범위는 마데이라섬과 포르투산투섬이다.
- Vinho Verde에는 어느 하위 구역에도 속하지 않는 concelho가 있다.

## 행정 경계 (CAOP)
- 출처: Direção-Geral do Território(DGT), [CAOP](https://www.dgterritorio.gov.pt/cartografia/cartografia-tematica/caop) 2025년판. DGT가 배포하는 GeoPackage zip 세 개를 sha256으로 고정해 쓴다. 2026-12-23에 받았다.

| 범위 | 파일 | EPSG | freguesia | 공식 메타데이터 |
|---|---|---|---|---|
| 본토 | [CAOP_Continente_2025-gpkg.zip](https://geo2.dgterritorio.gov.pt/caop/CAOP_Continente_2025-gpkg.zip) | 3763 | 3,049 | [SNIG](https://snig.dgterritorio.gov.pt/rndg/srv/api/records/198497815bf647ecaa990c34c42e932e/formatters/xml) |
| 마데이라 | [CAOP_RAM_2025-gpkg.zip](https://geo2.dgterritorio.gov.pt/caop/CAOP_RAM_2025-gpkg.zip) | 5016 | 54 | [SNIG](https://snig.dgterritorio.gov.pt/rndg/srv/api/records/78aef3be-0232-43ad-9dd5-fcdce15da03f/formatters/xml) |
| 아조레스 | [CAOP_RAA_2025-gpkg.zip](https://geo2.dgterritorio.gov.pt/caop/CAOP_RAA_2025-gpkg.zip) | 5014, 5015 | 156 | [SNIG](https://snig.dgterritorio.gov.pt/rndg/srv/api/records/d9ca5eef-9860-4f5b-99a8-10661208d727/formatters/xml) |

- 라이선스: CC BY 4.0. 세 레코드의 이용조건 원문이 같다(2026-12-23 확인).
  > Acesso público sem restrições
  >
  > Licença de utilização - CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/). Em qualquer utilização ou divulgação da informação, deve ser atribuída a respetiva autoria à Direção-Geral do Território (DGT), através da menção «Fonte: Direção-Geral do Território (DGT)», acompanhada da referência à licença CC BY 4.0 e da indicação de eventuais alterações efetuadas à informação.
- 이 문구에 따라 지도와 GeoJSON에 「Fonte: Direção-Geral do Território (DGT)」, CC BY 4.0, 합치고 단순화했다는 사실을 적는다. [2018년 제3자 목록](https://dataportal.ponderful.eu/dataset/9f11a8f6-6f50-4967-99fd-b7baff77a16a)의 CC BY-NC 4.0은 2025년판의 공식 조건이 아니므로 따르지 않는다.
- 합쳐진 freguesia의 옛 이름은 아래 법령을 따른다: Vila Real/Vila Real (Lei n.º 11-A/2013; Lei n.º 50/2015), Viseu/Viseu (Lei n.º 11-A/2013; Lei n.º 17/2015), Viseu/Coutos de Viseu (Lei n.º 11-A/2013; Lei n.º 47/2015), Lagos/São Gonçalo de Lagos (Lei n.º 11-A/2013; Lei n.º 108/2015), Gouveia/Gouveia (Lei n.º 11-A/2013), Armamar/Armamar (Lei n.º 11-A/2013), Moimenta da Beira/Vila da Rua (CAOP2025), Pombal/Santiago de Litém (CAOP2025). 2013년 통합의 옛 이름은 open-wine-map의 정리본을 옮긴 것이며 Gouveia는 원문과 대조하지 못했다. act가 CAOP2025인 두 곳은 법령의 `Rua`, `Santiago`가 CAOP2025에서 `Vila da Rua`, `Santiago de Litém`으로 적힌 것을 이은 것이다.

### 2025년 분리의 영향
처음에는 분리 전 경계의 GitHub 사본으로 만들었다. 2026-12-23에 공식 2025년판으로 바꾸면서 전 단위를 도형으로 겹쳐 대조했다. 전체 freguesia가 3,092곳에서 3,259곳으로 늘었다. 옛 단위 134곳이 301곳으로 나뉘었고 사라진 땅이나 중복 코드는 없다. 와인 구역마다 이름으로 고른 단위와, 이전에 고른 땅에 있는 새 단위를 비교했다. 새로 들어온 땅은 없고 빠진 곳은 아래가 전부다.

| 구역 | km² 전 → 후 | 빠진 freguesia | 이유 |
|---|---|---|---|
| Bairrada | 1,135 → 1,049 | Agadão, Castanheira do Vouga, Fonte de Angeão, Ponte de Vagos | Portaria 212/2014가 통합 단위 중 다른 곳만 넣는다고 적었다 |
| Colares | 180 → 154 | Terrugem (Sintra) | Portaria 57/2021은 São João das Lampas만 적었다 |
| Alentejo | 7,556 → 7,298 | Nossa Senhora do Bispo, Silveiras (Montemor-o-Novo), Vila Boim (Elvas) | 법령에 이름이 없다 |
| Évora | 1,662 → 1,429 | Nossa Senhora do Bispo, Silveiras | 위와 같다 |
| Borba | 1,063 → 1,038 | Vila Boim | 위와 같다 |
| Lagoa | 1,338 → 1,264 | Benafim (Loulé), Pêra (Silves) | 명세서에 이름이 없다 |
| Serra da Estrela | 433 → 426 | Lapa dos Dinheiros (Seia) | 법령에 이름이 없다. [1987년에 São Romão에서 분리](https://www.freguesias.pt/portal/apresentacao_freguesia.php?cod=091229)돼 1993년 법령보다 앞선다 |
| Terras do Dão, Terras de Lafões | 5,158 → 5,149, 1,219 → 1,210 | Paradela (Sever do Vouga) | 법령에 이름이 없다 |

- 이 변화는 산지가 바뀐 것이 아니다. 통합 단위 전체를 그리던 곳을 법이 적은 freguesia만 그리게 된 것이다. Serra da Estrela, Terras do Dão, Terras de Lafões는 `approx`가 풀렸다.
- 법령보다 늦게 갈라져 나온 두 곳은 이름이 없어도 넣었다. DO Tavira와 DO Lagoa의 근거인 Decreto-Lei 299/90(1990년) 당시 [Cabanas de Tavira는 Conceição에](https://postal.pt/opiniao/renascimento-das-freguesias-de-conceicao-e-cabanas-de-tavira-para-a-historia-so-a-verdade-deve-permanecer/), [Tôr는 Querença에](https://pt.wikipedia.org/wiki/T%C3%B4r) 속했고 둘 다 1997년에 분리됐다. 분리 법령 원문은 열지 못해 2차 출처로 확인했다.
- 나머지 구역의 차이는 도형 넓이의 0.5% 아래이거나 5 km² 이하다. DGT가 고친 경계선과 아조레스의 고도 절단에서 생긴 것이다.

## 쓰지 않은 자료
- [EU_PDO.gpkg](https://doi.org/10.6084/m9.figshare.c.5877659.v1): 2021년 기준이고 municipality 단위라 명세서보다 거칠다. figshare에 접속할 수 없어 대조에도 쓰지 못했다.

## 원산지별 근거
| 이름 | 종류 | 근거 | km² | 일부만 포함되지만 전체를 그린 freguesia | 그리지 않은 곳·고도 |
|---|---|---|---|---|---|
| Douro | DOP | [Decreto-Lei n.º 254/98](https://faolex.fao.org/docs/pdf/por23920.pdf) | 2,618 | Armamar/Armamar; Carrazeda De Ansiães/União das freguesias de Lavandeira, Beira Grande e Selores; Murça/União das freguesias de Noura e Palheiros; Mêda/Mêda, Outeiro de Gatos e Fonte Longa; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/União das freguesias de Paradela e Granjinha; Torre De Moncorvo/União das freguesias de Adeganha e Cardanha; Vila Flor/União das freguesias de Vila Flor e Nabo; Vila Flor/União das freguesias de Vilas Boas e Vilarinho das Azenhas; Vila Real/Vila Real | Quintas de Fontoura, do Prado e das Várzeas (Várzea de Abrunhais, Lamego); Propriedades de D. Maria Angélica de Sousa Pinto Barroso (Frechas, Mirandela); Propriedades da Sociedade Clemente Meneres (Avantos, Carvalhais, Frechas e Romeu, Mirandela); Quintas da Peça e das Trigueiras e propriedades do Vimieiro (Vilas Boas, Vila Flor) |
| Porto | DOP | [Decreto-Lei n.º 254/98](https://faolex.fao.org/docs/pdf/por23920.pdf) | 2,618 | Armamar/Armamar; Carrazeda De Ansiães/União das freguesias de Lavandeira, Beira Grande e Selores; Murça/União das freguesias de Noura e Palheiros; Mêda/Mêda, Outeiro de Gatos e Fonte Longa; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/União das freguesias de Paradela e Granjinha; Torre De Moncorvo/União das freguesias de Adeganha e Cardanha; Vila Flor/União das freguesias de Vila Flor e Nabo; Vila Flor/União das freguesias de Vilas Boas e Vilarinho das Azenhas; Vila Real/Vila Real | Quintas de Fontoura, do Prado e das Várzeas (Várzea de Abrunhais, Lamego); Propriedades de D. Maria Angélica de Sousa Pinto Barroso (Frechas, Mirandela); Propriedades da Sociedade Clemente Meneres (Avantos, Carvalhais, Frechas e Romeu, Mirandela); Quintas da Peça e das Trigueiras e propriedades do Vimieiro (Vilas Boas, Vila Flor) |
| Duriense | IGP | [Portaria n.º 1197/2006](https://www.ivdp.pt/pt/docs/legislacao/235.pdf) | 2,618 | Armamar/Armamar; Carrazeda De Ansiães/União das freguesias de Lavandeira, Beira Grande e Selores; Murça/União das freguesias de Noura e Palheiros; Mêda/Mêda, Outeiro de Gatos e Fonte Longa; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/União das freguesias de Paradela e Granjinha; Torre De Moncorvo/União das freguesias de Adeganha e Cardanha; Vila Flor/União das freguesias de Vila Flor e Nabo; Vila Flor/União das freguesias de Vilas Boas e Vilarinho das Azenhas; Vila Real/Vila Real | Quintas de Fontoura, do Prado e das Várzeas (Várzea de Abrunhais, Lamego); Propriedades de D. Maria Angélica de Sousa Pinto Barroso (Frechas, Mirandela); Propriedades da Sociedade Clemente Meneres (Avantos, Carvalhais, Frechas e Romeu, Mirandela); Quintas da Peça e das Trigueiras e propriedades do Vimieiro (Vilas Boas, Vila Flor) |
| Baixo Corgo (douro) | Sub-região | [Decreto-Lei n.º 254/98](https://faolex.fao.org/docs/pdf/por23920.pdf) | 398 | Armamar/Armamar; Vila Real/Vila Real | Quintas de Fontoura, do Prado e das Várzeas (Várzea de Abrunhais, Lamego) |
| Cima Corgo (douro) | Sub-região | [Decreto-Lei n.º 254/98](https://faolex.fao.org/docs/pdf/por23920.pdf) | 969 | Carrazeda De Ansiães/União das freguesias de Lavandeira, Beira Grande e Selores; Murça/União das freguesias de Noura e Palheiros; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/União das freguesias de Paradela e Granjinha |  |
| Douro Superior (douro) | Sub-região | [Decreto-Lei n.º 254/98](https://faolex.fao.org/docs/pdf/por23920.pdf) | 1,251 | Mêda/Mêda, Outeiro de Gatos e Fonte Longa; Torre De Moncorvo/União das freguesias de Adeganha e Cardanha; Vila Flor/União das freguesias de Vila Flor e Nabo; Vila Flor/União das freguesias de Vilas Boas e Vilarinho das Azenhas | Propriedades de D. Maria Angélica de Sousa Pinto Barroso (Frechas, Mirandela); Propriedades da Sociedade Clemente Meneres (Avantos, Carvalhais, Frechas e Romeu, Mirandela); Quintas da Peça e das Trigueiras e propriedades do Vimieiro (Vilas Boas, Vila Flor) |
| Vinho Verde | DOP | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 8,399 |  |  |
| Minho | IGP | [Caderno de especificações PGI-PT-A1536](https://webgate.ec.europa.eu/eambrosia-api/api/v1/attachments/16913) | 8,399 |  |  |
| Monção e Melgaço (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 450 |  |  |
| Lima (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 1,269 |  |  |
| Cávado (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 1,246 |  |  |
| Ave (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 1,469 |  |  |
| Basto (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 812 |  |  |
| Sousa (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 692 |  |  |
| Amarante (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 503 |  |  |
| Baião (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 513 |  |  |
| Paiva (vinho-verde) | Sub-região | [Portaria n.º 668/2010, republicada pela Portaria n.º 152/2015](https://files.diariodarepublica.pt/1s/2015/05/10100/0313603145.pdf) | 129 |  |  |
| Dão | DOP | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 3,764 |  |  |
| Lafões | DOP | [Decreto-Lei n.º 296/90](https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Lafoes.pdf) | 688 |  |  |
| Terras do Dão | IGP | [Portaria n.º 593/2010](https://wipolex-resources-eu-central-1-358922420655.s3.amazonaws.com/edocs/lexdocs/laws/pt/pt/pt121pt.pdf) | 5,150 |  |  |
| Alva (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 434 |  |  |
| Besteiros (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 650 | Tondela/União das freguesias de Caparrosa e Silvares |  |
| Castendo (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 152 |  |  |
| Serra da Estrela (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 426 |  |  |
| Silgueiros (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 106 |  |  |
| Terras de Azurara (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 219 |  |  |
| Terras de Senhorim (dao) | Sub-região | [Decreto-Lei n.º 376/93](https://faolex.fao.org/docs/pdf/por26220.pdf) | 243 |  |  |
| Terras de Lafões (terras-do-dao) | Sub-região | [Portaria n.º 593/2010](https://wipolex-resources-eu-central-1-358922420655.s3.amazonaws.com/edocs/lexdocs/laws/pt/pt/pt121pt.pdf) | 1,210 |  |  |
| Madeira | DOP | [Portaria n.º 40/2015, artigo 6.º](https://joram.madeira.gov.pt/joram/1serie/Ano%20de%202015/ISerie-028-2015-02-13sup2.pdf) | 784 |  |  |
| Madeirense | DOP | [Portaria n.º 40/2015, artigo 6.º](https://joram.madeira.gov.pt/joram/1serie/Ano%20de%202015/ISerie-028-2015-02-13sup2.pdf) | 784 |  |  |
| Terras Madeirenses | IGP | [Portaria n.º 40/2015, artigo 6.º](https://joram.madeira.gov.pt/joram/1serie/Ano%20de%202015/ISerie-028-2015-02-13sup2.pdf) | 784 |  |  |
| Trás-os-Montes | DOP | [Portaria n.º 1204/2006](https://www.ivdp.pt/pt/docs/legislacao/237.pdf) | 3,546 | Chaves/União das freguesias das Eiras, São Julião de Montenegro e Cela; Mirandela/Carvalhais; Mirandela/União das freguesias de Avantos e Romeu; Mirandela/União das freguesias de Franco e Vila Boa; Valpaços/Carrazedo de Montenegro e Curros; Vinhais/União das freguesias de Curopos e Vale de Janeiro |  |
| Chaves (tras-os-montes) | Sub-região | [Portaria n.º 1204/2006](https://www.ivdp.pt/pt/docs/legislacao/237.pdf) | 425 | Chaves/União das freguesias das Eiras, São Julião de Montenegro e Cela |  |
| Planalto Mirandês (tras-os-montes) | Sub-região | [Portaria n.º 1204/2006](https://www.ivdp.pt/pt/docs/legislacao/237.pdf) | 2,031 |  |  |
| Valpaços (tras-os-montes) | Sub-região | [Portaria n.º 1204/2006](https://www.ivdp.pt/pt/docs/legislacao/237.pdf) | 1,090 | Mirandela/Carvalhais; Mirandela/União das freguesias de Avantos e Romeu; Mirandela/União das freguesias de Franco e Vila Boa; Valpaços/Carrazedo de Montenegro e Curros; Vinhais/União das freguesias de Curopos e Vale de Janeiro |  |
| Transmontano | IGP | [Portaria n.º 1203/2006](https://www.ivdp.pt/pt/docs/legislacao/236.pdf) | 9,190 | Carrazeda De Ansiães/União das freguesias de Lavandeira, Beira Grande e Selores; Murça/União das freguesias de Noura e Palheiros; Torre De Moncorvo/União das freguesias de Adeganha e Cardanha; Vila Flor/União das freguesias de Vila Flor e Nabo; Vila Flor/União das freguesias de Vilas Boas e Vilarinho das Azenhas; Vila Real/Vila Real | Exclusão: propriedades em Frechas, Avantos, Carvalhais e Romeu (Mirandela) |
| Távora-Varosa | DOP | [Portaria n.º 151/2012](https://faolex.fao.org/docs/pdf/por114231.pdf) | 473 | Armamar/Armamar; Armamar/União das freguesias de Aricera e Goujoim; Lamego/União das freguesias de Cepões, Meijinhos e Melcões; Lamego/Várzea de Abrunhais; Sernancelhe/União das freguesias de Ferreirim e Macieira; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/União das freguesias de Paradela e Granjinha; Tarouca/União das freguesias de Granja Nova e Vila Chã da Beira |  |
| Terras de Cister | IGP | [Portaria n.º 151/2012](https://faolex.fao.org/docs/pdf/por114231.pdf) | 989 | Armamar/Aldeias; Armamar/Armamar; Lamego/Várzea de Abrunhais; São João Da Pesqueira/União das freguesias de Vilarouco e Pereiros; Tabuaço/Sendim; Tabuaço/União das freguesias de Paradela e Granjinha |  |
| Bairrada | DOP | [Portaria n.º 212/2014](https://informador.pt/legislacao/diploma/portaria-n-o-212-2014/) | 1,049 | Aveiro/Requeixo, Nossa Senhora de Fátima e Nariz; Coimbra/União das freguesias de Antuzede e Vil de Matos; Águeda/União das freguesias de Travassô e Óis da Ribeira |  |
| Beira Atlântico | IGP | [Caderno de especificações IG Beira Atlântico](https://www.ivv.gov.pt/wp-content/uploads/2026/02/IG_Beira-Atlantico.pdf) | 6,258 |  |  |
| Beira Interior | DOP | [Decreto-Lei n.º 442/99](https://faolex.fao.org/docs/pdf/por26025.pdf) | 5,623 | Almeida/União das freguesias de Malpartida e Vale de Coelha; Celorico Da Beira/União das freguesias de Celorico (São Pedro e Santa Maria) e Vila Boa do Mondego; Mêda/União das freguesias de Vale Flor, Carvalhal e Pai Penela; Sabugal/União das freguesias de Santo Estêvão e Moita; Trancoso/União das freguesias de Trancoso (São Pedro e Santa Maria) e Souto Maior |  |
| Castelo Rodrigo (beira-interior) | Sub-região | [Decreto-Lei n.º 442/99](https://faolex.fao.org/docs/pdf/por26025.pdf) | 568 | Almeida/União das freguesias de Malpartida e Vale de Coelha |  |
| Cova da Beira (beira-interior) | Sub-região | [Decreto-Lei n.º 442/99](https://faolex.fao.org/docs/pdf/por26025.pdf) | 4,065 | Sabugal/União das freguesias de Santo Estêvão e Moita |  |
| Pinhel (beira-interior) | Sub-região | [Decreto-Lei n.º 442/99](https://faolex.fao.org/docs/pdf/por26025.pdf) | 990 | Celorico Da Beira/União das freguesias de Celorico (São Pedro e Santa Maria) e Vila Boa do Mondego; Mêda/União das freguesias de Vale Flor, Carvalhal e Pai Penela; Trancoso/União das freguesias de Trancoso (São Pedro e Santa Maria) e Souto Maior |  |
| Terras da Beira | IGP | [Caderno de especificações IG Terras da Beira](https://ivv.leadershipbt.com/wp-content/uploads/2026/02/IG_Terras-da-Beira.pdf) | 10,553 | Mêda/Mêda, Outeiro de Gatos e Fonte Longa |  |
| Alenquer | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 304 |  |  |
| Arruda | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 161 | Sobral De Monte Agraço/Santo Quintino; Vila Franca De Xira/União das freguesias de Alhandra, São João dos Montes e Calhandriz; Vila Franca De Xira/União das freguesias de Castanheira do Ribatejo e Cachoeiras |  |
| Bucelas | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 46 | Loures/Fanhões | Lugares de Pintéus, Manjoeira e Arneiro (Santo Antão do Tojal, Loures) |
| Carcavelos | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 58 | Oeiras/União das freguesias de Oeiras e São Julião da Barra, Paço de Arcos e Caxias | Lugares de Carrascal de Manique de Baixo e Bicesse (Alcabideche) e de Livramento e Alapraia (Estoril), Cascais |
| Colares | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 154 | Sintra/União das freguesias de Sintra (Santa Maria e São Miguel, São Martinho e São Pedro de Penaferrim) |  |
| Encostas d'Aire | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 1,810 | Alcobaça/União das freguesias de Coz, Alpedriz e Montes; Leiria/União das freguesias de Colmeias e Memória; Leiria/União das freguesias de Santa Catarina da Serra e Chainça |  |
| Alcobaça (encostas-d-aire) | Sub-região | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 392 | Alcobaça/União das freguesias de Coz, Alpedriz e Montes |  |
| Ourém (encostas-d-aire) | Sub-região | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 417 |  |  |
| Óbidos | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 444 | Caldas Da Rainha/União das freguesias de Caldas da Rainha - Nossa Senhora do Pópulo, Coto e São Gregório; Óbidos/Santa Maria, São Pedro e Sobral da Lagoa |  |
| Torres Vedras | DOP | [Portaria n.º 57/2021](https://files.diariodarepublica.pt/1s/2021/03/05000/0001200045.pdf) | 566 | Sobral De Monte Agraço/Santo Quintino |  |
| Lisboa | IGP | [Portaria n.º 130/2014](https://faolex.fao.org/docs/pdf/por135418.pdf) | 5,618 |  |  |
| Estremadura (lisboa) | Sub-região | [Portaria n.º 130/2014](https://faolex.fao.org/docs/pdf/por135418.pdf) | 3,061 |  |  |
| Alta-Estremadura (lisboa) | Sub-região | [Portaria n.º 130/2014](https://faolex.fao.org/docs/pdf/por135418.pdf) | 2,556 |  |  |
| Do Tejo | DOP | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 6,564 |  |  |
| Almeirim (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 561 |  |  |
| Cartaxo (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 421 |  |  |
| Chamusca (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 2,117 |  |  |
| Coruche (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 1,637 |  |  |
| Santarém (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 825 |  |  |
| Tomar (do-tejo) | Sub-região | [Portaria n.º 140/2010](https://www.cvrtejo.pt/Assets/Ficheiros/paginas/portaria-140-2010-do-do-tejo.pdf) | 1,002 |  |  |
| Tejo | IGP | [Caderno de especificações PGI-PT-A1547](https://webgate.ec.europa.eu/eambrosia-api/api/v1/attachments/22337) | 6,564 |  |  |
| Palmela | DOP | [Portaria n.º 783/2009](https://vinhosdesetubal.pt/wp-content/uploads/2017/08/Legislacao_DOPalmela.pdf) | 1,223 |  |  |
| Setúbal | DOP | [Portaria n.º 118/2014](https://informador.pt/legislacao/diploma/portaria-n-o-118-2014/) | 1,223 |  |  |
| Península de Setúbal | IGP | [Portaria n.º 346/2013](https://vinhosdesetubal.pt/wp-content/uploads/2017/08/LegislacaoIG.pdf) | 5,214 |  |  |
| Alentejo | DOP | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 7,298 | Alandroal/Santiago Maior; Alandroal/Terena (São Pedro); Alandroal/União das freguesias de Alandroal (Nossa Senhora da Conceição), São Brás dos Matos (Mina do Bugalho) e Juromenha (Nossa Senhora do Loreto); Castelo De Vide/Santa Maria da Devesa; Castelo De Vide/Santiago Maior; Castelo De Vide/São João Baptista; Crato/União das freguesias de Crato e Mártires, Flor da Rosa e Vale do Peso; Elvas/Terrugem; Estremoz/Glória; Estremoz/União das freguesias de São Bento do Cortiço e Santo Estêvão; Estremoz/União das freguesias do Ameixial (Santa Vitória e São Bento); Estremoz/Veiros; Marvão/Santa Maria de Marvão; Marvão/Santo António das Areias; Marvão/São Salvador da Aramenha; Monforte/Santo Aleixo; Moura/União das freguesias de Moura (Santo Agostinho e São João Baptista) e Santo Amador; Redondo/Montoito; Serpa/Brinches; Serpa/Pias; Serpa/União das freguesias de Serpa (Salvador e Santa Maria); Serpa/Vale de Vargo; Serpa/Vila Nova de São Bento; Sousel/Casa Branca; Vila Viçosa/Bencatel; Vila Viçosa/Nossa Senhora da Conceição e São Bartolomeu; Vila Viçosa/Pardais; Évora/Canaviais; Évora/Nossa Senhora da Graça do Divor; Évora/Nossa Senhora de Machede; Évora/São Miguel de Machede; Évora/Torre de Coelheiros; Évora/União das freguesias de Bacelo e Senhora da Saúde; Évora/União das freguesias de Malagueira e Horta das Figueiras; Évora/União das freguesias de Nossa Senhora da Tourega e Nossa Senhora de Guadalupe; Évora/União das freguesias de São Manços e São Vicente do Pigeiro; Évora/União das freguesias de São Sebastião da Giesteira e Nossa Senhora da Boa Fé |  |
| Portalegre (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 1,059 | Castelo De Vide/Santa Maria da Devesa; Castelo De Vide/Santiago Maior; Castelo De Vide/São João Baptista; Crato/União das freguesias de Crato e Mártires, Flor da Rosa e Vale do Peso; Marvão/Santa Maria de Marvão; Marvão/Santo António das Areias; Marvão/São Salvador da Aramenha; Sousel/Casa Branca | ≤ 700 m |
| Borba (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 1,038 | Alandroal/União das freguesias de Alandroal (Nossa Senhora da Conceição), São Brás dos Matos (Mina do Bugalho) e Juromenha (Nossa Senhora do Loreto); Elvas/Terrugem; Estremoz/Glória; Estremoz/União das freguesias de São Bento do Cortiço e Santo Estêvão; Estremoz/União das freguesias do Ameixial (Santa Vitória e São Bento); Estremoz/Veiros; Monforte/Santo Aleixo; Vila Viçosa/Bencatel; Vila Viçosa/Nossa Senhora da Conceição e São Bartolomeu; Vila Viçosa/Pardais |  |
| Redondo (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 770 | Alandroal/Santiago Maior; Alandroal/Terena (São Pedro); Évora/Nossa Senhora de Machede; Évora/São Miguel de Machede |  |
| Reguengos (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 719 | Redondo/Montoito; Évora/União das freguesias de São Manços e São Vicente do Pigeiro |  |
| Vidigueira (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 754 |  |  |
| Évora (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 1,429 | Évora/Canaviais; Évora/Nossa Senhora da Graça do Divor; Évora/Nossa Senhora de Machede; Évora/Torre de Coelheiros; Évora/União das freguesias de Bacelo e Senhora da Saúde; Évora/União das freguesias de Malagueira e Horta das Figueiras; Évora/União das freguesias de Nossa Senhora da Tourega e Nossa Senhora de Guadalupe; Évora/União das freguesias de São Manços e São Vicente do Pigeiro; Évora/União das freguesias de São Sebastião da Giesteira e Nossa Senhora da Boa Fé |  |
| Granja-Amareleja (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 862 | Moura/União das freguesias de Moura (Santo Agostinho e São João Baptista) e Santo Amador |  |
| Moura (alentejo) | Sub-região | [Decreto-Lei n.º 265/98](https://faolex.fao.org/docs/pdf/por23946.pdf) | 1,288 | Moura/União das freguesias de Moura (Santo Agostinho e São João Baptista) e Santo Amador; Serpa/Brinches; Serpa/Pias; Serpa/União das freguesias de Serpa (Salvador e Santa Maria); Serpa/Vale de Vargo; Serpa/Vila Nova de São Bento |  |
| Alentejano | IGP | [Caderno de especificações IG Alentejano](https://www.ivv.gov.pt/wp-content/uploads/2026/02/IG_Alentejano.pdf) | 23,741 |  |  |
| Lagos | DOP | [Caderno de especificações DO Lagos](https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Lagos.pdf) | 681 | Aljezur/Aljezur; Aljezur/Bordeira; Aljezur/Odeceixe; Lagos/Barão de São João; Lagos/Bensafrim; Lagos/Odiáxere; Vila Do Bispo/Barão de São Miguel; Vila Do Bispo/Budens |  |
| Portimão | DOP | [Caderno de especificações DO Portimão](https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Portimao.pdf) | 182 | Portimão/Mexilhoeira Grande; Portimão/Portimão |  |
| Lagoa | DOP | [Caderno de especificações DO Lagoa](https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Lagoa.pdf) | 1,264 | Loulé/Alte; Loulé/Querença; Loulé/Salir; Loulé/Tôr; Silves/Silves; Silves/São Bartolomeu de Messines |  |
| Tavira | DOP | [Caderno de especificações DO Tavira](https://www.ivv.gov.pt/wp-content/uploads/2026/02/DO_Tavira.pdf) | 1,007 | Castro Marim/Castro Marim; São Brás De Alportel/São Brás de Alportel; Tavira/Cabanas de Tavira; Tavira/Conceição; Tavira/Santa Catarina da Fonte do Bispo; Tavira/Santo Estêvão; Tavira/União das freguesias de Tavira (Santa Maria e Santiago) |  |
| Algarve | IGP | [Caderno de especificações IG Algarve](https://www.ivv.gov.pt/wp-content/uploads/2026/02/IG_Algarve.pdf) | 4,997 |  |  |
| Biscoitos | DOP | [Portaria n.º 30/2019 (Açores)](https://jo.azores.gov.pt/api/public/ato/110031fe-e785-4bf1-94e4-3a9393751dd0/pdfOriginal) | 4 |  | ≤ 100 m |
| Graciosa | DOP | [Portaria n.º 30/2019 (Açores)](https://jo.azores.gov.pt/api/public/ato/110031fe-e785-4bf1-94e4-3a9393751dd0/pdfOriginal) | 41 |  | ≤ 150 m |
| Pico | DOP | [Portaria n.º 30/2019 (Açores)](https://jo.azores.gov.pt/api/public/ato/110031fe-e785-4bf1-94e4-3a9393751dd0/pdfOriginal) | 44 |  | Baía de Canas (Prainha, São Roque do Pico); Engrade e Manhenha (Piedade, Lajes do Pico); ≤ 100 m |
| Açores | IGP | [Portaria n.º 30/2019 (Açores)](https://jo.azores.gov.pt/api/public/ato/110031fe-e785-4bf1-94e4-3a9393751dd0/pdfOriginal) | 2,323 |  |  |

## 한계
- 2025년에 나뉘지 않은 freguesia 중 법령 뒤에 새로 생긴 곳이 있는지는 전수로 확인하지 않았다.
- 참고 경계다. 포도밭, 소유 경계, 법정 경계의 확정에 쓰지 않는다.
- Vinho Verde 하위 구역 표는 open-wine-map이 옮긴 Portaria 표를 읽었다.
- 알렌테주는 도로나 하천으로 정한 경계가 있어 freguesia 전체를 그린 곳이 실제보다 넓다.
- km²는 그린 도형의 넓이이며 재배 면적이 아니다.
