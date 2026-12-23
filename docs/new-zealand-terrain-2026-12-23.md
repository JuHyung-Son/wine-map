# 뉴질랜드 3D 지형 (2026-12-23)

뉴질랜드 산지 3곳과 전국의 3D 지형은 LINZ 공개 고도 자료로 만든다. LiDAR 1 m DEM을 먼저 쓰고, LiDAR가 없는 곳만 8 m 등고선 DEM으로 채운다.

## 출처

두 자료 모두 CC BY 4.0이고 좌표계는 EPSG:2193이다. 화면 출처 표기는 `LINZ CC BY 4.0`이다.

| 자료 | 위치 | 성격 |
|---|---|---|
| New Zealand LiDAR 1m DEM | [collection.json](https://nz-elevation.s3-ap-southeast-2.amazonaws.com/new-zealand/new-zealand/dem_1m/2193/collection.json) | 2008~2026년 항공 LiDAR |
| New Zealand Contour-Interpolated 8m DEM | [collection.json](https://nz-elevation.s3-ap-southeast-2.amazonaws.com/new-zealand/new-zealand-contour/dem_8m/2193/collection.json) | 20 m 등고선 보간(Geographx 제작). LINZ는 지도 표현용이며 지형 분석에는 맞지 않는다고 안내한다 |

## 만들기

```sh
uv run scripts/build_nz_terrain.py                # 4개 모두
uv run scripts/build_nz_terrain.py marlborough    # 하나만
```

결과는 `.data/build/<산지>-terrain.pmtiles`다. 512 px Terrarium PNG이고 산지는 z5~12, 전국은 z5~11이다. 1 m 원본 전체를 받지 않고 z12용 8 m, z11 이하용 16 m 단계만 읽는다. 받은 도엽과 타일은 `.data`에 남아서 중단해도 이어서 만든다.

| 파일 | 타일 | 크기 |
|---|---:|---:|
| `marlborough-terrain` | 780 | 128 MB |
| `central-otago-terrain` | 983 | 190 MB |
| `hawkes-bay-terrain` | 1,052 | 125 MB |
| `new-zealand-terrain` | 9,950 | 372 MB |

- 고도는 z10 이하 1 m, z11 0.5 m, z12 0.25 m 단위로 반올림한다.
- 바다와 자료가 없는 곳은 0 m다. 음수는 해안 저지대와 노천 광산에서 나온다. 최저는 와이히 광산의 -83.5 m다.

## 두 자료의 경계

LiDAR와 등고선 DEM을 그대로 붙이면 경계에 단차가 보인다. 그래서 LiDAR 안쪽 200 m에서 등고선 DEM으로 서서히 바꾼다. 등고선 DEM으로 채우지 않는 해안에는 적용하지 않는다.

이웃한 8 m 칸의 높이 차이(절댓값, 중앙값 / 95%)는 다음과 같다.

| 산지 | 원래 지형 | 그대로 붙임 | 처리 후 |
|---|---:|---:|---:|
| Marlborough | 0.06 / 1.53 m | 1.69 / 5.41 m | 0.03 / 1.25 m |
| Central Otago | 1.28 / 6.25 m | 3.88 / 16.59 m | 1.26 / 6.17 m |
| Hawke's Bay | 0.67 / 4.29 m | 3.60 / 15.42 m | 0.71 / 4.34 m |

"원래 지형"은 같은 자리의 등고선 DEM만 본 값이다. Marlborough는 범위 안 육지가 거의 모두 LiDAR라서 경계가 173칸뿐이다.

## 확인한 고도

| 지점 | 타일 | 알려진 값 |
|---|---:|---:|
| Aoraki/Mount Cook (z11) | 3,703 m | 3,724 m |
| Ruapehu (z11) | 2,780.5 m | 2,797 m |
| Tapuae-o-Uenuku (z12) | 2,879.5 m | 2,885 m |
| Te Mata Peak (z12) | 396.25 m | 399 m |
| Blenheim (z12) | 3.5 m | 약 5 m |

봉우리는 한 칸(z11 약 28 m, z12 약 14 m)의 평균이라 실제보다 낮게 나온다.
