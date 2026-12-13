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
    "시행일: 2026년 12월 13일",
  ],
  en: [
    "emails sent to our support email address",
    "Received and stored in Amazon S3 in the US East (N. Virginia, us-east-1) region, then deleted automatically one year after receipt.",
    "We do not sell emails sent to our support email address or share them with third parties, except with our infrastructure provider, Amazon Web Services.",
    "We use these emails only to respond to the enquiry and improve the service.",
    "Effective date: 13 December 2026",
  ],
  ja: [
    "サポート用メールアドレスに送られたメール",
    "受信したメールは米国東部（バージニア北部、us-east-1）のAmazon S3に保存し、受信した日から1年後に自動削除します。",
    "販売したり第三者に提供したりしません。ただし、受信と保存はインフラ提供者であるAmazon Web ServicesのAmazon S3（米国東部、バージニア北部、us-east-1）に委ねます。",
    "このメールは、お問い合わせへの回答とサービスの改善にのみ使います。",
    "発効日：2026年12月13日",
  ],
} as const;

const reelsDisclosure = {
  ko: "홈의 최근 릴스 바로가기를 누르면 이동한 산지를 방문 통계로 수집합니다. 릴스 제목, 계정, 영상 주소는 보내지 않습니다.",
  en: "Tapping a home-page shortcut under From our latest Reels sends the destination region to visit statistics. Reel titles, account names and video addresses are not sent.",
  ja: "ホームの「最新のリールから」を押すと、移動先の産地をアクセス統計として収集します。リールの題名、アカウント、動画のアドレスは送りません。",
} as const;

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
