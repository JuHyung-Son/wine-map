# Instagram Unified Login — 로컬 연결

기존 Meta 앱의 Instagram 로그인 호환 구성을 사용한다. 서버 배포나 콘텐츠 게시는 하지 않는다.

## 절차

1. 승인받은 HTTPS 터널만 `127.0.0.1:8765`로 연결한다. 예: `ngrok http http://127.0.0.1:8765 --inspect=false --log=false`.
   터널 제공업체를 인증 코드가 경유한다. 요청 수집을 끄고 완료 후 터널을 종료한다.
2. Meta 구성에 `https://<터널 호스트>/oauth/instagram/callback`을 정확히 등록한다.
   콜백 등록은 인증 코드 수신 대상을 변경하므로 대상 URL을 확인하고 승인받는다.
3. 저장소 루트에서 실행한다:

   ```sh
   python3 scripts/instagram_oauth.py \
     --app-id 1113091551571760 \
     --config-id 991399040059285 \
     --redirect-uri 'https://<터널 호스트>/oauth/instagram/callback'
   ```

4. **Meta App Secret**을 터미널의 숨김 입력으로 입력한다. 비밀번호나 Instagram App Secret이 아니다.
   채팅, 명령행 인수, 코드, 로그에 넣지 않는다. 이 도구는 앱 시크릿을 저장하지 않는다.
5. 도구가 출력하는 로그인 URL을 열어 Instagram으로 로그인하고 `wine.gis`만 선택한다.
   권한 승인 화면에서 실제 요청 범위를 검토한다. 기본 구성의 광고/메시지 권한을 무조건 승인하지 않는다.
6. 콜백에서 state를 검증하고 코드를 토큰으로 교환한 뒤, 연결된 계정이 `wine.gis`인지 조회한다.
   다른 계정이면 저장하지 않는다. 기본 저장 위치는 저장소 밖 `~/.winegis/instagram-oauth.json`, 권한은 0600이다.
   기존 파일을 덮어쓰지 않는다. 재연결 시 `--output`으로 별도 경로를 지정한다.
7. 연결 성공 후 터널을 종료한다. 임시 콜백 등록도 승인된 범위에서 제거한다.

## 검증 및 한계

- `python3 -m unittest discover -s scripts -p test_instagram_oauth.py -v`
- 로컬 리스너는 127.0.0.1에만 바인드하고 최대 10분 대기한다. 유효한 콜백 한 건을 처리하면 종료한다.
- 토큰·앱 시크릿·인증 코드·콜백 URL을 HTTP 액세스 로그에 출력하지 않는다.
- 성공은 계정 조회·토큰 저장 성공을 뜻한다. 게시 권한이나 실제 게시 성공을 검증한 것은 아니다.
- 게시는 [API 게시 도구](instagram-publishing.md)를 사용한다. 스케줄링·토큰 자동 갱신은 구현하지 않았다.
- 테스트는 모의 API 응답을 사용한다. Meta 인증과 실제 토큰 교환은 별도 live 검증이 필요하다.
- 개발 모드의 테스터 역할/초대 요건, 계정 인증, 비즈니스 요건을 우회하지 않는다.

## 공식 근거

- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started
- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions
- https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/eligibility-and-troubleshooting

2026-11-08 공식 문서 확인. Unified Login은 `graph.facebook.com`, Meta App ID/Secret,
`config_id`와 `prompt=login`을 사용한다. 기존 Instagram Login의 `instagram_business_*` 방식과 혼용하지 않는다.
