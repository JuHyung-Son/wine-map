# WineGIS 로컬 미디어 API

릴스용 지도 원본은 이 API로 촬영한다. 로컬 WineGIS 앱의 장면 링크를 Chromium에서 열고 실제 지도와 위치 마커를 PNG 또는 무음 MP4로 저장한다. 공개 서버나 게시 도구가 아니다.

## 시작

저장소 루트에서 Node 22, Go, Chromium, FFmpeg(libx264), 지도 데이터(`.data/build`)를 준비한다. 이미 로컬 지도 서버가 실행 중이면 해당 주소를 사용한다.

```sh
npm --prefix web ci
npm --prefix web run build
go run ./cmd/server -addr 127.0.0.1:8090
```

다른 터미널에서 API를 실행한다.

```sh
cd web
npm run media-api:init-token
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
npm run media-api
```

- `CHROME`에는 Playwright의 `chrome-headless-shell` 경로도 쓸 수 있다. macOS 기본은 ANGLE/Metal이다.
- Vite로 확인하려면 Go 서버를 그대로 두고 별도 터미널에서 `npm --prefix web run dev`를 실행한다. API는 `web/`에서 `WINEGIS_MAP_URL=http://127.0.0.1:5173 npm run media-api`로 시작한다. Vite는 `/api`, `/tiles`, `/ign`을 8090으로 전달한다.
- API 기본값은 `MEDIA_API_HOST=127.0.0.1`, `MEDIA_API_PORT=8787`이다. 지도 기본값은 `WINEGIS_MAP_URL=http://127.0.0.1:8090`이다. 호스트는 양쪽 모두 숫자 주소 `127.0.0.1`만 허용한다.
- 서버는 `WINEGIS_MEDIA_API_TOKEN`을 먼저 읽고 없으면 본인 소유의 `~/.config/winegis/media-api.token`(0600)을 읽는다. 초기화 명령은 없는 파일만 만들고 값을 출력하지 않는다. 토큰을 URL, 저장소, 로그, VITE 환경 변수에 넣지 않는다. 토큰을 가진 사람은 모든 작업을 조회할 수 있다.

## 요청과 다운로드

다른 터미널에서 실행한다. 예제에는 curl과 jq가 필요하다. 셸 추적을 끄고 인증 헤더를 표준 입력으로 넘긴다. 인증은 상태 확인과 없는 경로에도 필요하다.

```sh
set +x
WINEGIS_MEDIA_API_TOKEN=${WINEGIS_MEDIA_API_TOKEN:-$(cat ~/.config/winegis/media-api.token)}
api() {
  printf 'Authorization: Bearer %s\n' "$WINEGIS_MEDIA_API_TOKEN" | curl -fsS -H @- "$@"
}
base=http://127.0.0.1:8787/v1/renders
api http://127.0.0.1:8787/health
job=$(api -H 'Content-Type: application/json' --data-binary '
{"format":"mp4","width":1080,"height":1920,"duration":7,"scene":{"basemap":"satellite","terrain":true,"lang":"en","camera":{"center":[3.799,47.813],"zoom":14,"pitch":60,"bearing":0},"endCamera":{"center":[3.815,47.829],"zoom":13.3,"pitch":60,"bearing":25}}}
' "$base")
id=$(printf '%s' "$job" | jq -er .id)
while result=$(api "$base/$id"); do
  printf '%s\n' "$result"
  case $(printf '%s' "$result" | jq -r .status) in
    running) sleep 3 ;;
    completed) api "$base/$id/file" -o "$HOME/chablis-test.mp4"; break ;;
    *) break ;;
  esac
done
```

`POST /v1/renders`는 202와 `{id,status,frame,totalFrames}`를 반환한다. `GET /v1/renders/:id`로 진행 상황을 확인한다. `running`은 처리 중, `completed`는 다운로드 가능, `failed`는 실패(`error` 확인)다. 서버는 한 번에 한 작업만 받는다. 작업과 임시 파일은 종료 후 1시간 뒤 정리한다. 재시작하면 작업을 다시 조회할 수 없다.

| HTTP | 의미 |
|---|---|
| 400 | 잘못된 JSON, 1 MiB 초과 또는 계약 오류 |
| 401 | Bearer 인증 누락 또는 불일치 |
| 404 | 알 수 없는 경로 또는 만료된 작업 |
| 409 | 다운로드할 파일이 아직 없거나 작업 실패 |
| 429 | 렌더 중. 대기열이 없으므로 완료 후 다시 요청 |

## 장면 지정

`format`은 `png` 또는 `mp4`, `width`×`height`는 1080×1920 또는 1920×1080이다. MP4에만 `duration`(1~30초, 30fps 정수 프레임 분량)을 넣는다. PNG는 `camera`로 지정한 정지 화면 한 장이다. 알 수 없는 필드는 거부한다.

**영어권 릴스는 `scene`에 `"basemap":"satellite","terrain":true,"lang":"en"`을 모두 넣는다.** 일반 요청은 기본값으로 일반지도·2D·한국어를 쓴다.

| `scene` 필드 | 형식과 기본값 |
|---|---|
| `camera` | `{center:[경도,위도],zoom,pitch,bearing}`. 경도 −130~19.2, 위도 35~49.7, 줌 7~18, 피치 0~75°, 방위 −360~360°. `path`가 없으면 필수 |
| `region` | 앱 `REGIONS`의 키. 기본 `burgundy` |
| `basemap`, `lang` | `plan` 또는 `satellite`. `ko`, `en`, `ja`. 지명은 앱 원어 표기 유지 |
| `terrain`, `terrainExaggeration` | 기본 false. true일 때만 배율 0.1~5 지정 가능. 생략하면 앱 기본 1.6배 |
| `cameraElevation` | 3D 비행의 중심 고도 기준. `smooth`(기본)는 출발·도착 고도를 부드럽게 잇고, `terrain`은 기존처럼 매 프레임 중심 지면을 따라간다. 2D와 정지 장면에는 영향 없음 |
| `analysis` | `none`(기본), `slope`, `aspect` |
| `layers` | 부분 지정. 기본 true는 `grades`, `vineyards`, `lieuxdits`, `domaines`, `crus`. 기본 false는 `soil`(토양·지질), `hydro`. `soilOpacity`는 0~1, 기본 0.6 |
| `selectAppellation`, `selectionKind` | 앱 공유 링크의 `id` 문자열과 `kind`. 기본 `climat` 외에 `bx`, `ava`, `priorat`, `fr` 지원. 한 번에 하나를 선택하며 새 선택은 이전 것을 대체 |
| `annotations` | 최대 50개. 각 항목은 `{id,title,memo,position:[경도,위도]}`. 중복 없는 ID 1~80자, 제목 80자 이하, 메모 2,000자 이하. 마커만 표시하며 메모는 펼치지 않음 |
| `showUI` | 기본 false. 검색·패널·컨트롤을 숨기되 DOM 마커는 유지. true면 앱 UI 포함 |

지도 데이터, 레이어 가시 범위, 지형 지원은 산지와 줌에 따라 달라진다. ID는 이름이 아닌 실제 앱 공유 링크에서 확인한다. 경계가 화면 안에 들어오도록 카메라를 지정한다. 선택이 카메라를 자동 이동시키지는 않는다.

### 연속 비행과 시점별 변경

다음은 2초에 Chablis Grand Cru를 선택하는 MP4 요청 본문이다.

```json
{"format":"mp4","width":1080,"height":1920,"duration":4,"scene":{"basemap":"satellite","terrain":true,"lang":"en","path":[{"t":0,"center":[3.799,47.813],"zoom":14,"pitch":60,"bearing":0},{"t":2,"center":[3.805,47.819],"zoom":14.2,"pitch":55,"bearing":10},{"t":4,"center":[3.812,47.823],"zoom":14.5,"pitch":50,"bearing":25}],"events":[{"t":2,"selectAppellation":"chablis-grand-cru"}]}}
```

- `camera`만 주면 고정한다. `endCamera`를 추가하면 전체 시간에 걸쳐 이동한다. 대신 `path`를 쓰면 각 지점에 카메라 필드와 초 단위 `t`를 넣는다. 2~100점, 처음은 0, 이후 시간은 엄격히 증가하며 마지막은 영상 길이 이하다.
- 출발점의 `ease`는 `smooth`(기본, 속도가 이어지는 단조 3차 보간), `easeInOut`(양끝에서 정지), `linear` 중 하나다. 방위는 짧은 쪽으로 보간한다.
- 마지막 지점 이후 남은 시간 또는 고정 장면에서 `"orbit":{"bearingPerSecond":5}`로 회전한다. 초당 −360~360°다.
- `events`는 최대 100개다. 각 항목에 `t`와 동작 하나(`"selectAppellation":"chablis-grand-cru"`, `"clearSelection":true`, `"setLayers":{"soil":true}`)를 지정한다. 마지막 프레임 시각까지 시간순으로 넣는다. 같은 시각이면 배열 순서대로 반영한다. 변경한 상태는 다음 변경까지 유지한다.
- 프레임 시각은 `i/30`이다. 7초의 마지막 프레임은 209/30초다. 끝점이 반드시 보여야 하면 그 전에 도착하도록 지정한다. 이벤트가 있으면 해당 시각의 장면 링크를 다시 열고 준비가 끝난 후 촬영한다. 로딩 시간은 영상에 들어가지 않는다.

### 비행 고도와 회전

- `smooth`는 타일이 준비된 뒤 양 끝의 지형 배율이 적용된 중심 고도를 읽는다. 두 값 사이를 마지막 경유 시각까지 3차 곡선으로 보간하고 이후에는 도착 고도를 유지한다. 이벤트로 지도를 다시 열어도 같은 곡선을 쓴다. 줌·피치·위도에 따른 카메라 높이 변화는 남는다. 중간 지점에서는 지면과 기준 고도가 달라 지형이 화면 중심에서 벗어날 수 있다.
- **줌 12 이상으로 확대한 뒤에만 회전한다.** 샤블리 전경(줌 9~11)에서 방향이 바뀌면 위치 관계를 읽기 어렵다. 확대 중에는 방위를 유지하고 줌 12 이상인 경유점부터 방위를 바꾼다.
- `path`, `camera`와 `endCamera` 사이의 보간, `orbit`에서 줌 12 미만으로 회전하면 POST 응답과 작업 상태에 `warnings` 배열이 추가된다. 예: `[{"code":"WIDE_ROTATION","message":"Rotate only at zoom 12 or higher.","t":0}]`. `t`는 해당 구간에서 저배율 회전이 시작되는 시각(초)이다. 경고만 로그에 남기고 렌더는 계속한다. 경고가 없으면 필드를 생략한다.

## 검증과 문제 해결

- `web/`에서 `npm run test:media-api`로 브라우저 없이 계약·보간·HTTP를 검사한다.
- `MEDIA_CAMERA_DEBUG=1 npm run media-api`로 시작하면 프레임마다 타일 로딩 후의 카메라 값을 표준 출력에 JSON 한 줄로 남긴다. `altitude`는 해수면 기준 카메라 고도, `elevation`은 중심 기준 고도, `ground`는 중심 지면 높이(m, 지형이 없으면 null)다. `frame`은 0부터 시작하고 `t`는 초, `pitch`와 `bearing`은 도 단위다.
- WebGL 초기화가 실패하면 실행 파일을 확인하고 `GL=swiftshader npm run media-api`로 다시 시도한다. 대기 제한(60초)을 넘기면 지도 서버의 타일 응답과 선택 ID, 산지의 지형 지원을 확인한다.
- MP4는 PNG를 파일로 쌓지 않고 FFmpeg 표준 입력으로 전달한다. 인코딩 실패 시 `ffmpeg`가 PATH에 있고 libx264를 지원하는지 확인한다.
- `ffprobe -v error -count_frames -show_streams "$HOME/chablis-test.mp4"`로 H.264, yuv420p, 크기, 30fps, 프레임 수를 검사한다. 실제 속도와 연속 프레임으로 타일 누락·흔들림·마커·선택을 확인한다. 게시 전 지도 출처와 이용 조건은 별도로 확인한다.
