# Instagram API 게시

`@wine.gis`의 다음 게시에는 `scripts/instagram_publish.py`를 사용한다. 사용자에게 최종 영상·설명글 승인을 받은 뒤에만 공개 게시한다. API 오류가 나면 조사하고 **브라우저로 임의 전환하지 않는다**.

## 기본 경로: 표준 video_url (2026-11-10 실게시 검증)

현재 권장 경로는 **비공개 S3 + 만료형 GET URL + /media video_url**이다. 기존 resumable은 아래 과거 조사·선택 경로이며 실패 시 자동 우회하지 않는다. S3 대상과 파일 업로드는 사용자 승인 범위에서만 수행하고 public ACL·버킷 공개 설정은 변경하지 않는다.

1. 원본을 보존하고 MP4를 `-c copy -use_editlist 0 -movflags +faststart`로 재패키징. 영상/음성·길이·싱크·디코딩 검증. 현재 도구는 edit list 및 moov 위치를 게시 전에 검사한다.
2. 승인한 비공개 S3의 고유 키에 파일 업로드. Content-Type video/mp4, 크기·SHA256 검증. 기존 객체 덮어쓰기 금지.
3. 충분한 유효시간의 GET 서명 URL 발급. 이번 게시에서는 2시간. 임시 AWS 자격 증명이 먼저 만료되면 URL도 먼저 만료된다.
4. URL로 실제 GET한 파일 해시가 로컬과 같은지 확인. URL은 비밀 접근 링크이므로 출력·journal 저장 금지.
5. URL을 명령행 인수가 아니라 stdin으로 전달한다:

```sh
# <...>는 승인한 실제 대상 사용. 서명 URL을 터미널에 출력하지 않는다.
aws s3 presign 's3://<approved-bucket>/<approved-key>' --expires-in 7200 --region ap-northeast-2 --profile <approved-profile> | \
  python3 scripts/instagram_publish.py prepare \
    --video /absolute/path/instagram-upload.mp4 \
    --caption-file /absolute/path/caption.txt \
    --state /absolute/path/api-publication.json \
    --ai-generated --video-url-stdin
```

이후 아래와 동일하게 status → 사용자 게시 승인 범위에서 publish → verify. URL 모드는 `upload_type=resumable`과 혼용하지 않으며 rupload를 호출하지 않는다. 표준 컨테이너 상태는 `status_code,status`로 조회한다. `video_status`는 현재 실제 URL 컨테이너에서 오류가 발생하여 resumable에서만 사용한다.

게시 확인 후 URL은 만료되게 둔다. 만료와 원본 S3 삭제는 별개이며, 삭제·수명주기 변경은 승인된 범위에서만 한다. 로컬 터널·OAuth 콜백을 계속 유지할 필요가 없다.

실게시 검증: https://www.instagram.com/reel/DfjNF_Vijrn/ · media 18107627021256991 · 계정/캡션/REELS/AI 표시 일치. 상세 기록 outputs/bordeaux-eight/instagram-publication-url.json.

## 직접 전송 실행 (선택 경로)

저장소 루트에서 실행. `ffprobe`가 필요하다. 자격 증명은 기존 `~/.winegis/instagram-oauth.json`(0600)을 사용하며 터널·공개 영상 URL·서버 배포는 필요 없다.

```sh
# 신규 콘텐츠마다 고유한 journal 경로 사용. 기존 journal 덮어쓰기 금지.
python3 scripts/instagram_publish.py prepare \
  --video /absolute/path/final.mp4 \
  --caption-file /absolute/path/caption.txt \
  --state /absolute/path/api-publication.json \
  --ai-generated

python3 scripts/instagram_publish.py status --state /absolute/path/api-publication.json

# 사용자가 해당 콘텐츠의 게시를 승인했을 때만 실행
python3 scripts/instagram_publish.py publish \
  --state /absolute/path/api-publication.json --confirm-publish

python3 scripts/instagram_publish.py verify --state /absolute/path/api-publication.json
```

- AI 생성 음성·이미지 등을 포함하면 `--ai-generated`를 지정한다. 이 옵션은 생성 시 `is_ai_generated=true`를 전송하고 게시 후에도 조회 검증한다.
- **비공개 업로드 시험은 `prepare --validation-only`**. 이 journal은 `publish`가 거부한다. 시험 컨테이너는 공개되지 않으며 24시간 후 만료된다.
- `prepare`는 컨테이너 생성→바이너리 업로드→최대 5회/60초 간격 처리 확인까지만 한다. `ready`/`FINISHED`는 게시 성공이 아니다.
- `publish`는 FINISHED·계정·최근 50개 중 동일 설명글·게시 한도를 확인하고 공개 게시한다. 응답을 잃으면 `publishing`을 유지해 맹목적 재시도를 막는다. `verify`에서 PUBLISHED 컨테이너와 유일한 설명글 일치 항목으로 확인한다. 유일하게 확인할 수 없으면 수동 조사한다.
- 중복 방지는 동일 journal과 최근 50개 설명글 기준이며, 서로 다른 journal을 동시에 실행하거나 설명글을 바꾸는 경우의 전역 중복 방지는 아니다. 하나씩 실행한다.
- 실패 컨테이너는 `status`로 세부 오류를 확인한다. 업로드가 실패했거나 결과가 불명확하면 자동 재생성하지 않는다. 새 시도는 원인 확인 후 새 journal에 남긴다.
- 토큰 갱신·예약 실행은 별도이며 구현하지 않았다. 인증 만료 시 OAuth 재연결한다.

## 2026-11-10 실패 조사

### 확인된 사실

이전 부르고뉴 영상의 컨테이너 `17892323859477760`은 최상위 `IN_PROGRESS`였지만 `uploading_phase=error`, 전송 바이트 0, 오류 `1363008` 및 `OIL FILE_NOT_FOUND`였다. 게시 호출 전에 업로드 저장 단계에서 실패했다. 원본 기록: `outputs/burgundy-classification/v3/instagram-publication.json`.

같은 원본 영상(SHA256 `2cbcbcde250b0dbb49680085321860fcf1a7b51e6dffaf353191e63f299aa4d1`)을 **기존과 동일한 urllib 전송 방식**으로 재시험했다.

| 대상 | 컨테이너 | 전송 크기 | 확인 결과 |
|---|---|---:|---|
| 이전 실패 원본 | 17892483708477760 | 50,845,386 bytes | FINISHED, 업로드·처리 complete |
| 현재 Caillerets v2 | 17892483555477760 | 31,810,081 bytes | FINISHED, 업로드·처리 complete |

신규 CLI에서도 간헐적 오류를 재현했다. AI 표시 옵션을 포함한 첫 시험(`17892484647477760`)은 동일한 1363008/FILE_NOT_FOUND로 실패했으나, **동일 파일·옵션의 재시험**(`17892485046477760`)은 FINISHED에 도달했다. AI 표시 false 시험(`17892484917477760`)도 FINISHED였다. 실패를 숨기지 않고 journal에 기록했으며 공개 게시 호출은 모두 없었다.

신규 CLI 성공 시험의 전송 바이트는 모두 31,810,081, 업로드·처리 단계 모두 complete였다. 실제 한도 조회도 quota_usage=0 / quota_total=100 / quota_duration=86400을 반환했다(조회 시점 값). [비밀값 없는 시험 결과](instagram-api-upload-investigation-2026-11-10.json).

따라서 인증·인코딩·urllib 헤더가 지속적으로 실패를 유발한다는 증거는 없다. **Meta 저장소의 일시적 오류가 의심되지만 내부 원인은 확정할 수 없다.** 헤더를 고쳐 해결했다는 결론은 내리지 않는다.

### 수정 범위

일회성 스크립트 대신 재사용 API 경로를 구현했다. 최상위 상태뿐 아니라 업로드·처리 단계 오류를 판별하고, 상태 기록·게시 전 한도 확인·중복 재시도 방지·AI 표시·게시 후 계정/설명글 검증을 추가했다. 웹 fallback은 없다. Meta의 간헐적 오류 자체를 제거한 것은 아니며, 실패 시 새 컨테이너로 재시도하기 전 상태 확인이 필요하다.

실제 공개 게시 호출은 이번 검증에서 수행하지 않는다. 이미 공개된 Caillerets 영상은 브라우저 게시물이므로 API 게시물로 소급해서 설명하지 않는다. 다음 승인 콘텐츠의 공개 게시 성공은 별도 검증 대상이다.

## 테스트

```sh
python3 -m unittest discover -s scripts -p 'test_instagram*.py' -v
```

OAuth·게시 도구 단위 테스트 21건 통과. 모의 테스트는 공개 게시 분기와 안전장치를 검증하며 실제 공개 게시 성공을 의미하지 않는다.

## 공식 근거

- [Resumable uploads](https://developers.facebook.com/documentation/instagram-platform/content-publishing/resumable-uploads)
- [Content publishing](https://developers.facebook.com/documentation/instagram-platform/content-publishing)
- [AI 표시 API 변경](https://developers.facebook.com/documentation/instagram-platform/changelog)
