import { afterEach, expect, it } from "vitest";
import { setLocale } from "../locale";
import { pageHTML } from "../../seo";

afterEach(() => setLocale("ko"));

const shell = '<html lang="ko"><head><!--seo:start--><!--seo:end--></head><body><div id="root"></div></body></html>';
const textOf = (path: string) => pageHTML(shell, path).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/** Facts the support-email disclosure must state, in the page's own language. */
const disclosure = {
  ko: [
    "지원 이메일 주소로 보낸 메일",
    "수신한 메일을 Amazon S3(미국 동부, 버지니아 북부, us-east-1)에 저장하고, 받은 날부터 1년 뒤 자동 삭제됩니다.",
    "판매하거나 제3자에게 제공하지 않습니다. 다만 수신과 저장은 인프라 제공자인 Amazon Web Services의 Amazon S3(미국 동부, 버지니아 북부, us-east-1)에 맡깁니다.",
    "이 메일은 문의에 답하고 서비스를 개선하는 데만 사용합니다.",
    "시행일: 2026년 12월 14일",
  ],
  en: [
    "emails sent to our support email address",
    "Received and stored in Amazon S3 in the US East (N. Virginia, us-east-1) region, then deleted automatically one year after receipt.",
    "We do not sell emails sent to our support email address or share them with third parties, except with our infrastructure provider, Amazon Web Services.",
    "We use these emails only to respond to the enquiry and improve the service.",
    "Effective date: 14 December 2026",
  ],
  ja: [
    "サポート用メールアドレスに送られたメール",
    "受信したメールは米国東部（バージニア北部、us-east-1）のAmazon S3に保存し、受信した日から1年後に自動削除します。",
    "販売したり第三者に提供したりしません。ただし、受信と保存はインフラ提供者であるAmazon Web ServicesのAmazon S3（米国東部、バージニア北部、us-east-1）に委ねます。",
    "このメールは、お問い合わせへの回答とサービスの改善にのみ使います。",
    "発効日：2026年12月14日",
  ],
} as const;

const reelsDisclosure = {
  ko: "홈의 최근 릴스 바로가기를 누르면 이동한 산지를 방문 통계로 수집합니다. 릴스 제목, 계정, 영상 주소는 보내지 않습니다.",
  en: "Tapping a home-page shortcut under From our latest Reels sends the destination region to visit statistics. Reel titles, account names and video addresses are not sent.",
  ja: "ホームの「最新のリールから」を押すと、移動先の産地をアクセス統計として収集します。リールの題名、アカウント、動画のアドレスは送りません。",
} as const;

const hintDisclosure = {
  ko: "첫 화면의 산지 안내가 표시되거나 닫히면 그 사실을, 안내에서 산지를 누르면 이동한 산지를 방문 통계로 수집합니다. 안내 문구는 보내지 않습니다.",
  en: "Showing or closing the first-screen region hint is included in visit statistics. Choosing a region from the hint sends that region. The hint text is not sent.",
  ja: "最初の画面の産地案内を表示または閉じるとその事実を、案内で産地を押すと移動先の産地をアクセス統計として収集します。案内の文言は送りません。",
} as const;

const visitDisclosure = {
  ko: "산지 정보에서 「이 산지 방문하기」를 누르면 그 산지, 국가, 화면 언어를 방문 통계로 수집합니다. 이름, 이메일, 문의 내용은 이 통계로 보내지 않으며, 예약 사이트나 광고로 연결하지 않습니다.",
  en: "Choosing Visit this region in the region information panel sends that region, its country and the screen language to visit statistics. Names, email addresses and enquiry text are not included, and the control does not open a booking site or an advertisement.",
  ja: "産地情報で「この産地を訪ねる」を押すと、その産地、国、画面の言語をアクセス統計として収集します。氏名、メールアドレス、問い合わせ内容はこの統計に含まれず、予約サイトや広告へはつながりません。",
} as const;

it("discloses the first-screen region hint in Korean, English and Japanese", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    expect(textOf(path), lang).toContain(hintDisclosure[lang]);
  }
});

it("discloses the region visit control in Korean, English and Japanese", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    const text = textOf(path);
    expect(text, lang).toContain(visitDisclosure[lang]);
    expect(text, lang).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  }
});

it("discloses the Reels shortcut click in Korean, English and Japanese", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    expect(textOf(path), lang).toContain(reelsDisclosure[lang]);
  }
});

it("discloses support-email storage in Korean, English and Japanese without publishing an address", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    const text = textOf(path);
    for (const fact of disclosure[lang]) expect(text, `${lang}: ${fact}`).toContain(fact);
    expect(text, lang).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    expect(text, lang).not.toContain("support@");
  }
  for (const path of ["/contact", "/ko/contact", "/ja/contact", "/about", "/ko/about", "/ja/about", "/guide", "/ko/guide", "/ja/guide"]) {
    const text = textOf(path);
    expect(text, path).not.toContain("support@");
    expect(text, path).not.toContain("us-east-1");
  }
});
