# WineGIS 실시간 녹화기

macOS에서 별도 임시 Chrome 프로필을 열어 WineGIS 보관함의 촬영하기와 MP4 저장을 실행한다. 개인 Chrome 프로필은 사용하지 않는다. 기본 대상은 https://winegis.com 이며 로컬 Go 서버는 필요 없다. Google 태그 및 분석 요청은 탐색 전에 차단한다.

## 실행

Node.js 22.16 이상, Google Chrome, PATH에 있는 ffprobe가 필요하다. 로그인한 데스크톱에서 실행하고 녹화 창을 최소화하거나 지도를 조작하지 않는다.

저장소 루트에서 실행한다.

```sh
npm --prefix tools/recorder ci
npm --prefix tools/recorder test
npm --prefix tools/recorder start
```

- HTTP 서버는 127.0.0.1에만 바인딩한다. 포트는 `WINEGIS_RECORDER_PORT`(기본 18790), 촬영 대상은 `WINEGIS_BASE_URL`로 바꾼다. 신뢰하는 WineGIS 주소만 사용한다.
- 서버와 MCP는 `WINEGIS_RECORDER_TOKEN`을 우선 사용한다. 없으면 서버가 첫 시작 때 `~/.config/winegis/recorder.token`을 0600으로 생성한다. 토큰을 출력하거나 클라이언트 설정에 붙여 넣지 않는다.
- Ctrl+C 또는 SIGTERM으로 종료한다. 진행 중인 녹화는 취소된다. 작업 정보는 메모리에만 있으므로 재시작 전 필요한 파일을 받는다. 서버는 `~/.cache/winegis/clips`에서 완료 후 24시간이 지난 파일을 매분 정리한다. 재시작 시 남은 파일은 수정 시간 기준으로 정리한다.

## HTTP

`GET /health`는 인증 없이 호출할 수 있다. Chrome을 열어 WebGL을 검사하고 결과를 캐시한다. 녹화할 때는 다시 검사한다. `ok`는 GPU 상태이며 사이트나 ffprobe의 가용성은 의미하지 않는다.

```sh
curl -sS http://127.0.0.1:18790/health
```

모든 `/v1/` 요청은 Bearer 인증이 필요하다. 다른 터미널에서 아래 예제를 실행한다. 셸 추적은 끄고 인증 헤더를 표준 입력으로 전달한다.

```sh
set +x
api() {
  printf 'Authorization: Bearer %s\n' "${WINEGIS_RECORDER_TOKEN:-$(cat ~/.config/winegis/recorder.token)}" |
    curl -fsS -H @- "http://127.0.0.1:${WINEGIS_RECORDER_PORT:-18790}/v1/clips$1" "${@:2}"
}
api '' -H 'Content-Type: application/json' -d '{
  "aspect_ratio":"9:16","show_credits":false,
  "scenes":[
    {"camera":{"center":[4.955,47.18],"zoom":13.4,"pitch":30},"duration":2.5},
    {"camera":{"center":[4.959,47.18],"zoom":13.4,"pitch":30},"move":2,"duration":2.5}
  ]
}'
# 응답의 id로 교체한다.
id='REPLACE_WITH_ID'
api "/$id"
# completed 확인 후
api "/$id/file" -o clip.mp4
ffprobe -v error -show_streams clip.mp4
```

- POST /v1/clips → 202 `{"id":"…","status":"queued"}`. 입력 오류는 400, 인증 실패는 401, 녹화 중 추가 요청은 429다.
- GET /v1/clips/:id → queued → recording → completed 또는 failed. 완료 시 `probe`에 width, height, fps, duration(초), codec이 들어간다. 실패 시 `error`를 확인한다. 없는 작업은 404다.
- GET /v1/clips/:id/file → video/mp4. 완료 전이나 실패한 작업은 409다.

### 날씨 장면 예

```json
{"scenes":[
  {"region":"rhone","camera":{"center":[4.835,45.075],"zoom":12.6,"pitch":62,"bearing":20},
   "sunlight":{"date":"2025-01-29","minutes":720},"weather":{}},
  {"region":"bordeaux","camera":{"center":[-0.25,44.87],"zoom":12.2,"pitch":62,"bearing":20},"move":0,
   "sunlight":{"date":"2023-11-04","minutes":600},"weather":{}},
  {"region":"barolo","camera":{"center":[7.95,44.61],"zoom":12.6,"pitch":60},"move":0,
   "sunlight":{"date":"0621","minutes":360,"play":true}}
]}
```

### 입력

`scenes`는 순서대로 1~100개, 전체 시간은 0초 초과 600초 이하다. `aspect_ratio`는 기본 9:16 또는 16:9, 1:1, screen, free(초기 자유 영역)이다. `show_credits`는 기본 false다. 공개할 때 필요한 출처는 별도로 표기한다.

각 장면의 필수 항목은 `camera.center`([경도, 위도], ±180, ±85)와 `camera.zoom`(7~18)이다. 선택 항목은 다음과 같다.

- `camera.bearing`(±360), `camera.pitch`(0~75)는 기본 0도다. `name`은 최대 80자다.
- `duration`은 유지 시간(기본 5초), `move`는 이전 장면에서 이동하는 시간(0~60초, 기본 3초, 첫 장면 제외)이다. `rotate` 기본 false, `speed` 기본 6도/초(1~30), `direction`은 1(기본) 또는 -1이다.
- `region`은 WineGIS 산지 ID(기본 burgundy), `lang`은 en(기본), ko, ja 중 하나다. `terrain` 기본 true, `basemap`은 satellite(기본) 또는 plan, `analysis`는 none(기본), slope, aspect 중 하나다.
- `sunlight`는 태양 위치와 경사면 음영이다. `date`는 `YYYY-MM-DD`(1981년부터) 또는 절기 `0321`·`0621`·`0921`·`1221`, `minutes`는 현지 태양시의 자정부터 분(0~1439)이다. `play`(기본 false)를 켜면 촬영하는 동안 초당 125분씩 시간이 흐른다.
- `weather`는 `wind`, `rain`(비·눈), `clouds`(구름·안개)를 보여 준다. 셋 다 기본 true이므로 `{}`면 모두 켜진다. `sunlight`의 날짜가 있으면 그 시각의 실제 날씨라서 다시 찍어도 같고, `sunlight`가 없으면 현재 날씨(라이브)다. 절기에는 연도가 없어 함께 쓸 수 없다. 카메라가 이동하거나 회전하는 동안에는 바람이 보이지 않으므로 바람 장면은 고정으로 찍는다.
- `layers`는 grades, vineyards, lieuxdits, soil, hydro, terroir, domaines, crus의 불리언 설정과 soilOpacity(0~1)를 일부만 지정해도 된다. 기본값과 지원 산지는 scenes.mjs에 있다.

## MCP

HTTP 서버를 먼저 실행한다. MCP 클라이언트에 다음 stdio 설정을 추가하고 절대 경로를 바꾼다. 기본 주소를 바꿀 때만 `WINEGIS_RECORDER_URL`을 설정한다. 이 주소로 토큰이 전송되므로 신뢰하는 로컬 서버만 지정한다.

```json
{
  "mcpServers": {
    "winegis": {
      "command": "node",
      "args": ["/absolute/path/to/tools/recorder/mcp.mjs"],
      "env": { "WINEGIS_RECORDER_URL": "http://127.0.0.1:18790" }
    }
  }
}
```

- `record_winegis_clip`은 POST와 같은 입력을 받고 기본적으로 완료까지 기다린다. 긴 작업은 `wait: false`로 ID만 먼저 받는다.
- `get_winegis_clip`은 `id`로 상태를 읽는다.
- `fetch_winegis_clip`은 `id`와 `dest_path`를 받는다. MCP 호스트에서 기존 디렉터리 안의 새 파일 경로를 지정한다. 기존 파일은 덮어쓰지 않는다.

터미널에서 직접 stdio를 실행할 때는 `npm --silent --prefix tools/recorder run mcp`를 사용한다.
