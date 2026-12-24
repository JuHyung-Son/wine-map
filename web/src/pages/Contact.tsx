import { text, translate, useLocale } from "../locale";
import { useState, type FormEvent } from "react";
import { REGIONS } from "../regions";
import { contactPrefill, type ContactKind } from "./contactPrefill";
import { infoPath } from "./regionGuides";

const KINDS: [ContactKind, string][] = [
  ["data", "데이터 오류"],
  ["suggest", "기능·콘텐츠 제안"],
  ["visit", "산지 방문 안내"],
  ["other", "기타"],
];
const MAX = 2000;

export function Contact() {
  const locale = useLocale();
  const prefill = contactPrefill(typeof location !== "undefined" ? location.search : "");
  const [kind, setKind] = useState<ContactKind>(prefill.kind);
  const [region] = useState(prefill.region);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [website, setWebsite] = useState("");
  const [agree, setAgree] = useState(false);
  const [state, setState] = useState<{ sending: boolean; done: boolean; error: string | null }>({ sending: false, done: false, error: null });
  const from = typeof location !== "undefined" ? (new URLSearchParams(location.search).get("from") ?? "") : "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState({ sending: true, done: false, error: null });
    try {
      const { api } = await import("../api");
      const { track } = await import("../analytics");
      await api.contact({ kind, message, reply, page: from, website, ...(kind === "visit" && region ? { region } : {}) });
      track("contact_sent", { kind });
      setState({ sending: false, done: true, error: null });
    } catch (err) {
      const { track } = await import("../analytics");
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
          <a className="btn primary" href={`/?lang=${locale}`}>{translate(" 지도로 돌아가기 ")}</a>
        </p>
      </>
    );

  return (
    <>
      <h1>{translate("문의")}</h1>
      <p className="lead">{translate("데이터 오류, 빠진 밭, 제안을 보내 주세요. 어느 밭의 어떤 정보인지 적어 주시면 빨리 확인할 수 있습니다.")}</p>
      {text(kind === "visit" && <p>{translate("여행 안내는 아직 없습니다. 준비되면 알려 달라는 요청으로 접수됩니다. 답장받을 이메일은 선택입니다.")}</p>)}
      {text(kind === "visit" && region && <p className="note">{translate("안내를 요청한 산지")}: {translate(REGIONS[region].name)}</p>)}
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
          <span>{translate(" 문의 내용")}{text(reply ? "과 이메일" : "")}{translate("을 답변과 데이터 수정을 위해 1년간 보관하는 데 동의합니다. (")}<a href={infoPath(locale, "privacy")}>{translate("개인정보처리방침")}</a>)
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
