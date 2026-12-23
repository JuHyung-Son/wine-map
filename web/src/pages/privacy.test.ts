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
    "시행일: 2026년 12월 22일",
  ],
  en: [
    "emails sent to our support email address",
    "Received and stored in Amazon S3 in the US East (N. Virginia, us-east-1) region, then deleted automatically one year after receipt.",
    "We do not sell emails sent to our support email address or share them with third parties, except with our infrastructure provider, Amazon Web Services.",
    "We use these emails only to respond to the enquiry and improve the service.",
    "Effective date: 22 December 2026",
  ],
  ja: [
    "サポート用メールアドレスに送られたメール",
    "受信したメールは米国東部（バージニア北部、us-east-1）のAmazon S3に保存し、受信した日から1年後に自動削除します。",
    "販売したり第三者に提供したりしません。ただし、受信と保存はインフラ提供者であるAmazon Web ServicesのAmazon S3（米国東部、バージニア北部、us-east-1）に委ねます。",
    "このメールは、お問い合わせへの回答とサービスの改善にのみ使います。",
    "発効日：2026年12月22日",
  ],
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

const paddleDisclosure = {
  ko: ["담강(개인사업자, 대표 손주형, 대한민국)이 운영합니다.", "공식 판매자(Merchant of Record)인 Paddle.com이 판매하고 결제를 처리합니다.", "담강은 카드 번호 전체를 받지 않습니다.", "Paddle 개인정보처리방침"],
  en: ["operated by Damgang, a sole proprietorship run by Juhyung Son in South Korea.", "Paddle.com sells our B2B subscriptions and processes payments as our Merchant of Record.", "Damgang never receives full card numbers.", "Paddle Privacy Policy"],
  ja: ["韓国の個人事業者Damgang（代表：Juhyung Son）が運営しています。", "Merchant of Record（公式販売者）であるPaddle.comが販売し、決済を処理します。", "Damgangがカード番号の全桁を受け取ることはありません。", "Paddleプライバシーポリシー"],
} as const;

it("names the operator and Paddle's role in Korean, English and Japanese", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    const text = textOf(path);
    for (const fact of paddleDisclosure[lang]) expect(text, `${lang}: ${fact}`).toContain(fact);
    expect(pageHTML(shell, path), lang).toContain('href="https://www.paddle.com/legal/privacy"');
  }
});

/** What, why, where and how long for the details a subscriber enters after paying. */
const onboardingDisclosure = {
  ko: [
    "와이너리·수입사 이름, 지도 주소와 산지, 연락 이메일, 웹사이트, 지도를 넣을 도메인, 요청 메모, 요금제, Paddle 거래·구독·고객 번호",
    "구독 지도 제공, 설정 링크와 안내 메일 발송, 맞춤 작업과 고객 지원",
    "서울 리전 서버에 구독 기간 동안 보관합니다. 안내·알림 메일의 저장소 사본은 1년 뒤 자동 삭제됩니다.",
    "Amazon Simple Email Service(서울 리전)로 구매자와 운영자에게 보내며, 메일 사본은 Amazon S3(서울 리전)에 저장합니다.",
  ],
  en: [
    "Winery or importer name, map address and region, contact email, website, embed domains, notes, plan, and Paddle transaction, subscription and customer IDs",
    "Providing the subscription map, sending setup links and notices by email, custom work and customer support",
    "Kept on our server in Seoul for the subscription period. Stored copies of the emails we send are deleted automatically after one year.",
    "through Amazon Simple Email Service in Seoul and keep copies in Amazon S3 in Seoul.",
  ],
  ja: [
    "ワイナリー・輸入元の名称、地図のアドレスと産地、連絡用メールアドレス、ウェブサイト、地図を埋め込むドメイン、要望メモ、プラン、Paddleの取引・購読・顧客番号",
    "サブスクリプション地図の提供、設定リンクと案内メールの送信、カスタム作業とサポート",
    "ソウルのサーバーに購読期間中保管します。送信した案内・通知メールの保存用コピーは1年後に自動削除します。",
    "Amazon Simple Email Service（ソウルリージョン）で購入者と運営者に送り、メールのコピーはAmazon S3（ソウルリージョン）に保存します。",
  ],
} as const;

it("discloses what the subscription setup form collects in Korean, English and Japanese", () => {
  for (const [lang, path] of [["ko", "/ko/privacy"], ["en", "/privacy"], ["ja", "/ja/privacy"]] as const) {
    const text = textOf(path);
    for (const fact of onboardingDisclosure[lang]) expect(text, `${lang}: ${fact}`).toContain(fact);
  }
});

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

it.each(["fr", "it", "es"] as const)("states the same privacy facts in %s without publishing an address", (lang) => {
  const path = `/${lang}/privacy`;
  const text = textOf(path);
  for (const fact of ["Damgang", "Juhyung Son", "Paddle.com", "Merchant of Record", "us-east-1", "Amazon Simple Email Service", "Amazon S3", "Amazon Web Services"]) expect(text, fact).toContain(fact);
  expect(pageHTML(shell, path)).toContain('href="https://www.paddle.com/legal/privacy"');
  expect(text).not.toMatch(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
});
