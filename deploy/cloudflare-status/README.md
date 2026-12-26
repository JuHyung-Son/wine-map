# WineGIS 상태 페이지 (`status.winegis.com`)

Cloudflare Worker 하나가 5분마다 서비스를 측정하고, 결과를 KV에 저장하고, 상태 페이지를 보여준다. `winegis.com`(EC2·CloudFront)과
분리되어 있어 본 서비스가 멈춰도 동작한다. Cloudflare 자체 장애 때는 함께 멈춘다.

| 경로 | 내용 |
| --- | --- |
| `/` | 상태 페이지. 언어는 `?lang=fr\|it\|es\|en\|ja\|ko`, 없으면 브라우저 언어(`Accept-Language`), 그것도 없으면 영어 |
| `/api/status.json` | 최신 측정, 24시간 응답 시간, 90일 집계, 14일 장애 기록 |

## 측정 대상과 판정

대상 32개는 `src/config.ts`에 있다. 모두 실제 데이터가 있는 타일이며 2026-12-23(위성과 독일·오스트리아·칠레·아르헨티나는 2026-12-24)에 200 응답과 크기를 확인했다.

| 구성 요소 | 대상 | 정상 | 지연 | 장애 |
| --- | --- | --- | --- | --- |
| Web App & Core API | `winegis.com/`, `/api/version` | 1초 이하 | 3초 이하 | 3초 초과 |
| Static Terrain & Vector Tiles | `tiles.winegis.com/current`의 12개 권역 지형 12개, 벡터 4개 | 300ms 미만 | 1초 이하 | 1초 초과 |
| Satellite Imagery | 지도와 같은 Esri World Imagery CDN(`server.arcgisonline.com`, `{z}/{y}/{x}`)의 권역별 타일 12개 | 1초 이하 | 3초 이하 | 3초 초과 |
| Dynamic Terrain Overlays | `tiles.winegis.com/current`의 경사·향 타일 2개 | 300ms 미만 | 1초 이하 | 1초 초과 |

- 200이 아닌 응답(204 포함), 빈 본문, 예상과 다른 `Content-Type`, 10초 무응답은 장애다. `/api/version`은 `commit`과 `data_version`도 있어야 한다.
- 응답 시간은 마지막 바이트까지다. Worker가 실행된 Cloudflare 위치에서 잰 값이라 방문자의 체감과 다르다. 위치는 페이지의 "측정 위치"에 나온다.
- 구성 요소는 대상의 절반 이상이 장애면 장애, 하나라도 정상이 아니면 지연이다.
- 정적 타일의 공유 캐시 유지 시간(`s-maxage`, 없으면 `max-age`)이 3600초보다 짧으면 표에 ⚠를 표시한다. 방문자는 타일을 정상으로 받으므로
  상태와 알림에는 반영하지 않는다. 타일 Worker의 7일 캐시 변경이 배포되기 전에는 모든 권역에 ⚠가 나온다.
- 타일 Worker는 엣지 캐시에서 나온 응답에만 `cf-cache-status`를 붙이므로, 없으면 `MISS`로 센다.
- 위성의 캐시 칸은 `X-Cache`(`RefreshHit` 포함)를 우선 읽는다. Worker 자신의 요청을 가리키는 `cf-cache-status: BYPASS`·`DYNAMIC`은 무시하며,
  적중 여부를 알 수 없으면 `–`이다. TTL은 `max-age`를 표시한다.
- 측정 전에 `tiles.winegis.com/`에 `HEAD` 요청을 한 번 보내 연결을 열어 둔다. 첫 타일들의 응답 시간에 연결 시간이 섞이지 않게 하기 위해서다.
- 가동률은 장애가 아닌 측정의 비율이다. 지연은 가동으로 센다. 날짜는 한국 시간이다.
- 측정이 16분 넘게 없으면 페이지는 마지막 상태 대신 "측정이 멈춰 현재 상태를 알 수 없습니다"를 표시한다.

## 내 브라우저 실측

페이지의 스크립트(`src/browser.ts`)가 방문자의 브라우저에서 직접 잰다. 페이지를 열 때(5분 자동 새로고침 포함)와 "다시 측정"을 누를 때 실행하며,
결과는 서버로 보내거나 저장하지 않고 가동률·알림에도 쓰지 않는다.

| 항목 | 방법 |
| --- | --- |
| WineGIS 첫 화면 | `https://winegis.com/` 요청 한 번. CORS 헤더가 없어 `no-cors`로 요청하므로 응답이 도착한 시간만 알 수 있고, HTTP 오류는 구분하지 못한다 |
| 지형 타일 | `tiles.winegis.com` 타일 6장을 동시에 요청해 모두 받을 때까지 |
| 위성 타일 | Esri World Imagery 타일 6장을 동시에 요청해 모두 받을 때까지 |

- 셋을 차례로 측정한다. 하나라도 200이 아니거나 10초를 넘기면 숫자 대신 실패를 표시한다.
- `cache: "no-store"`로 브라우저 캐시만 건너뛴다. 주소에 임의의 값을 붙이면 Esri CDN 캐시까지 빗나가 실제 지도보다 느리게 나오므로 붙이지 않는다.
- 스크립트는 응답마다 새로 만드는 CSP nonce로만 실행된다. 요청할 호스트를 늘리면 `BROWSER_HOSTS`도 고친다.

기록은 KV 키 `state` 하나에 있다. 실행마다 한 번(하루 288번) 써서 무료 플랜 한도(하루 1,000번) 안이다. 읽을 수 없는 값이 있으면
덮어쓰지 않고 실행을 실패로 남긴다.

## 알림

`ALERT_WEBHOOK_URL`이 있으면 구성 요소의 상태가 바뀔 때만 JSON을 POST한다. 같은 상태가 이어지면 보내지 않는다. 전송에 실패해도 다시 보내지 않는다.

```json
{
  "text": "WineGIS Web App & Core API: operational → outage (winegis.com: HTTP 503)",
  "checked_at": "2026-12-23T03:05:00.000Z",
  "status_page": "https://status.winegis.com/",
  "transitions": [{ "component": "web", "from": "operational", "to": "outage", "detail": "winegis.com: HTTP 503" }]
}
```

Slack Incoming Webhook은 `text`를 표시한다. Discord처럼 다른 필드를 요구하는 곳은 중간 변환이 필요하다.

## 배포

**아래 4단계는 Cloudflare 계정과 DNS를 바꾸므로 승인을 받은 뒤 실행한다.** `winegis.com` 영역이 있는 계정(타일 Worker와 같은 계정)을 쓴다.

1. 준비와 검사

   ```sh
   cd deploy/cloudflare-status
   npm ci && npm test && npm run typecheck
   npx wrangler login && npx wrangler whoami
   ```

2. 배포 내용만 확인: `npx wrangler deploy --dry-run`
3. `status.winegis.com`에 다른 DNS 레코드가 없는지 확인한다. 첫 배포가 커스텀 도메인의 DNS 레코드와 인증서를 만든다.
   같은 이름의 레코드가 이미 있으면 실패하므로 직접 CNAME을 만들지 않는다. KV는 `wrangler.toml`의 `id`에 연결되어 있다.

   ```sh
   dig +short status.winegis.com        # 첫 배포 전에는 비어 있어야 한다
   ```

4. 배포 후 알림 주소 등록(선택). 주소는 비밀값이므로 입력창에만 넣고 파일·커밋에 남기지 않는다.

   ```sh
   npx wrangler deploy
   npx wrangler secret put ALERT_WEBHOOK_URL
   ```

5. 확인. HTTP는 같은 경로의 HTTPS로 301 리다이렉트되고, HTTPS 응답에는 `Strict-Transport-Security`가 있어야 한다.

   ```sh
   curl -sI "http://status.winegis.com/api/status.json?a=1"
   curl -sI https://status.winegis.com/
   curl -s https://status.winegis.com/api/status.json | head -c 300
   ```

   5분 안에 첫 측정이 보이는지 확인한다. `cf-cache-status`가 이 환경에서도 전달되는지 권역 표의 `HIT`로 확인한다.

되돌리기: `npx wrangler rollback`. 중단하려면 `[triggers]`의 `crons`를 `[]`로 바꿔 배포한다.

## 로컬 실행

실제 운영 주소에 GET 32건을 보낸다. 분석 이벤트는 생기지 않는다.

```sh
npm run dev -- --port 8788
curl "http://127.0.0.1:8788/cdn-cgi/local/scheduled?cron=*/5+*+*+*+*&time=$(($(date +%s)*1000))"
open http://127.0.0.1:8788/
```
