---
name: verify
description: WineGIS 웹·지도·콘텐츠 변경을 로컬 Go 서버와 실제 브라우저에서 끝까지 검증하고 화면 증거를 남긴다.
---

# 로컬 사용자 흐름 검증

**verify에는 항상 `--base http://127.0.0.1:8090`을 명시한다.** 생략하면 기본값인 https://winegis.com 에 접속해 운영 GA4 통계에 이벤트가 들어간다. 로컬 데이터가 없어도 운영으로 대체하지 않는다. 다른 포트를 쓸 때는 모든 명령의 포트를 함께 바꾼다.

1. 바뀐 동작의 통과 조건을 정한다. 저장소 루트에서 파이프라인 결과(`.data/build`)와 웹 의존성(없으면 `npm --prefix web ci`)을 확인한다. 아래 빌드가 실패하면 이전 산출물로 계속하지 않는다.
2. 첫 터미널에서 새 서버를 전경으로 실행한다. **127.0.0.1 밖에는 바인드하지 않는다.** 포트 충돌이나 시작 오류가 있으면 기존 서버를 검증하지 말고 원인을 확인한다.

```sh
npm --prefix web run build && go run ./cmd/server -addr 127.0.0.1:8090
```

3. 시작 로그를 확인하고 다른 터미널의 저장소 루트에서 필요한 검사를 고른다. smoke에는 설치된 chrome-headless-shell의 실제 경로를 지정한다. verify는 설치된 Chrome 또는 Playwright Chromium도 쓸 수 있다.

```sh
CHROME=/path/to/chrome-headless-shell node web/scripts/smoke.mjs http://127.0.0.1:8090 .tmp/shots
npm --prefix web run verify -- --base http://127.0.0.1:8090
```

4. 지형·레이어는 `terrain.mjs`·`layers.mjs`, 라벨은 `label.mjs`, 콘텐츠는 `content.mjs`, 모바일은 `mobile.mjs`, 언어는 `language.mjs` 등에서 고른다. 실행 전 `web/scripts/`의 해당 파일에서 인자와 부작용을 확인하고 로컬 URL만 넘긴다. 운영 이벤트를 보내는 GA 검사는 제외한다.
5. 최초 진입 → 이동·확대 → 선택·닫기 → 산지 전환 → 새로고침을 확인한다. 영향에 따라 6개 언어와 모바일·데스크톱을 비교한다. 타일·라벨 로딩 후 화면을 직접 보고 요청 동작을 단언한다. 빈 데이터나 누락 요소는 통과가 아니다.
6. 실패해도 첫 터미널에서 Ctrl+C로 직접 띄운 서버를 종료한다. 실행 명령·종료 결과·관찰한 동작과 미검증 항목을 보고한다. 핵심 출력과 실제 스크린샷 경로(smoke: `.tmp/shots/`, verify: `artifacts/verify/`와 `summary.json`)를 첨부한다.
