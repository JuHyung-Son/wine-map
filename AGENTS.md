# AGENTS.md — WineGIS (wine-map)

에이전트가 이 저장소에서 작업할 때 먼저 읽는 안내. 작업·제품·안전 규칙은 이 파일, 세부 데이터 출처·API는 `README.md`, 남은 일은 `TODO.md`를 참고한다. 문서와 구현이 다르면 현재 동작은 코드로 확인하되, 구현을 근거로 승인·안전 규칙을 완화하지 않는다. 요청 범위의 잘못된 안내만 고치고 나머지 불일치는 보고한다.

## 작업 범위

- 시작할 때 `git status --short`로 기존 변경을 확인하고 다른 작업의 변경을 되돌리거나 섞지 않는다.
- 조사·검토는 읽기 전용으로, 수정 요청은 필요한 구현과 로컬 검증까지 수행한다. 커밋·push·merge·배포·운영 변경은 각각 사용자가 승인한 범위에서만 한다.
- 현재 요구사항을 충족하는 가장 단순한 구현을 택한다. 기존 구현·의존성을 먼저 확인하고, 추측성 추상화나 불필요한 호환 경로는 추가하지 않는다. 결과를 바꾸는 불명확한 선택만 질문하고 독립적으로 진행 가능한 작업은 계속한다.
- 변경 영향에 맞는 검사를 선택한다. 문서만 바꿨다면 경로·명령·정책을 원문과 대조하고, 실행 코드나 데이터가 바뀌지 않았다면 전체 빌드·브라우저 검사를 반복하지 않는다.

## 서비스

- [winegis.com](https://winegis.com): 여러 와인 산지의 경계·지형·토양·등급을 한국어·영어로 보여주는 공개 지도. 지원 산지 설정은 `web/src/regions.ts`의 `REGIONS`를 확인하며, 설정에 있다는 사실이 모든 데이터의 완성을 뜻하지는 않는다. 대상은 와인을 마시며 산지를 알고 싶은 취미 소비자다.
- 로그인·회원 없음, 공개 읽기 전용. 쓰기 경로는 문의 폼(`POST /api/contact`)과 사용자가 명시적으로 생성하는 불변 공유 사본(`POST /api/shares`)이다. 개인 위치·메모는 브라우저에 저장하고 공유할 때만 서버로 전송한다.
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
.data/  .tmp/  git 제외. .data/build는 S3 data/<버전>으로 배포
```

## 개발 명령

```sh
mkdir -p "$PWD/.tmp"
export TMPDIR="$PWD/.tmp"
go test ./... && go vet ./... && staticcheck ./...     # 서버·파이프라인
(cd web && npm ci && npm run build && npx vitest run)  # 웹 (build에 tsc 포함)
go run ./cmd/server                                     # http://127.0.0.1:8090, web/dist 사용
(cd web && npm run dev)                                 # :5173, /api·/tiles는 :8090 프록시
CHROME=<chrome-headless-shell 경로> node web/scripts/<name>.mjs [base_url]
```

- 브라우저 스크립트는 `CHROME`이 필수다(playwright 캐시의 `chrome-headless-shell`). 대부분 기본 대상은 로컬 `:8090`이지만 실행 전 각 스크립트의 기본 URL과 부작용을 확인한다. 특히 `ga.mjs`는 기본 대상이 운영이며 실제 분석 이벤트를 보낸다. 로컬 검증에는 base URL을 명시한다. 캡처는 `.tmp/shots`에 남는다.
- 바뀐 영역에 맞는 스크립트를 고른다: `smoke`(기본), `label`, `terrain`, `layers`, `hover`(3D 마우스 강조), `content`, `guide`, `bordeaux-ui`, `mobile`, `mobile-content`, `retry`, `far3d`, `ga`(운영 GA 전송 확인). 언어는 `language`·`language-country`, 공유·보관함은 `library`·`scenes`·`scene-folders`, 내보내기는 `export`, 성능은 `perf`·`fps3d`·`fps-layers`. 산지별·기능별 추가 검사는 `web/scripts/`에서 찾는다. 이 목록의 전체 실행을 요구하는 것은 아니다.
- 지도 청크는 지연 로딩된다. 새 스크립트는 `window.__map`이 생길 때까지 기다린 뒤 지도에 접근한다(`?debug`로 열어야 노출됨).
- 서버는 `content/`를 읽으며 존재하지 않는 클리마를 참조하거나 필수 출처가 없는 글 등 검증 오류가 있으면 시작하지 않는다. 콘텐츠를 고친 뒤에는 서버를 한 번 띄워 확인한다.

## 코드 규칙

- 산지별 차이는 `web/src/regions.ts`의 `REGIONS` 설정으로만 처리한다. `region === "bordeaux"` 같은 분기를 화면 코드에 새로 넣지 않는다.
- 콘텐츠 기능(대표 와인 등)은 특정 산지 전용으로 만들지 않는다. 지원 산지에 적용되는 공통 형식으로 만들고, 데이터가 없는 산지는 섹션을 숨긴다.
- 화면 문구는 한국어·영어·일본어를 모두 제공한다. 번역은 `web/src/locales/`로 분리하고, 새 문구·콘텐츠는 세 언어와 누락 검사를 함께 갱신한다. 한국어 와인 용어는 현재 표기를 유지한다(예: "뀌베"는 그대로 쓴다). 고유명사와 출처는 원문을 유지한다.
- 새 화면이나 해석이 갈리는 UI는 구현 전에 모형을 보여주고 승인받는다. 이미 승인된 방향의 구현과 명확히 지적된 일관성 오류 수정은 다시 승인받지 않는다.
- 부르고뉴의 지도 hover 면 강조는 1er·그랑 크뤼 밭에만 한다. 마을·레지오날은 테두리와 이름만(`hover.mjs`가 이를 검사).

## 제품 개발 가이드

### 기존 제품의 동작을 먼저 이해한다

- 새 산지는 별도 데모가 아니라 같은 지도의 확장이다. 구현 전에 기존 산지에서 같은 역할의 기능을 실제로 확인하고, 재사용할 동작과 데이터 때문에 달라져야 하는 동작을 구분한다.
- 산지 버튼은 탐색 위치·관련 메뉴를 바꾸는 수단이지, 다른 산지의 데이터를 숨기는 필터가 아니다. 경계·라벨·생산자 등은 산지 선택과 무관하게 지도 위치·줌·공통 레이어 설정에 따라 표시한다. 무거운 필지는 보이는 범위만 로딩한다.
- 산지 이동, 객체 선택, 배경 지도, 언어는 별개 상태다. 산지 버튼이나 상세 패널을 열었다는 이유로 배경·언어·레이어 선택을 임의로 바꾸지 않는다. 다른 산지 객체를 클릭해도 기존 서비스와 같은 상세 진입 흐름을 제공한다.
- 배경 지도는 공통 사용자 설정이며 새로고침에도 유지한다. 저장된 설정으로 처음부터 렌더링하고, 위성을 먼저 보여 준 뒤 일반 지도로 바꾸는 식의 화면 깜빡임을 만들지 않는다. 특정 산지를 위해 전체 위성의 색을 바꾸지 않는다.

### 데이터를 사용자가 이해할 수 있는 지도로 만든다

- 지역 구분은 이름만 붙여 끝내지 않는다. 확인된 소속·경계를 바탕으로 면·경계·라벨·범례의 색을 일관되게 연결하고, 확대 단계에 맞춰 지역 → 마을 → 밭의 정보 밀도를 조절한다.
- 확대하면 볼 수 있는 이름과 경계는 선택 전에도 보여야 한다. 클릭은 상세 확인·강조를 위한 동작이지 기본 정보를 드러내는 숨은 전제 조건이 아니다.
- 샴파뉴 코뮌 이름은 UI 언어와 무관하게 원어(로마자)로 통일한다. 지도·드롭다운·툴팁·상세 패널에서 같은 표기 규칙을 사용하며, 번역이 있는 일부 마을만 한글로 섞지 않는다. 다른 지명은 기존 산지의 확정된 표기 정책을 따른다.
- 내부 ID·필지 번호·수집 통계·구현 용어를 소비자 화면의 제목이나 상시 배지로 노출하지 않는다. 이름을 우선하고, 출처·한계 설명은 필요할 때 펼쳐 볼 수 있게 한다. 필수 출처와 오해 방지 정보까지 삭제하지 않는다.
- 데이터의 한계를 디자인으로 숨기지 않는다. 코뮌 행정 경계, 실제 필지, AOC 인정 경계, 생산자 소유 경계를 구분한다. 미확인 지역을 거리·카메라 범위로 임의 분류하거나 이름만으로 소유권을 연결하지 않는다.
- 컨트롤은 사용자 행동에 필요한 것만 둔다. 같은 정보를 반복하는 드롭다운·배지·부제는 제거하고, 모바일에서 지도와 라벨을 가리거나 조작을 방해하지 않는지 확인한다.

### 완료는 실제 사용자 흐름으로 판단한다

- 구현 전에 요청을 관찰 가능한 수용 조건으로 정리한다. 예: “부르고뉴를 선택한 채 샴파뉴로 이동해도 경계가 보인다”, “선택 없이 확대해도 밭 이름이 보인다”, “산지를 바꾸고 새로고침해도 배경 선택이 유지된다”.
- 지도/UI 변경은 영향에 맞춰 최초 진입 → 지도 이동·확대 → 객체 선택·닫기 → 다른 산지 이동 → 새로고침 흐름을 검증한다. 언어·레이아웃에 영향이 있으면 한국어·영어·일본어와 데스크톱·모바일도 포함한다. 한 산지의 선택된 화면만 보고 완료하지 않는다.
- 빌드·타입 검사 통과는 제품 동작 검증을 대신하지 않는다. 실제 제공 중인 로컬 서버가 최신 빌드를 사용하는지 확인하고, 타일·라벨 로딩이 끝난 화면을 직접 살핀다. 빌드 실패 후 이전 산출물을 대상으로 통과한 검사는 새 변경의 근거가 아니다.
- 브라우저 검사는 요구한 동작을 직접 assert한다. 요소를 못 찾거나 데이터가 없을 때 빈 값으로 대체해 통과시키지 않는다. 발견된 회귀는 가장 작은 재현 검사로 남긴다.
- 완료 보고에는 구현한 내용, 실제 실행한 검증, 남은 데이터·검증 한계를 구분한다. 일부 대표 데이터만 연결한 상태를 전체 지원이라고 말하지 않는다. 모형·로컬 구현·운영 배포도 구분한다.

## 데이터·출처 원칙

- 프랑스 산지의 생산자는 La Revue du vin de France(RVF)의 가이드·공개 생산자 명부 수록 생산자를 우선 조사·등록한다. RVF는 2차 출처로 기록하고, 공식 등급·셀러 위치·밭 소유는 별도 근거로 확인한다. RVF 미수록만을 이유로 근거 있는 기존 생산자를 제거하지 않는다.
- 사실만 옮기고 항목마다 출처 URL을 남긴다. 출처 종류(`official`/`secondary`)에 따라 화면 배지가 붙는다. 확인되지 않은 내용은 넣지 않고 비워 둔다.
- 좌표: Wikidata(CC0)·공공 GIS·소유자 공식 GPS·OSM을 사용하며, 2026-10-20 사용자 지시에 따라 Google Maps 좌표·장소 정보도 조사에 사용할 수 있다. Google Maps는 공식 소유자 실측 자료와 구분하고 출처 URL·확인일·밭 이름/장소 대조 근거를 남긴다. 검색 결과의 와이너리·시음장·광고·유사 이름이나 지도 화면 중심을 밭 위치로 대체하지 않는다. 소유자 GPS는 `coord_evidence`에 근거 URL을 남기며, OSM은 ODbL 출처 표기·가공 좌표 공개 조건을 유지한다.
- INAO 경계는 참고용이며, 다른 산지의 경계는 해당 데이터의 출처·의미를 따른다. 추정 경계는 `approx: true`로 표시한다. 행정 경계나 지적 필지를 AOC 인정 경계로 설명하지 않는다.
- IGN 타일은 서비스에 지장을 주지 않게 쓴다. 대량 요청(캐시 미리 채우기)은 초당 5건 이하(`deploy/warm_ign.py`).

## 배포 (AWS 서울 ap-northeast-2, 프로필 `sonju0427`)

### 배포 브랜치 제한 (필수)

- **운영 배포는 `master` 브랜치에서만 허용한다.** 다른 브랜치와 detached HEAD에서는 코드·콘텐츠 배포 및 지도 데이터 업로드·전환을 하지 않는다.
- 배포 직전에 실제 배포할 워크트리에서 `git branch --show-current`가 정확히 `master`인지 확인한다. 다른 브랜치라면 배포를 중단하고, 승인된 범위에서 커밋·master 머지와 검증을 완료한다.
- `ALLOW_UNCOMMITTED=1`, 직접 AWS/SSM 호출 또는 CI를 이용해 이 제한을 우회하지 않는다. 스크립트에 차단 장치가 없더라도 이 규칙을 적용한다.
- master 머지는 운영 배포 승인이 아니다. 배포는 사용자의 별도 승인이 있을 때만 수행한다.
- 현재 `release.sh`는 `master`와 깨끗한 작업 트리를 검사하지만 `upload-data.sh`에는 브랜치 검사가 없다. 데이터 업로드 전에도 위 조건을 직접 확인한다.
- AWS SSO가 만료되면 `sjh` 프로필을 사용한다. 프로필 전환 후 대상 계정·리소스가 맞는지 확인하며, 인증 갱신은 운영 변경 승인을 대신하지 않는다.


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
deploy/release.sh          # 코드·웹·content. master + 깨끗한 작업 트리 + 별도 배포 승인 필요
deploy/upload-data.sh [v]  # 파이프라인 결과. 데이터 -> 코드 순서
deploy/contacts.sh         # 새 문의 읽기 (.data/contact-inbox에 보관)
```

- `release.sh`는 커밋되지 않은 변경이 있으면 거부하고, 현재 작업 트리의 서버·웹·content를 빌드해 묶는다. 검사 이후 빌드 중에도 같은 작업 트리를 수정하지 않는다. 배포 전에 `go build ./...`, 웹 build, 관련 브라우저 스크립트를 통과시킨다.
- 서버의 `winemap-deploy`는 링크를 바꾼 뒤 `/api/climats` 헬스 체크가 실패하면 직전 릴리스로 되돌린다. 두 스크립트 모두 끝에 CloudFront `/*` 무효화를 한다(월 1,000경로 무료, `/*`는 1건).
- 서버 명령은 `. deploy/lib.sh && on_server "<cmd>"`(SSM). 서버 유닛: `winemap`(서버), `winemap-contact.timer`, `winemap-warm`(IGN 캐시 미리 채우기, 낮은 우선순위).
- CI 주의: `.github/workflows/deploy.yml`은 현재 `main` push 및 수동 실행에서 `release.sh`를 호출하도록 남아 있어 `master` 전용·별도 배포 승인 정책과 불일치한다. 정상 배포 경로로 간주하거나 우회하지 않는다. CI를 활성화·수정할 때는 브랜치와 승인 절차를 먼저 정합화한다. 로컬 설정만으로 원격 CI의 활성 여부를 단정하지 않는다.

### terraform (`deploy/terraform`)

- state는 로컬(`terraform.tfstate`, git 제외)뿐이다. 잃으면 관리가 어려우니 지우거나 덮어쓰지 않는다.
- Route 53 호스팅 영역은 도메인 구매 때 생긴 것을 data로 읽기만 한다. 관리 대상 레코드: ACM 검증 CNAME, apex·www A/AAAA 별칭, apex TXT(Google Search Console `google-site-verification`, 지우면 인증이 풀린다).
- `ec2.tf`는 `user_data_replace_on_change = true`다. `user_data.sh.tftpl`을 고치고 apply하면 EC2가 교체되어 IGN 캐시와 서버 디스크가 사라진다. plan에서 replace 여부를 반드시 확인한다.
- apply 전 항상 `plan -out`으로 변경 목록을 확인한다. IAM·보안 그룹·EC2 교체가 포함되면 사람의 승인을 받는다.

## 검색 등록·분석

- Google Search Console: 도메인 속성, DNS TXT로 인증(위 terraform).
- 네이버 서치어드바이저: `web/index.html`의 `naver-site-verification` 메타 태그.
- Google Analytics 4: 측정 ID `G-NME0XLZP09`(공개값)는 `web/.env.production`의 `VITE_GA_ID`. `web/src/analytics.ts`가 운영 호스트의 프로덕션 빌드에서만 켜므로 로컬 접속은 통계에 섞이지 않는다. 운영 호스트에 접속하는 브라우저 스크립트는 자동 제외되지 않는다. GA 광고 기능은 끈다.
- 이벤트를 추가하거나 파라미터 이름을 바꾸면 `/privacy`(`web/src/pages/Pages.tsx`)의 수집 항목과 아래 GA 맞춤 측정기준을 함께 고친다.

### GA 설정 스크립트와 서비스 계정 키 (`deploy/ga_setup.py`)

```sh
uv run deploy/ga_setup.py --key /Users/juhyung/.winegis/ga-sa.json --dry-run   # 먼저 확인
uv run deploy/ga_setup.py --key /Users/juhyung/.winegis/ga-sa.json
```

- GA Admin API(v1beta)로 이벤트 범위 맞춤 측정기준(`DIMENSIONS` 목록)을 등록하고 이벤트 데이터 보관 기간을 14개월로 맞춘다. 측정 ID로 속성(`properties/559437537`)을 찾고, 이미 있는 항목은 건너뛴다(여러 번 실행해도 안전).
- `track()`에 새 파라미터를 넣으면 `analytics.ts`의 허용 목록과 필요한 `DIMENSIONS`를 함께 검토한다. 검색어·문의 내용 등 자유 텍스트는 보내지 않는다. 실제 GA 설정 반영은 운영 변경 승인을 받은 뒤 실행하며, 등록 전 데이터에는 적용되지 않는다.
- 키는 GCP 서비스 계정 JSON 키(`"type": "service_account"`)이고, GA 속성에 편집자로 추가되어 있다. OAuth 클라이언트 파일(`"web"`/`"installed"`)로는 동작하지 않는다.
- 키는 비밀값이다. 저장소 밖(`/Users/juhyung/.winegis/`)에만 두고(스크립트가 저장소 안 경로를 거부한다), 내용을 출력·복사·커밋하지 않는다. 사용자가 키를 지웠을 수 있으니 없으면 새로 발급을 요청한다.

## 하지 말 것

- 비밀값(GA 키, AWS 자격 증명)을 코드·로그·문서·커밋에 남기기.
- 사람의 승인 없이: 커밋·push, `terraform apply`(특히 IAM·EC2 교체), 운영 배포, S3 데이터·문의 삭제.
- 로컬 서버를 `127.0.0.1` 밖으로 바인드하기.
- 출처 없는 콘텐츠 추가, 검증되지 않은 Google Maps 검색 결과를 밭 위치로 대체하기.
