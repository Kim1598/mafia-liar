# 자료 출처와 사용 조건

이 시뮬레이터의 차량, 창작 코스, 도시, 광고판의 상표는 모두 직접 만든 것입니다. 아래는 밖에서 가져온 것입니다.

## 3D 엔진

- three.js — MIT License (`lib/three.LICENSE.txt`)

## 실제 서킷 3곳 (스파-프랑코르샹, 몬차, 스즈카)

공개 자료로 만든 **비공식 재현**입니다. 해당 서킷, 경기 단체와 제휴하거나 승인받지 않았습니다.
가공한 자료는 `js/realtracks.js`에 들어 있습니다.

| 자료 | 출처 | 사용 조건 |
| --- | --- | --- |
| 트랙 중심선 | [TUMFTM racetrack-database](https://github.com/TUMFTM/racetrack-database) | LGPL-3.0 (`lib/racetrack-database.LICENSE.txt`) |
| 위 자료의 바탕 지도 | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors | ODbL 1.0 |
| 땅 높이 | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) — EU-DEM: produced using Copernicus data and information funded by the European Union / SRTM: courtesy of the U.S. Geological Survey | 출처 표시 |
| 숲·들·시가지 구분 | © [ESA WorldCover](https://esa-worldcover.org) project 2021, contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium | CC BY 4.0 |

고친 점: 중심선을 4m 간격으로 다시 나누고 다듬었으며, 노면 높이는 알려진 고저차에 맞췄습니다. 지형 높이와 토지 구분은 격자로 줄였습니다.
