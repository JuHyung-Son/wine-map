# AGENTS.md — WineGIS (wine-map)

에이전트가 이 저장소에서 작업할 때 먼저 읽는 안내. 세부 데이터 출처·API는 `README.md`, 남은 일은 `TODO.md`가 기준이다. 이 파일과 README가 다르면 코드를 확인하고 둘 중 틀린 쪽을 고친다.

## 서비스

- [winegis.com](https://winegis.com): 와인 산지(부르고뉴 밭 단위, 보르도 등급 샤토)의 경계·지형·토양·등급을 한국어로 보여주는 공개 지도. 대상은 와인을 마시며 산지를 알고 싶은 취미 소비자다.
- 로그인·회원 없음, 공개 읽기 전용. 쓰기 경로는 문의 폼(`POST /api/contact`) 하나뿐이다.
- 운영 환경 하나만 있다(개발·스테이징 없음). 확인은 로컬 서버 + 브라우저 스크립트로 하고 배포하면 바로 운영에 나간다.

## 구조

```
cmd/pipeline   원본(.data/raw) -> .data/build (dem, build, extras 하위 명령)
cmd/server     Go 서버: web/dist + API + 타일 + IGN 중계 + 문의 수신
internal/
  aoc geo geol l93 shp dem tiles   파이프라인 (INAO·IGN·BRGM 읽기, 좌표 변환, PMTiles 쓰기)
  server       API·검색·라벨 해석·콘텐츠 로딩(content/ 검증)
  ign          IGN Géoplateforme 타일 중계·디스크 캐시 (허용 레이어·줌·지역만)
  contact      문의 폼 수신 -> 스풀 디렉터리에 파일 저장
content/       직접 편집 콘텐츠 JSON (생산자·소유·투어·역사·어원·마을·샤블리 1er). 저장소에 포함
web/           React 19 + MapLibre 6 + Vite. src/regions.ts = 산지별 설정
  scripts/     playwright 브라우저 확인 스크립트 (*.mjs)
deploy/        배포 스크립트, terraform, GA 설정 스크립트
.data/  .tmp/  git 제외. .data/build(2.3GB)는 S3 data/<버전>으로 배포
```

## 개발 명령

```sh
export TMPDIR="$PWD/.tmp"
go test ./... && go vet ./... && staticcheck ./...     # 서버·파이프라인
(cd web && npm ci && npm run build && npx vitest run)  # 웹 (build에 tsc 포함)
go run ./cmd/server                                     # http://127.0.0.1:8090, web/dist 사용
(cd web && npm run dev)                                 # :5173, /api·/tiles는 :8090 프록시
CHROME=<chrome-headless-shell 경로> node web/scripts/<name>.mjs [base_url]
```

- 브라우저 스크립트는 `CHROME`이 필수다(playwright 캐시의 `chrome-headless-shell`). 기본 대상은 로컬 `:8090`이고 인자로 운영 URL을 줄 수 있다. 캡처는 `.tmp/shots`에 남는다.
- 바뀐 영역에 맞는 스크립트를 고른다: `smoke`(기본), `label`, `terrain`, `layers`, `hover`(3D 마우스 강조), `content`, `guide`, `bordeaux-ui`, `mobile`, `mobile-content`, `retry`, `far3d`, `ga`(운영 GA 전송 확인). 성능은 `perf`, `fps3d`, `fps-layers`.
- 지도 청크는 지연 로딩된다. 새 스크립트는 `window.__map`이 생길 때까지 기다린 뒤 지도에 접근한다(`?debug`로 열어야 노출됨).
- 서버는 `content/`에 없는 클리마 id나 출처 없는 글이 있으면 시작하지 않는다. 콘텐츠를 고친 뒤에는 서버를 한 번 띄워 확인한다.

## 코드 규칙

- 산지별 차이는 `web/src/regions.ts`의 `REGIONS` 설정으로만 처리한다. `region === "bordeaux"` 같은 분기를 화면 코드에 새로 넣지 않는다.
- 콘텐츠 기능(대표 와인 등)은 특정 산지 전용으로 만들지 않는다. 모든 산지(부르고뉴·보르도, 추가 예정 론·나파·오리건)에 적용되는 공통 형식으로 만들고, 데이터가 없는 산지는 섹션을 숨긴다.
- 화면 문구는 한국어·영어를 모두 제공한다. 번역은 `web/src/locales/`로 분리하고, 새 문구·콘텐츠는 두 언어와 누락 검사를 함께 갱신한다. 한국어 와인 용어는 현재 표기를 유지한다(예: "뀌베"는 그대로 쓴다). 고유명사와 출처는 원문을 유지한다.
- 새 화면이나 해석이 갈리는 UI는 구현 전에 모형을 보여주고 승인받는다.
- 지도 hover 면 강조는 1er·그랑 크뤼 밭에만 한다. 마을·레지오날은 테두리와 이름만(`hover.mjs`가 이를 검사).

## 데이터·출처 원칙

- 사실만 옮기고 항목마다 출처 URL을 남긴다. 출처 종류(`official`/`secondary`)에 따라 화면 배지가 붙는다. 확인되지 않은 내용은 넣지 않고 비워 둔다.
- 좌표: Google Maps에서 좌표·장소 정보를 가져오지 않는다(약관 위반, 손으로 옮겨도 동일). 순서는 Wikidata(CC0) -> IGN·BAN(Licence Ouverte) -> 소유자 공식 사이트 GPS(근거 URL을 `coord_evidence`에) -> OSM(ODbL, 출처 표기·좌표 공개 의무 생김).
- 경계는 INAO 데이터(참고용)이고, 추정 경계는 `approx: true`로 표시한다.
- IGN 타일은 서비스에 지장을 주지 않게 쓴다. 대량 요청(캐시 미리 채우기)은 초당 5건 이하(`deploy/warm_ign.py`).

## 배포 (AWS 서울 ap-northeast-2, 프로필 `sonju0427`)

```
사용자 ─ CloudFront (winegis.com, ACM us-east-1, www -> apex 301)
       ─ EC2 t4g.small :8090 (CloudFront 대역만 허용, SSH 없음, SSM 접속)
         /srv/winemap/releases/<id>  코드 (current 링크, 최근 5개)
         /srv/winemap/data/<버전>    데이터 (현재·직전)
         /srv/winemap/cache/ign      IGN 타일 캐시 (배포와 무관하게 유지)
         /srv/winemap/contact        문의 스풀 -> 1분마다 S3 contact/
S3 wine-map-artifacts-*: releases/, data/<버전>/, contact/(1년 뒤 삭제)
```

배포 스크립트 환경변수 (terraform output으로 확인):

```sh
export AWS_PROFILE=sonju0427
export WINEMAP_BUCKET=$(terraform -chdir=deploy/terraform output -raw artifact_bucket)
export WINEMAP_INSTANCE=$(terraform -chdir=deploy/terraform output -raw instance_id)
export WINEMAP_DISTRIBUTION=$(terraform -chdir=deploy/terraform output -raw distribution_id)
deploy/release.sh          # 코드·웹·content. 커밋 전이면 ALLOW_UNCOMMITTED=1
deploy/upload-data.sh [v]  # 파이프라인 결과. 데이터 -> 코드 순서
deploy/contacts.sh         # 새 문의 읽기 (.data/contact-inbox에 보관)
```

- `release.sh`는 작업 트리 전체를 빌드해 묶는다. 다른 작업이 진행 중이라 빌드가 깨지면 배포도 실패하고, 반쯤 된 변경이 같이 나갈 수 있다. 배포 전에 `go build ./...`, 웹 build, 관련 브라우저 스크립트를 통과시킨다.
- 서버의 `winemap-deploy`는 링크를 바꾼 뒤 `/api/climats` 헬스 체크가 실패하면 직전 릴리스로 되돌린다. 두 스크립트 모두 끝에 CloudFront `/*` 무효화를 한다(월 1,000경로 무료, `/*`는 1건).
- 서버 명령은 `. deploy/lib.sh && on_server "<cmd>"`(SSM). 서버 유닛: `winemap`(서버), `winemap-contact.timer`, `winemap-warm`(IGN 캐시 미리 채우기, 낮은 우선순위).
- CI: `.github/workflows/deploy.yml`이 main push 때 테스트 후 `release.sh`. GitHub 저장소는 아직 없다(비공개 예정). 만들면 terraform `github_repo`를 넣어 OIDC 배포 역할을 추가하고 저장소 변수 `WINEMAP_BUCKET`·`WINEMAP_INSTANCE`·`WINEMAP_DISTRIBUTION`·`AWS_DEPLOY_ROLE`을 등록한다.

### terraform (`deploy/terraform`)

- state는 로컬(`terraform.tfstate`, git 제외)뿐이다. 잃으면 관리가 어려우니 지우거나 덮어쓰지 않는다.
- Route 53 호스팅 영역은 도메인 구매 때 생긴 것을 data로 읽기만 한다. 관리 대상 레코드: ACM 검증 CNAME, apex·www A/AAAA 별칭, apex TXT(Google Search Console `google-site-verification`, 지우면 인증이 풀린다).
- `ec2.tf`는 `user_data_replace_on_change = true`다. `user_data.sh.tftpl`을 고치고 apply하면 EC2가 교체되어 IGN 캐시와 서버 디스크가 사라진다. plan에서 replace 여부를 반드시 확인한다.
- apply 전 항상 `plan -out`으로 변경 목록을 확인한다. IAM·보안 그룹·EC2 교체가 포함되면 사람의 승인을 받는다.

## 검색 등록·분석

- Google Search Console: 도메인 속성, DNS TXT로 인증(위 terraform).
- 네이버 서치어드바이저: `web/index.html`의 `naver-site-verification` 메타 태그.
- Google Analytics 4: 측정 ID `G-NME0XLZP09`(공개값)는 `web/.env.production`의 `VITE_GA_ID`. `web/src/analytics.ts`가 운영 호스트의 프로덕션 빌드에서만 켜므로 로컬·스크립트 접속은 통계에 섞이지 않는다. GA 광고 기능은 끈다.
- 이벤트를 추가하거나 파라미터 이름을 바꾸면 `/privacy`(`web/src/pages/Pages.tsx`)의 수집 항목과 아래 GA 맞춤 측정기준을 함께 고친다.

### GA 설정 스크립트와 서비스 계정 키 (`deploy/ga_setup.py`)

```sh
uv run deploy/ga_setup.py --key /Users/juhyung/.winegis/ga-sa.json --dry-run   # 먼저 확인
uv run deploy/ga_setup.py --key /Users/juhyung/.winegis/ga-sa.json
```

- GA Admin API(v1beta)로 이벤트 범위 맞춤 측정기준(`DIMENSIONS` 목록)을 등록하고 이벤트 데이터 보관 기간을 14개월로 맞춘다. 측정 ID로 속성(`properties/559437537`)을 찾고, 이미 있는 항목은 건너뛴다(여러 번 실행해도 안전).
- `track()`에 새 파라미터를 넣으면 `DIMENSIONS`에 추가하고 다시 실행한다. 등록 전 데이터에는 적용되지 않는다. `search_term`은 GA 기본 항목이라 등록하지 않는다.
- 키는 GCP 서비스 계정 JSON 키(`"type": "service_account"`)이고, GA 속성에 편집자로 추가되어 있다. OAuth 클라이언트 파일(`"web"`/`"installed"`)로는 동작하지 않는다.
- 키는 비밀값이다. 저장소 밖(`/Users/juhyung/.winegis/`)에만 두고(스크립트가 저장소 안 경로를 거부한다), 내용을 출력·복사·커밋하지 않는다. 사용자가 키를 지웠을 수 있으니 없으면 새로 발급을 요청한다.

## 하지 말 것

- 비밀값(GA 키, AWS 자격 증명)을 코드·로그·문서·커밋에 남기기.
- 사람의 승인 없이: 커밋·push, `terraform apply`(특히 IAM·EC2 교체), 운영 배포, S3 데이터·문의 삭제.
- 로컬 서버를 `127.0.0.1` 밖으로 바인드하기.
- 출처 없는 콘텐츠 추가, Google Maps 좌표 사용.
