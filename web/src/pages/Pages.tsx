import { text, translate, useLocale } from "../locale";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { useEffect, useState, type FormEvent } from "react";
import { BRAND, fullTitle } from "../brand";
import { Footer } from "../components/Footer";
import { api } from "../api";
import { track } from "../analytics";
import type { PageId } from "./routes";
import { META } from "./meta";
import { Releases } from "./Releases";
import { About, Guide } from "./InfoContent";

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
            <a key={p} href={p === "guide" || p === "about" ? `/${locale}/${p}` : `/${p}`} aria-current={p === id ? "page" : undefined}>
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
