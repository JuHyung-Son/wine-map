import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BRAND, fullTitle, SOURCES } from "../brand";
import { Footer } from "../components/Footer";
import { api } from "../api";
import { track } from "../analytics";
import { GRADES, gradeColor, gradeLabel } from "../grades";
import type { PageId } from "./routes";

export type { PageId };

const META: Record<PageId, [string, string]> = {
  about: ["소개", `${BRAND.name}는 공개 지리 데이터로 와인 산지의 밭 경계, 지형, 토양, 등급을 한국어로 보여주는 학습용 지도입니다.`],
  guide: ["사용 가이드", `${BRAND.name} 사용법: 검색과 라벨 읽기, 밭 정보, 레이어, 3D와 단면, 투어와 역사, 조작법, 용어.`],
  privacy: ["개인정보처리방침", `${BRAND.name}의 개인정보처리방침`],
  contact: ["문의", `${BRAND.name}에 데이터 오류나 제안을 보내 주세요.`],
};

/** Separate pages (no map): guide, about, privacy, contact. */
export function Page({ id }: { id: PageId }) {
  const [built, setBuilt] = useState<string>();
  useEffect(() => {
    const [title, desc] = META[id];
    document.title = fullTitle(title);
    document.querySelector('meta[name="description"]')?.setAttribute("content", desc);
    document.documentElement.classList.add("page-mode");
    return () => document.documentElement.classList.remove("page-mode");
  }, [id]);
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
          <span className="mark" aria-hidden>
            ◆
          </span>
          {BRAND.name}
          <span className="brand-tag">{BRAND.tagline}</span>
        </a>
        <nav aria-label="페이지">
          <a href="/">지도</a>
          {(["guide", "about", "contact"] as PageId[]).map((p) => (
            <a key={p} href={`/${p}`} aria-current={p === id ? "page" : undefined}>
              {META[p][0].replace("사용 ", "")}
            </a>
          ))}
        </nav>
      </header>
      <main className="page-body">
        {id === "about" && <About />}
        {id === "guide" && <Guide />}
        {id === "privacy" && <Privacy />}
        {id === "contact" && <Contact />}
      </main>
      <Footer built={built} />
    </div>
  );
}

function About() {
  return (
    <>
      <h1>땅을 보면 와인이 보입니다</h1>
      <p className="lead">
        {BRAND.name}는 공개 지리 데이터로 와인 산지의 밭 경계, 지형, 토양, 등급을 한국어로 보여주는 학습용 지도입니다. 라벨에 적힌 밭이 어디에 있고, 어느 쪽을 향한 비탈이며, 어떤 땅
        위에 있는지 지도에서 바로 확인할 수 있습니다.
      </p>
      <div className="feature-cards">
        <Card title="밭 단위 등급">부르고뉴 클리마 851개를 INAO 경계 그대로, 그랑 크뤼부터 레지오날까지 색으로 구분합니다.</Card>
        <Card title="지형과 토양">고도 3D, 경사·향 분석, 동서 단면도, 지표 지질로 밭의 조건을 비교합니다.</Card>
        <Card title="라벨 읽기">라벨 문구를 검색창에 넣으면 해당 밭과 생산자를 찾아 줍니다.</Card>
        <Card title="보르도 등급 샤토">1855 메독, 소테른·바르삭, 생테밀리옹, 그라브 등급 샤토 191곳과 AOC 구역.</Card>
        <Card title="콘텐츠">마을 이야기, 그랑 크뤼 투어, 역사 연표, 이름 유래, 모노폴·소유자, 도멘의 뀌베.</Card>
        <Card title="리외디">지적도의 리외디 3,075개 경계와 이름, 각 리외디의 AOC 구성.</Card>
      </div>

      <h2>데이터 원칙</h2>
      <ul>
        <li>모든 정보에는 출처를 붙이고, 신뢰도를 배지로 표시합니다: 도멘 공식, 2차 자료, 추정.</li>
        <li>출처로 확인되지 않은 내용은 넣지 않습니다. 비어 있는 정보는 아직 확인하지 못한 것입니다.</li>
        <li>경계와 등급은 학습용 참고 정보입니다. 공식 경계는 INAO 도면을 따릅니다.</li>
      </ul>

      <h2>앞으로</h2>
      <p>론, 나파 밸리, 오리건을 추가할 예정입니다. 데이터 오류나 제안은 <a href="/contact">문의</a>로 보내 주세요.</p>

      <h2 id="sources">데이터 출처</h2>
      <table className="info-table">
        <thead>
          <tr>
            <th scope="col">출처</th>
            <th scope="col">내용</th>
            <th scope="col">라이선스</th>
          </tr>
        </thead>
        <tbody>
          {SOURCES.map(([name, what, lic, url]) => (
            <tr key={name}>
              <td>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{name}</a> : name}</td>
              <td>{what}</td>
              <td>{lic}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">글꼴: Source Sans Pro (SIL OFL 1.1). 지도 엔진: MapLibre GL JS (BSD-3-Clause).</p>

      <p className="cta">
        <a className="btn primary" href="/">
          지도 열기
        </a>
        <a className="btn" href="/?guide=1">
          둘러보기 안내로 시작
        </a>
      </p>
      <p className="muted">{BRAND.made}</p>
    </>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="feature-card">
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

const GUIDE_TOC: [string, string][] = [
  ["start", "시작하기"],
  ["search", "검색과 라벨 읽기"],
  ["panel", "밭 정보 읽기"],
  ["layers", "레이어"],
  ["terrain", "3D와 단면"],
  ["stories", "투어와 역사"],
  ["controls", "조작법"],
  ["terms", "용어"],
];

function Guide() {
  return (
    <>
      <h1>사용 가이드</h1>
      <p className="lead">
        지도 위에서 직접 따라 하려면 둘러보기 안내를 시작하세요. 지도 화면 오른쪽 위 <kbd>?</kbd>에서도 언제든 다시 볼 수 있습니다.
      </p>
      <p className="cta">
        <a className="btn primary" href="/?guide=1">
          둘러보기 안내 시작
        </a>
      </p>
      <nav className="toc" aria-label="목차">
        {GUIDE_TOC.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
      </nav>

      <h2 id="start">시작하기</h2>
      <p>첫 화면은 부르고뉴 전체입니다. 위쪽 칩으로 코트 드 뉘, 코트 드 본 같은 하위 지역으로 바로 이동하고, [부르고뉴 | 보르도] 전환 버튼으로 산지를 바꿉니다.</p>

      <h2 id="search">검색과 라벨 읽기</h2>
      <ul>
        <li>밭·마을·도멘 이름을 한글(예: 뮈지니)이나 프랑스어(Musigny)로 찾습니다. 악센트는 없어도 됩니다.</li>
        <li>
          와인 라벨 문구를 그대로 넣으면 해석해 줍니다. 예: <code>Roumier Bonnes-Mares Grand Cru</code>는 본 마르 밭과 Roumier의 뀌베로, <code>Chablis 1er Cru Butteaux</code>는 몽맹으로
          연결됩니다.
        </li>
      </ul>

      <h2 id="panel">밭 정보 읽기</h2>
      <p>지도에서 밭을 누르면 왼쪽(휴대폰은 아래쪽)에 정보 패널이 열립니다.</p>
      <ul className="legend-list">
        <li>
          {GRADES.map((g) => (
            <span key={g}>
              <span className="sw" style={{ background: gradeColor[g] }} />
              {gradeLabel[g]}
            </span>
          ))}
        </li>
      </ul>
      <ul>
        <li>면적, 고도, 경사, 향, 지표 지질, 이웃 밭, 리외디 목록, 이름 유래, 모노폴·소유자, 이 밭의 뀌베를 보여줍니다.</li>
        <li>
          배지의 뜻: <span className="trust ok">공식 자료</span>·<span className="trust ok">도멘 공식</span> 기관·생산자 공식 자료, <span className="trust w2">2차 자료</span> 위키백과·전문지 등, <span className="trust">추정 경계</span> INAO 도면 대신 지적도로 추정한 경계(샤블리 1er 8곳).
        </li>
        <li>마을을 고르면 마을 카드가 먼저 열립니다. "AOC 상세"로 마을 AOC 패널로 바꿉니다.</li>
        <li>여러 밭을 "비교에 추가"해 고도·경사·면적을 나란히 봅니다. "단면도"는 그 밭을 동서로 가로지르는 고도 그래프입니다.</li>
      </ul>

      <h2 id="layers">레이어</h2>
      <p>왼쪽 아래 레이어 버튼에서 배경(위성·지도)과 겹쳐 볼 정보를 고릅니다.</p>
      <ul>
        <li>등급 색칠(보르도는 AOC 구역 색칠), 리외디 경계·이름, 토양(투명도 조절), 하천·수면, 건물 높이, 도멘 위치</li>
        <li>지형 분석: 경사, 향 (부르고뉴). 켜면 왼쪽 아래 범례가 바뀝니다.</li>
      </ul>

      <h2 id="terrain">3D와 단면</h2>
      <ul>
        <li>오른쪽 아래 3D 버튼으로 지형을 세웁니다. 부르고뉴는 실제 고도로, 보르도는 평지 기울기로 보입니다. 줌 15 이상에서 기울이면 건물이 올라옵니다.</li>
        <li>단면 버튼을 누르고 지도에 두 점을 찍으면 그 선을 따라 고도와 지나는 밭이 그래프로 나옵니다.</li>
      </ul>

      <h2 id="stories">투어와 역사</h2>
      <ul>
        <li>그랑 크뤼 투어: 코트 드 뉘의 그랑 크뤼 24곳을 북쪽부터 하나씩 따라갑니다. 이전/다음, 자동 재생.</li>
        <li>역사: 1098년 시토회부터 2015년 유네스코 등재까지 연표의 점을 누르면 관련 밭으로 이동합니다.</li>
      </ul>

      <h2 id="controls">조작법</h2>
      <table className="info-table">
        <tbody>
          <tr>
            <th scope="row">이동</th>
            <td>끌기 · 방향키</td>
          </tr>
          <tr>
            <th scope="row">확대·축소</th>
            <td>스크롤 · 트랙패드 두 손가락 오므리기/벌리기 · +/- 키</td>
          </tr>
          <tr>
            <th scope="row">회전·기울기</th>
            <td>Ctrl(또는 오른쪽 버튼)+끌기 · Shift+방향키 · 휴대폰은 두 손가락 돌리기/위아래로 밀기</td>
          </tr>
          <tr>
            <th scope="row">북쪽으로</th>
            <td>오른쪽 아래 나침반 누르기</td>
          </tr>
          <tr>
            <th scope="row">닫기·취소</th>
            <td>Esc</td>
          </tr>
        </tbody>
      </table>

      <h2 id="terms">용어</h2>
      <dl className="terms">
        <dt>AOC</dt>
        <dd>원산지 통제 명칭. 지역·마을·밭 단위로 정해진 생산 지역과 규정.</dd>
        <dt>클리마 (climat)</dt>
        <dd>부르고뉴에서 이름과 경계가 정해진 포도밭 구획. 그랑 크뤼와 1er 크뤼는 클리마 단위로 등급이 매겨집니다.</dd>
        <dt>리외디 (lieu-dit)</dt>
        <dd>지적도에 오른 땅 이름. 등급과 별개이며, 마을 와인 라벨에 함께 적히기도 합니다.</dd>
        <dt>그랑 크뤼 · 1er 크뤼</dt>
        <dd>부르고뉴 밭 등급의 1·2단계. 보르도의 "그랑 크뤼 클라세"는 밭이 아니라 샤토에 매긴 등급입니다.</dd>
        <dt>모노폴 (monopole)</dt>
        <dd>한 생산자가 혼자 소유한 밭.</dd>
        <dt>뀌베 (cuvée)</dt>
        <dd>생산자가 내놓는 개별 와인. 이 지도에서는 생산자별 와인 목록을 뜻합니다.</dd>
        <dt>도멘 · 샤토</dt>
        <dd>포도를 재배해 와인을 만드는 생산자. 부르고뉴는 주로 도멘, 보르도는 샤토라고 부릅니다.</dd>
      </dl>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h1>개인정보처리방침</h1>
      <p className="lead">{BRAND.name}는 회원 가입, 로그인, 광고가 없습니다. 사이트 개선을 위해 Google Analytics로 방문·이용 통계를 수집합니다. 그 밖의 개인정보는 문의를 보낼 때 적은 내용만 처리합니다.</p>

      <h2>1. 처리하는 항목과 목적</h2>
      <table className="info-table">
        <thead>
          <tr>
            <th scope="col">상황</th>
            <th scope="col">항목</th>
            <th scope="col">목적</th>
            <th scope="col">보관</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>문의 보내기</td>
            <td>문의 종류, 내용, 보낸 페이지 주소, 답장받을 이메일(선택)</td>
            <td>문의 확인과 답변, 데이터 오류 수정</td>
            <td>받은 날부터 1년 뒤 자동 삭제</td>
          </tr>
          <tr>
            <td>사이트 이용</td>
            <td>접속 IP 주소</td>
            <td>요청 전달, 문의 남용 방지(시간당 횟수 제한)</td>
            <td>저장하지 않음. 횟수 제한은 서버 메모리에서 하루 안에 지워짐</td>
          </tr>
          <tr>
            <td>방문 통계 (Google Analytics)</td>
            <td>방문 페이지, 유입 경로, 브라우저·기기 종류, 대략적인 지역(국가·도시), 사이트 안의 동작(검색어, 고른 밭·샤토, 켠 레이어, 안내 진행), 화면 오류 메시지, 쿠키 식별자</td>
            <td>방문자 수와 많이 쓰는 기능 파악, 오류 수정</td>
            <td>Google Analytics 보관 기간 설정에 따름(최대 14개월)</td>
          </tr>
        </tbody>
      </table>
      <p>
        브라우저에는 "둘러보기 안내를 봤는지"(localStorage)와 Google Analytics 쿠키(<code>_ga</code>, <code>_ga_*</code>)가 저장됩니다. 안내 기록은 서버로 보내지 않습니다. Google Analytics의 광고 기능(Google 신호, 광고 개인화)은 끄고 사용합니다.
      </p>
      <p>
        통계 수집을 원하지 않으면 브라우저 설정에서 쿠키를 차단하거나, Google의{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer">
          Google Analytics 차단 부가 기능
        </a>
        을 쓸 수 있습니다. 차단해도 사이트는 똑같이 쓸 수 있습니다.
      </p>

      <h2>2. 제3자 제공과 처리 위탁</h2>
      <p>개인정보를 제3자에게 제공하지 않습니다. 사이트 운영을 위해 Amazon Web Services(서버·저장소, 서울 리전)와 Amazon CloudFront(전송)를 사용합니다.</p>
      <p>
        방문 통계는 Google LLC의 Google Analytics로 처리하며, 통계 정보는 미국 등 Google의 서버로 이전됩니다. 이전 시점은 사이트를 방문할 때이고, 네트워크를 통해 전송됩니다. Google의 처리 방식은{" "}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
          Google 개인정보처리방침
        </a>
        을 따릅니다.
      </p>

      <h2>3. 이용자의 권리</h2>
      <p>보낸 문의의 열람·삭제를 요청할 수 있습니다. <a href="/contact">문의</a>로 보낸 날짜와 내용 일부를 알려 주시면 확인 후 지웁니다.</p>

      <h2>4. 파기</h2>
      <p>보관 기간이 지난 문의는 저장소 수명 주기 설정으로 자동 삭제됩니다.</p>

      <h2>5. 문의처</h2>
      <p>
        개인정보 관련 문의도 <a href="/contact">문의</a> 페이지로 받습니다.
      </p>
      <p className="muted">시행일: 2026년 10월 18일</p>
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
      setState({ sending: false, done: false, error: (err as Error).message });
    }
  };

  if (state.done)
    return (
      <>
        <h1>문의</h1>
        <p className="notice ok" role="status">
          보내 주셔서 고맙습니다. 확인한 뒤 {reply ? "적어 주신 이메일로 답장드리겠습니다." : "반영하겠습니다."}
        </p>
        <p className="cta">
          <a className="btn primary" href="/">
            지도로 돌아가기
          </a>
        </p>
      </>
    );

  return (
    <>
      <h1>문의</h1>
      <p className="lead">데이터 오류, 빠진 밭, 제안을 보내 주세요. 어느 밭의 어떤 정보인지 적어 주시면 빨리 확인할 수 있습니다.</p>
      <form className="contact-form" onSubmit={submit}>
        <fieldset>
          <legend>문의 종류</legend>
          {KINDS.map(([k, label]) => (
            <label key={k} className="radio">
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="field">
          <span>내용 (필수)</span>
          <textarea required maxLength={MAX} rows={8} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="count" />
          <span id="count" className="muted">
            {message.length.toLocaleString()} / {MAX.toLocaleString()}
          </span>
        </label>
        <label className="field">
          <span>답장받을 이메일 (선택)</span>
          <input type="email" maxLength={200} autoComplete="email" value={reply} onChange={(e) => setReply(e.target.value)} />
        </label>
        {/* people never see this field; form bots fill it */}
        <label className="hp" aria-hidden="true">
          웹사이트
          <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            문의 내용{reply ? "과 이메일" : ""}을 답변과 데이터 수정을 위해 1년간 보관하는 데 동의합니다. (<a href="/privacy">개인정보처리방침</a>)
          </span>
        </label>
        {state.error && (
          <p className="notice error" role="alert">
            {state.error}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={state.sending || !message.trim() || !agree}>
          {state.sending ? "보내는 중…" : "보내기"}
        </button>
      </form>
    </>
  );
}
