import { text, translate, useLocale } from "../locale";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BRAND, fullTitle, SOURCES } from "../brand";
import { Footer } from "../components/Footer";
import { api } from "../api";
import { track } from "../analytics";
import { GRADES, gradeColor, gradeLabel } from "../grades";
import type { PageId } from "./routes";
import { META } from "./meta";
import { Releases } from "./Releases";
import { ItalyGuide } from "../components/ItalyGuide";

export type { PageId };

/** Separate pages (no map): guide, about, privacy, contact. */
export function Page({ id }: { id: PageId }) {
  const locale = useLocale();
  const [built, setBuilt] = useState<string>();
  useEffect(() => {
    const [title, desc] = META[id];
    document.title = fullTitle(title);
    document.documentElement.lang = locale;
    document.querySelector('meta[name="description"]')?.setAttribute("content", translate(desc));
    document.documentElement.classList.add("page-mode");
    return () => document.documentElement.classList.remove("page-mode");
  }, [id, locale]);
  useEffect(() => {
    api.index().then((i) => setBuilt(i.built)).catch(() => {});
  }, []);
  // anchors (/about#sources) after the content has rendered
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <div className="page">
      <header className="page-top">
        <a className="brand" href="/">
          <img className="mark" src="/brand/winegis-mark.png" width="32" height="32" alt="" aria-hidden="true" />
          {text(BRAND.name)}
          <span className="brand-tag">{text(BRAND.tagline)}</span>
        </a>
        <nav aria-label={translate("페이지")}>
          <a href="/">{translate("지도")}</a>
          {text((["guide", "about", "releases", "contact"] as PageId[]).map((p) => (
            <a key={p} href={`/${p}`} aria-current={p === id ? "page" : undefined}>
              {text(META[p][0].replace("사용 ", ""))}
            </a>
          )))}
        </nav>
        <LanguageSwitcher />
      </header>
      <main className="page-body">
        {text(id === "releases" && <Releases />)}
        {text(id === "about" && <About />)}
        {text(id === "guide" && <Guide />)}
        {text(id === "privacy" && <Privacy />)}
        {text(id === "contact" && <Contact />)}
      </main>
      <Footer built={built} />
    </div>
  );
}

function About() {
  useLocale();
  return (
    <>
      <h1>{translate("땅을 보면 와인이 보입니다")}</h1>
      <p className="lead">
        {text(BRAND.name)}{translate("는 공개 지리 데이터로 와인 산지의 밭 경계, 지형, 토양, 등급을 한국어로 보여주는 학습용 지도입니다. 라벨에 적힌 밭이 어디에 있고, 어느 쪽을 향한 비탈이며, 어떤 땅 위에 있는지 지도에서 바로 확인할 수 있습니다. ")}</p>
      <div className="feature-cards">
        <Card title={translate("밭 단위 등급")}>{translate("부르고뉴 클리마 870개(그랑 크뤼 64, 프르미에 크뤼 695, 빌라주 48, 레지오날 63)를 등급별 색으로 구분합니다. INAO 경계를 쓰며, 샤블리 프르미에 크뤼 27개는 지적도로 재구성한 추정 경계입니다.")}</Card>
        <Card title={translate("지형과 토양")}>{translate("고도 3D, 경사·향 분석, 동서 단면도, 지표 지질로 밭의 조건을 비교합니다.")}</Card>
        <Card title={translate("라벨 읽기")}>{translate("라벨 문구를 검색창에 넣으면 해당 밭과 생산자를 찾아 줍니다.")}</Card>
        <Card title={translate("보르도 등급 샤토")}>{translate("1855 메독, 소테른·바르삭, 생테밀리옹, 그라브 등급 샤토 191곳과 AOC 구역.")}</Card>
        <Card title={translate("콘텐츠")}>{translate("마을 이야기, 그랑 크뤼 투어, 역사 연표, 이름 유래, 모노폴·소유자, 도멘의 뀌베.")}</Card>
        <Card title={translate("리외디")}>{translate("지적도의 리외디 3,075개 경계와 이름, 각 리외디의 AOC 구성.")}</Card>
      </div>

      <h2>{translate("데이터 원칙")}</h2>
      <ul>
        <li>{translate("모든 정보에는 출처를 붙이고, 신뢰도를 배지로 표시합니다: 도멘 공식, 2차 자료, 추정.")}</li>
        <li>{translate("출처로 확인되지 않은 내용은 넣지 않습니다. 비어 있는 정보는 아직 확인하지 못한 것입니다.")}</li>
        <li>{translate("경계와 등급은 학습용 참고 정보입니다. 프랑스 경계는 INAO 공식 자료, 미국 AVA 경계는 27 CFR Part 9가 우선합니다.")}</li>
      </ul>

      <h2>{translate("앞으로")}</h2>
      <p>{translate("프랑스(부르고뉴·보르도·론·샹파뉴와 알자스·루아르 등 10개 산지), 이탈리아(바롤로·바르바레스코·키안티 클라시코·에트나), 스페인(프리오랏·리베라 델 두에로), 미국(나파·소노마·윌래밋)을 탐색할 수 있습니다. 산지마다 제공하는 지형·경계·생산자 자료의 범위는 다릅니다. 데이터와 출처를 계속 보강하고 있습니다. 오류나 제안은 ")}<a href="/contact">{translate("문의")}</a>{translate("로 보내 주세요.")}</p>

      <h2 id="sources">{translate("데이터 출처")}</h2>
      <table className="info-table">
        <thead>
          <tr>
            <th scope="col">{translate("출처")}</th>
            <th scope="col">{translate("내용")}</th>
            <th scope="col">{translate("라이선스")}</th>
          </tr>
        </thead>
        <tbody>
          {text(SOURCES.map(([name, what, lic, url]) => (
            <tr key={name}>
              <td>{text(url ? <a href={url} target="_blank" rel="noopener noreferrer">{text(name)}</a> : name)}</td>
              <td>{text(what)}</td>
              <td>{text(lic)}</td>
            </tr>
          )))}
        </tbody>
      </table>
      <p className="muted">{translate("글꼴: Source Sans Pro (SIL OFL 1.1). 지도 엔진: MapLibre GL JS (BSD-3-Clause).")}</p>

      <p className="cta">
        <a className="btn primary" href="/">{translate(" 지도 열기 ")}</a>
        <a className="btn" href="/?guide=1">{translate(" 둘러보기 안내로 시작 ")}</a>
      </p>
      <p className="muted">{text(BRAND.made)}</p>
    </>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  useLocale();
  return (
    <div className="feature-card">
      <h3>{text(title)}</h3>
      <p>{text(children)}</p>
    </div>
  );
}

const GUIDE_TOC: [string, string][] = [
  ["start", "시작하기"],
  ["search", "검색과 라벨 읽기"],
  ["us-regions", "미국 산지 탐색"],
  ["italy", "이탈리아 산지 읽기"],
  ["panel", "밭 정보 읽기"],
  ["layers", "레이어"],
  ["terrain", "3D와 단면"],
  ["photos", "사진 저장"],
  ["scenes", "장면 저장과 공유"],
  ["videos", "영상 제작"],
  ["stories", "투어와 역사"],
  ["controls", "조작법"],
  ["terms", "용어"],
];

function Guide() {
  useLocale();
  return (
    <>
      <h1>{translate("사용 가이드")}</h1>
      <p className="lead">{translate(" 지도 위에서 직접 따라 하려면 둘러보기 안내를 시작하세요. 지도 화면 오른쪽 위 ")}<kbd>?</kbd>{translate("에서도 언제든 다시 볼 수 있습니다. ")}</p>
      <p className="cta">
        <a className="btn primary" href="/?guide=1">{translate(" 둘러보기 안내 시작 ")}</a>
      </p>
      <nav className="toc" aria-label={translate("목차")}>
        {text(GUIDE_TOC.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {text(label)}
          </a>
        )))}
      </nav>

      <h2 id="start">{translate("시작하기")}</h2>
      <p>{translate("첫 화면은 부르고뉴 전체입니다. 위쪽 칩으로 코트 드 뉘, 코트 드 본 같은 하위 지역으로 바로 이동하고, 지역 전환 버튼으로 프랑스·이탈리아·스페인·미국 산지를 바꿉니다.")}</p>

      <h2 id="search">{translate("검색과 라벨 읽기")}</h2>
      <ul>
        <li>{translate("밭·마을·생산자·와인 이름을 한글이나 원어로 찾습니다. 예: 뮈지니, Musigny, Hirsch. 악센트는 없어도 됩니다.")}</li>
        <li>{translate(" 와인 라벨 문구를 그대로 넣으면 해석해 줍니다. 예: ")}<code>Roumier Bonnes-Mares Grand Cru</code>{translate("는 본 마르 밭과 Roumier의 뀌베로, ")}<code>Chablis 1er Cru Butteaux</code>{translate("는 몽맹으로 연결됩니다. ")}</li>
      </ul>

      <h2 id="us-regions">{translate("미국 산지 탐색")}</h2>
      <ul>
        <li>{translate("산지 선택에서 나파·소노마·윌래밋으로 이동합니다. 생산자·와인·밭 이름을 검색하고 상세에서 연결된 와인이나 밭을 눌러 이어서 탐색합니다. 위치가 없는 항목도 검색과 상세로 확인할 수 있습니다.")}</li>
        <li>{translate("AVA는 지정 와인 산지이며 품질 등급이나 소유 경계가 아닙니다. 재배·등록 구역, 밭의 대표점, 생산자 위치는 서로 다른 자료입니다. 생산자 위치가 원료 밭이나 방문 가능한 시음장을 뜻하지는 않습니다.")}</li>
        <li>{translate("레이어에서 생산자 위치를 켜면 좌표가 연결된 생산자를 지도에서 선택할 수 있습니다. 밭 경계와 일반 대표점은 확대하면 표시됩니다. 산지 선택은 탐색 위치를 바꾸며 다른 산지의 자료를 숨기는 필터가 아닙니다.")}</li>
        <li>{translate("밭 이름 앞 ≈는 추정 대표점, ?는 실제 밭 위치가 확인되지 않은 지역 후보입니다. 점은 밭의 경계가 아니며, 후보 범위 반경은 측정된 위치 정확도가 아닙니다. 상세의 위치 설명과 출처를 함께 확인하세요.")}</li>
        <li>{translate("일부 생산자·와인·밭만 상세 자료와 위치가 연결되어 있습니다. 와인 목록에는 과거 상품도 포함되며 전체 카탈로그나 현재 판매 목록을 보장하지 않습니다.")}</li>
      </ul>

      <ItalyGuide />

      <h2 id="panel">{translate("밭 정보 읽기")}</h2>
      <p>{translate("지도에서 밭을 누르면 왼쪽(휴대폰은 아래쪽)에 정보 패널이 열립니다.")}</p>
      <ul className="legend-list">
        <li>
          {text(GRADES.map((g) => (
            <span key={g}>
              <span className="sw" style={{ background: gradeColor[g] }} />
              {text(gradeLabel[g])}
            </span>
          )))}
        </li>
      </ul>
      <ul>
        <li>{translate("산지와 자료에 따라 면적, 고도, 경사, 향, 지표 지질, 이웃 밭, 리외디, 이름 유래, 소유자, 연결된 뀌베를 보여줍니다. 모든 항목이 모든 산지에 제공되지는 않습니다.")}</li>
        <li>{translate(" 배지의 뜻: ")}<span className="trust ok">{translate("공식 자료")}</span>·<span className="trust ok">{translate("도멘 공식")}</span>{translate(" 기관·생산자 공식 자료, ")}<span className="trust w2">{translate("2차 자료")}</span>{translate(" 위키백과·전문지 등, ")}<span className="trust">{translate("추정 경계")}</span>{translate(" INAO 도면 대신 지적도로 추정한 샤블리 1er 경계. ")}</li>
        <li>{translate("마을을 고르면 마을 카드가 먼저 열립니다. \"AOC 상세\"로 마을 AOC 패널로 바꿉니다.")}</li>
        <li>{translate("여러 밭을 \"비교에 추가\"해 고도·경사·면적을 나란히 봅니다. \"단면도\"는 그 밭을 동서로 가로지르는 고도 그래프입니다.")}</li>
      </ul>

      <h2 id="layers">{translate("레이어")}</h2>
      <p>{translate("왼쪽 아래 레이어 버튼에서 배경(위성·지도)과 겹쳐 볼 정보를 고릅니다.")}</p>
      <ul>
        <li>{translate("등급 색칠(보르도는 AOC 구역 색칠), 리외디 경계·이름(기본 켜짐), 토양(투명도 조절), 하천·수면, 도멘 위치. 건물 높이와 나무·숲은 확대·3D 조건과 데이터가 맞으면 자동 표시됩니다.")}</li>
        <li>{translate("지형 분석: 경사, 향 (부르고뉴). 켜면 왼쪽 아래 범례가 바뀝니다.")}</li>
      </ul>

      <h2 id="terrain">{translate("3D와 단면")}</h2>
      <ul>
        <li>{translate("오른쪽 아래 3D 버튼으로 지형을 세웁니다. 부르고뉴는 실제 고도로 보입니다. 보르도도 IGN 5m 고도 자료로 생테밀리옹 같은 곳의 언덕과 경사를 3D로 보여 주지만, AOC별 고도 통계·경사·향 분석과 단면도는 제공하지 않습니다. 줌 15 이상에서 기울이면 건물이 올라옵니다.")}</li>
        <li>{translate("단면 지원 산지에서는 단면 버튼을 누르고 지도에 두 점을 찍으면 고도와 지나는 밭이 그래프로 나옵니다. 미국 산지는 3D 고도를 지원하지만 경사·향 분석과 단면은 지원하지 않습니다.")}</li>
      </ul>

      <h2 id="photos">{translate("사진 저장")}</h2>
      <ol>
        <li>{translate("오른쪽 지도 도구의 이미지 내보내기를 누르고, 저장할 영역과 가로세로 비율을 고릅니다. 영역을 끌어 옮기거나 모서리로 크기를 조절할 수 있습니다.")}</li>
        <li>{translate("미리보기를 확인한 뒤 PC에서는 PNG 저장을 누릅니다. 휴대폰에서는 사진 앱에 저장을 누르고 공유창에서 이미지 저장을 선택합니다. 공유 항목은 기기와 브라우저에 따라 다릅니다.")}</li>
        <li>{translate("작은 영역은 저장 해상도가 낮아집니다. 출처 표시를 켤 수 있으며, 이미지를 공개할 때는 필요한 출처를 게시물이나 설명란에도 표기해 주세요.")}</li>
      </ol>

      <h2 id="scenes">{translate("장면 저장과 공유")}</h2>
      <ol>
        <li>{translate("원하는 위치·확대·회전·3D·레이어를 맞춘 뒤, 오른쪽 지도 도구의 장면 저장·공유를 누릅니다.")}</li>
        <li>{translate("보관함에 저장할 이름과 폴더를 고르고 장면 저장을 누릅니다. 메뉴의 보관함에서 장면을 다시 열거나 폴더별로 정리할 수 있습니다.")}</li>
        <li>{translate("공유 링크를 복사하면 다른 사람도 지도 구도를 열 수 있습니다. 공유를 지원하지 않는 선택 대상은 안내 후 지도 화면만 저장됩니다.")}</li>
        <li>{translate("저장한 장면과 폴더는 이 브라우저에만 남습니다. 브라우저 데이터를 지우면 사라지며 기기 간 자동 동기화는 하지 않습니다. 공유 링크는 원본 지도 데이터의 시점별 복사본이 아닙니다.")}</li>
      </ol>

      <h2 id="videos">{translate("영상 제작")}</h2>
      <ol>
        <li>{translate("오른쪽 지도 도구의 촬영하기를 누릅니다. 현재 화면 추가 또는 저장 장면 가져오기로 영상을 구성하고, 장면을 끌어 순서를 바꿉니다.")}</li>
        <li>{translate("촬영 영역과 비율을 고르고 장면 유지 시간·회전·장면 전환을 설정합니다. 지도 구도를 바꿨다면 현재 구도로 반영을 눌러 선택 장면에 적용합니다.")}</li>
        <li>{translate("미리보기는 파일을 만들지 않습니다. 확인 후 PC에서는 MP4 저장을 누르고, 휴대폰에서는 영상 만들기 후 사진 앱에 저장을 눌러 공유창에서 비디오 저장을 선택합니다.")}</li>
        <li>{translate("영상 저장에는 H.264 MP4를 지원하는 브라우저가 필요합니다. 편집한 영상 구성은 보관함에 자동 저장되지 않으므로, 다시 사용할 지도 구도는 장면으로 따로 저장해 주세요.")}</li>
      </ol>

      <h2 id="stories">{translate("투어와 역사")}</h2>
      <ul>
        <li>{translate("그랑 크뤼 투어: 코트 드 뉘의 그랑 크뤼 24곳을 북쪽부터 하나씩 따라갑니다. 이전/다음, 자동 재생.")}</li>
        <li>{translate("역사: 1098년 시토회부터 2015년 유네스코 등재까지 연표의 점을 누르면 관련 밭으로 이동합니다.")}</li>
      </ul>

      <h2 id="controls">{translate("조작법")}</h2>
      <table className="info-table">
        <tbody>
          <tr>
            <th scope="row">{translate("이동")}</th>
            <td>{translate("끌기 · 방향키")}</td>
          </tr>
          <tr>
            <th scope="row">{translate("확대·축소")}</th>
            <td>{translate("스크롤 · 트랙패드 두 손가락 오므리기/벌리기 · +/- 키")}</td>
          </tr>
          <tr>
            <th scope="row">{translate("회전·기울기")}</th>
            <td>{translate("Ctrl(또는 오른쪽 버튼)+끌기 · Shift+방향키 · 휴대폰은 두 손가락 돌리기/위아래로 밀기")}</td>
          </tr>
          <tr>
            <th scope="row">{translate("북쪽으로")}</th>
            <td>{translate("오른쪽 아래 나침반 누르기")}</td>
          </tr>
          <tr>
            <th scope="row">{translate("닫기·취소")}</th>
            <td>Esc</td>
          </tr>
        </tbody>
      </table>

      <h2 id="terms">{translate("용어")}</h2>
      <dl className="terms">
        <dt>AVA</dt>
        <dd>{translate("미국의 지정 와인 산지. 품질 등급이나 생산자 소유 경계가 아닙니다.")}</dd>
        <dt>AOC</dt>
        <dd>{translate("원산지 통제 명칭. 지역·마을·밭 단위로 정해진 생산 지역과 규정.")}</dd>
        <dt>{translate("클리마 (climat)")}</dt>
        <dd>{translate("부르고뉴에서 이름과 경계가 정해진 포도밭 구획. 그랑 크뤼와 1er 크뤼는 클리마 단위로 등급이 매겨집니다.")}</dd>
        <dt>{translate("리외디 (lieu-dit)")}</dt>
        <dd>{translate("지적도에 오른 땅 이름. 등급과 별개이며, 마을 와인 라벨에 함께 적히기도 합니다.")}</dd>
        <dt>{translate("그랑 크뤼 · 1er 크뤼")}</dt>
        <dd>{translate("부르고뉴 밭 등급의 1·2단계. 보르도의 \"그랑 크뤼 클라세\"는 밭이 아니라 샤토에 매긴 등급입니다.")}</dd>
        <dt>{translate("모노폴 (monopole)")}</dt>
        <dd>{translate("한 생산자가 혼자 소유한 밭.")}</dd>
        <dt>{translate("뀌베 (cuvée)")}</dt>
        <dd>{translate("생산자가 내놓는 개별 와인. 이 지도에서는 생산자별 와인 목록을 뜻합니다.")}</dd>
        <dt>{translate("도멘 · 샤토")}</dt>
        <dd>{translate("포도를 재배해 와인을 만드는 생산자. 부르고뉴는 주로 도멘, 보르도는 샤토라고 부릅니다.")}</dd>
      </dl>
    </>
  );
}

function Privacy() {
  useLocale();
  return (
    <>
      <h1>{translate("개인정보처리방침")}</h1>
      <p className="lead">{text(BRAND.name)}{translate("는 회원 가입, 로그인, 광고가 없습니다. 사이트 개선을 위해 Google Analytics로 방문·이용 통계를 수집합니다. 문의 내용과 직접 공유한 위치·메모를 처리합니다.")}</p>

      <h2>{translate("1. 처리하는 항목과 목적")}</h2>
      <table className="info-table">
        <thead>
          <tr>
            <th scope="col">{translate("상황")}</th>
            <th scope="col">{translate("항목")}</th>
            <th scope="col">{translate("목적")}</th>
            <th scope="col">{translate("보관")}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>{translate("문의 보내기")}</td>
            <td>{translate("문의 종류, 내용, 보낸 페이지 주소, 답장받을 이메일(선택)")}</td>
            <td>{translate("문의 확인과 답변, 데이터 오류 수정")}</td>
            <td>{translate("받은 날부터 1년 뒤 자동 삭제")}</td>
          </tr>
          <tr>
            <td>{translate("사이트 이용")}</td>
            <td>{translate("접속 IP 주소")}</td>
            <td>{translate("요청 전달, 문의·공유 남용 방지(횟수 제한)")}</td>
            <td>{translate("저장하지 않음. 횟수 제한은 서버 메모리에서 하루 안에 지워짐")}</td>
          </tr>
          <tr>
            <td>{translate("첫 방문 언어 설정")}</td>
            <td>{translate("접속 IP로 CloudFront가 판별한 국가 코드")}</td>
            <td>{translate("처음 접속할 때 한국은 한국어, 일본은 일본어, 그 외·확인 불가는 영어로 표시합니다. 이후에는 저장된 언어 선택을 사용합니다.")}</td>
            <td>{translate("국가 코드는 저장하지 않으며, 언어만 브라우저에 저장합니다.")}</td>
          </tr>
          <tr>
            <td>{translate("방문 통계 (Google Analytics)")}</td>
            <td>{translate("방문 페이지, 유입 경로, 브라우저·기기 종류, 대략적인 지역(국가·도시), 화면 언어, 선택한 산지, 사이트 안의 동작(검색 결과 수·선택 순위, 고른 지도 요소와 진입 경로, 켠 레이어, 콘텐츠 열기, 안내 단계, 이미지·영상 생성과 내보내기 결과, 장면 저장·불러오기·링크 복사 결과, 문의 전송 성공·실패), 분류된 오류 코드, 쿠키 식별자. 검색어 원문, 오류 메시지 원문, 장면·폴더·파일 이름, 공유 URL·지도 좌표, 이미지·영상 내용, 문의 내용·이메일은 통계로 보내지 않습니다.")}</td>
            <td>{translate("방문자 수와 많이 쓰는 기능 파악, 오류 수정")}</td>
            <td>{translate("Google Analytics 보관 기간 설정에 따름(최대 14개월)")}</td>
          </tr>
        </tbody>
      </table>
      <p>{translate(" 브라우저에는 언어 선택과 \"둘러보기 안내를 봤는지\"(localStorage), Google Analytics 쿠키(")}<code>_ga</code>, <code>_ga_*</code>{translate(")가 저장됩니다. 안내 기록은 서버로 보내지 않습니다. Google Analytics의 광고 기능(Google 신호, 광고 개인화)은 끄고 사용합니다. ")}</p>
      <p>{translate(" 통계 수집을 원하지 않으면 브라우저 설정에서 쿠키를 차단하거나, Google의")}{text(" ")}
        <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer">{translate(" Google Analytics 차단 부가 기능 ")}</a>{translate(" 을 쓸 수 있습니다. 차단해도 사이트는 똑같이 쓸 수 있습니다. ")}</p>

      <p>{translate("광고 유입 측정을 위해 Google Ads 기본 태그를 사용합니다. 광고 저장, 광고용 사용자 데이터 및 개인화 동의는 기본적으로 거부되며, 쿠키 없는 측정 신호가 Google로 전송될 수 있습니다. 개인 메모와 공유 식별자는 보내지 않습니다. 이 태그만으로 특정 행동의 전환 측정이 설정되지는 않습니다.")}</p>

      <p>{translate("즐겨찾기와 최근 본 항목(최대 30개)은 이 브라우저에만 저장합니다. 별도 서버 저장·기기 간 동기화는 하지 않으며 브라우저 데이터 삭제 시 사라집니다.")}</p>
      <p>{translate("언어 선택은 브라우저에 저장되며 페이지 주소의 lang 매개변수에도 포함됩니다. 별도의 언어 선택 분석 이벤트는 수집하지 않습니다.")}</p>
      <p>{translate("개인 위치 표시와 메모는 이 브라우저에 저장됩니다. 장면 링크를 만들면 지도 상태와 위치·메모의 사본을 서버에 저장하며, 링크를 아는 누구나 볼 수 있습니다. 민감한 내용은 공유하지 마세요. 공유 사본은 자동 만료되지 않으며 개인 메모 수정이나 브라우저 데이터 삭제로 지워지지 않습니다. 삭제 요청은 공유 링크와 함께 문의해 주세요. 위치 제목·메모·공유 식별자는 통계로 보내지 않습니다.")}</p>
      <p>{translate("공유 링크 생성·복사·열기 및 지도 준비의 성공·실패, 위치 표시 생성·수정·삭제·메모 열기, 위치 표시 개수 구간과 직접 조작·자동 복원 여부를 통계로 수집합니다. 메모 열기는 내용을 읽었다는 뜻이 아니며, 링크 복사는 실제 전달을 뜻하지 않습니다.")}</p>
      <h2>{translate("2. 제3자 제공과 처리 위탁")}</h2>
      <p>{translate("개인정보를 제3자에게 제공하지 않습니다. 사이트 운영을 위해 Amazon Web Services(서버·저장소, 서울 리전)와 Amazon CloudFront(전송)를 사용합니다.")}</p>
      <p>{translate(" 방문 통계는 Google LLC의 Google Analytics로 처리하며, 통계 정보는 미국 등 Google의 서버로 이전됩니다. 이전 시점은 사이트를 방문할 때이고, 네트워크를 통해 전송됩니다. Google의 처리 방식은")}{text(" ")}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">{translate(" Google 개인정보처리방침 ")}</a>{translate(" 을 따릅니다. ")}</p>

      <h2>{translate("3. 이용자의 권리")}</h2>
      <p>{translate("보낸 문의의 열람·삭제를 요청할 수 있습니다. ")}<a href="/contact">{translate("문의")}</a>{translate("로 보낸 날짜와 내용 일부를 알려 주시면 확인 후 지웁니다.")}</p>

      <h2>{translate("4. 파기")}</h2>
      <p>{translate("보관 기간이 지난 문의는 저장소 수명 주기 설정으로 자동 삭제됩니다.")}</p>

      <h2>{translate("5. 문의처")}</h2>
      <p>{translate(" 개인정보 관련 문의도 ")}<a href="/contact">{translate("문의")}</a>{translate(" 페이지로 받습니다. ")}</p>
      <p className="muted">{translate("시행일: 2026년 10월 18일")}</p>
    </>
  );
}

type Kind = "data" | "suggest" | "other";
const KINDS: [Kind, string][] = [
  ["data", "데이터 오류"],
  ["suggest", "기능·콘텐츠 제안"],
  ["other", "기타"],
];
const MAX = 2000;

function Contact() {
  useLocale();
  const [kind, setKind] = useState<Kind>("data");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [website, setWebsite] = useState("");
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<{ sending: boolean; done: boolean; error: string | null }>({ sending: false, done: false, error: null });
  const from = new URLSearchParams(location.search).get("from") ?? "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState({ sending: true, done: false, error: null });
    try {
      await api.contact({ kind, message, reply, page: from, website });
      track("contact_sent", { kind });
      setState({ sending: false, done: true, error: null });
    } catch (err) {
      track("contact_error", { kind, error_code: "submission_failed" });
      setState({ sending: false, done: false, error: (err as Error).message });
    }
  };

  if (state.done)
    return (
      <>
        <h1>{translate("문의")}</h1>
        <p className="notice ok" role="status">{translate(" 보내 주셔서 고맙습니다. 확인한 뒤 ")}{text(reply ? "적어 주신 이메일로 답장드리겠습니다." : "반영하겠습니다.")}
        </p>
        <p className="cta">
          <a className="btn primary" href="/">{translate(" 지도로 돌아가기 ")}</a>
        </p>
      </>
    );

  return (
    <>
      <h1>{translate("문의")}</h1>
      <p className="lead">{translate("데이터 오류, 빠진 밭, 제안을 보내 주세요. 어느 밭의 어떤 정보인지 적어 주시면 빨리 확인할 수 있습니다.")}</p>
      <form className="contact-form" onSubmit={submit}>
        <fieldset>
          <legend>{translate("문의 종류")}</legend>
          {text(KINDS.map(([k, label]) => (
            <label key={k} className="radio">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              {text(label)}
            </label>
          )))}
        </fieldset>
        <label className="field">
          <span>{translate("내용 (필수)")}</span>
          <textarea required maxLength={MAX} rows={8} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="count" />
          <span id="count" className="muted">
            {text(message.length.toLocaleString())} / {text(MAX.toLocaleString())}
          </span>
        </label>
        <label className="field">
          <span>{translate("답장받을 이메일 (선택)")}</span>
          <input type="email" maxLength={200} autoComplete="email" value={reply} onChange={(e) => setReply(e.target.value)} />
        </label>
        {/* people never see this field; form bots fill it */}
        <label className="hp" aria-hidden="true">{translate(" 웹사이트 ")}<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>{translate(" 문의 내용")}{text(reply ? "과 이메일" : "")}{translate("을 답변과 데이터 수정을 위해 1년간 보관하는 데 동의합니다. (")}<a href="/privacy">{translate("개인정보처리방침")}</a>)
          </span>
        </label>
        {text(state.error && (
          <p className="notice error" role="alert">
            {text(state.error)}
          </p>
        ))}
        <button className="btn primary" type="submit" disabled={state.sending || !message.trim() || !agree}>
          {text(state.sending ? "보내는 중…" : "보내기")}
        </button>
      </form>
    </>
  );
}
