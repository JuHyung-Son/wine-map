import { text, translate, useLocale } from "../locale";
import { BRAND } from "../brand";
import { infoPath } from "./regionGuides";

export function Privacy() {
  const locale = useLocale();
  return (
    <>
      <h1>{translate("개인정보처리방침")}</h1>
      <p className="lead">{text(BRAND.name)}{translate("는 회원 가입, 로그인, 광고가 없습니다. 사이트 개선을 위해 Google Analytics로 방문·이용 통계를 수집합니다. 문의 내용, 지원 이메일 주소로 보낸 메일, 직접 공유한 위치·메모를 처리합니다.")}</p>
      <p>{translate("WineGIS는 담강(개인사업자, 대표 손주형, 대한민국)이 운영합니다.")}</p>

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
            <td>{translate("저장소 사본은 받은 날부터 1년 뒤 자동 삭제됩니다. 같은 내용을 운영자에게 이메일로도 전달합니다.")}</td>
          </tr>
          <tr>
            <td>{translate("지원 이메일로 보내기")}</td>
            <td>{translate("지원 이메일 주소로 보낸 메일의 보낸 사람, 제목, 본문, 첨부")}</td>
            <td>{translate("문의에 답하고 서비스를 개선")}</td>
            <td>{translate("수신한 메일을 Amazon S3(미국 동부, 버지니아 북부, us-east-1)에 저장하고, 받은 날부터 1년 뒤 자동 삭제됩니다.")}</td>
          </tr>
          <tr>
            <td>{translate("구독 지도 설정")}</td>
            <td>{translate("와이너리·수입사 이름, 지도 주소와 산지, 연락 이메일, 웹사이트, 지도를 넣을 도메인, 요청 메모, 요금제, Paddle 거래·구독·고객 번호")}</td>
            <td>{translate("구독 지도 제공, 설정 링크와 안내 메일 발송, 맞춤 작업과 고객 지원")}</td>
            <td>{translate("서울 리전 서버에 구독 기간 동안 보관합니다. 안내·알림 메일의 저장소 사본은 1년 뒤 자동 삭제됩니다.")}</td>
          </tr>
          <tr>
            <td>{translate("사이트 이용")}</td>
            <td>{translate("접속 IP 주소")}</td>
            <td>{translate("요청 전달, 문의·공유 남용 방지(횟수 제한)")}</td>
            <td>{translate("저장하지 않음. 횟수 제한은 서버 메모리에서 하루 안에 지워짐")}</td>
          </tr>
          <tr>
            <td>{translate("첫 방문 언어 설정")}</td>
            <td>{translate("브라우저의 선호 언어, 접속 IP로 CloudFront가 판별한 국가 코드")}</td>
            <td>{translate("처음 접속할 때 브라우저의 선호 언어로 표시합니다. 지원하는 언어가 없으면 한국은 한국어, 일본은 일본어, 그 외·확인 불가는 영어로 표시합니다. 이후에는 저장된 언어 선택을 사용합니다.")}</td>
            <td>{translate("국가 코드는 저장하지 않으며, 언어만 브라우저에 저장합니다.")}</td>
          </tr>
          <tr>
            <td>{translate("방문 통계 (Google Analytics)")}</td>
            <td>{translate("방문 페이지, 유입 경로, 브라우저·기기 종류, 대략적인 지역(국가·도시), 화면 언어, 선택한 산지, 사이트 안의 동작(검색 결과 수·선택 순위, 고른 지도 요소와 진입 경로, 켠 레이어, 콘텐츠 열기, 안내 단계, 이미지·영상 생성과 내보내기 결과, 장면 저장·불러오기·링크 복사 결과, 문의 전송 성공·실패, 지도를 표시하지 못할 때 브라우저 열기·링크 복사 결과), 분류된 오류 코드(오류 종류·스크립트 구분 포함), 쿠키 식별자. 검색어 원문, 오류 메시지 원문, 장면·폴더·파일 이름, 공유 URL·지도 좌표, 이미지·영상 내용, 문의 내용·이메일은 통계로 보내지 않습니다.")}</td>
            <td>{translate("방문자 수와 많이 쓰는 기능 파악, 오류 수정")}</td>
            <td>{translate("Google Analytics 보관 기간 설정에 따름(최대 14개월)")}</td>
          </tr>
        </tbody>
      </table>
      <p>{translate("산지 정보에서 「이 산지 방문하기」를 누르면 그 산지, 국가, 화면 언어를 방문 통계로 수집합니다. 이름, 이메일, 문의 내용은 이 통계로 보내지 않으며, 예약 사이트나 광고로 연결하지 않습니다.")}</p>
      <p>{translate("첫 화면의 산지 안내가 표시되거나 닫히면 그 사실을, 안내에서 산지를 누르면 이동한 산지를 방문 통계로 수집합니다. 안내 문구는 보내지 않습니다.")}</p>
      <p>{translate(" 브라우저에는 언어 선택, \"둘러보기 안내를 봤는지\", 영문 홈 안내를 닫았는지, 첫 화면 산지 안내를 닫았는지(localStorage), Google Analytics 쿠키(")}<code>_ga</code>, <code>_ga_*</code>{translate(")가 저장됩니다. 안내 기록은 서버로 보내지 않습니다. Google Analytics의 광고 기능(Google 신호, 광고 개인화)은 끄고 사용합니다. ")}</p>
      <p>{translate(" 통계 수집을 원하지 않으면 브라우저 설정에서 쿠키를 차단하거나, Google의")}{text(" ")}
        <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer">{translate(" Google Analytics 차단 부가 기능 ")}</a>{translate(" 을 쓸 수 있습니다. 차단해도 사이트는 똑같이 쓸 수 있습니다. ")}</p>

      <p>{translate("광고 유입 측정을 위해 Google Ads 기본 태그를 사용합니다. 광고 저장, 광고용 사용자 데이터 및 개인화 동의는 기본적으로 거부되며, 쿠키 없는 측정 신호가 Google로 전송될 수 있습니다. 개인 메모와 공유 식별자는 보내지 않습니다. 이 태그만으로 특정 행동의 전환 측정이 설정되지는 않습니다.")}</p>

      <p>{translate("즐겨찾기와 최근 본 항목(최대 30개)은 이 브라우저에만 저장합니다. 별도 서버 저장·기기 간 동기화는 하지 않으며 브라우저 데이터 삭제 시 사라집니다.")}</p>
      <p>{translate("언어 선택은 브라우저에 저장되며 페이지 주소의 lang 매개변수에도 포함됩니다. 별도의 언어 선택 분석 이벤트는 수집하지 않습니다.")}</p>
      <p>{translate("개인 위치 표시와 메모는 이 브라우저에 저장됩니다. 장면 링크를 만들면 지도 상태와 위치·메모의 사본을 서버에 저장하며, 링크를 아는 누구나 볼 수 있습니다. 민감한 내용은 공유하지 마세요. 공유 사본은 자동 만료되지 않으며 개인 메모 수정이나 브라우저 데이터 삭제로 지워지지 않습니다. 삭제 요청은 공유 링크와 함께 문의해 주세요. 위치 제목·메모·공유 식별자는 통계로 보내지 않습니다.")}</p>
      <p>{translate("공유 링크 생성·복사·열기 및 지도 준비의 성공·실패, 위치 표시 생성·수정·삭제·메모 열기, 위치 표시 개수 구간과 직접 조작·자동 복원 여부를 통계로 수집합니다. 메모 열기는 내용을 읽었다는 뜻이 아니며, 링크 복사는 실제 전달을 뜻하지 않습니다.")}</p>
      <p>{translate("페이지 표시 속도와 반응 속도, 화면 흔들림, 지도를 처음 표시하는 데 걸린 시간을 최초 산지, 페이지 유형, 화면 언어와 함께 방문 통계로 수집합니다. 국가별 속도를 비교하고 개선하는 데 사용합니다.")}</p>
      <h2>{translate("2. 제3자 제공과 처리 위탁")}</h2>
      <p>{translate("개인정보를 제3자에게 제공하지 않습니다. 사이트 운영을 위해 Amazon Web Services(서버·저장소, 서울 리전)와 Amazon CloudFront(전송)를 사용합니다. 문의 내용은 Amazon Simple Email Service(서울 리전)로 운영자에게 이메일로 전달합니다. 운영자의 이메일 주소는 사이트에 공개하지 않습니다.")}</p>
      <p>{translate("지원 이메일 주소로 보낸 메일은 판매하거나 제3자에게 제공하지 않습니다. 다만 수신과 저장은 인프라 제공자인 Amazon Web Services의 Amazon S3(미국 동부, 버지니아 북부, us-east-1)에 맡깁니다. 이 메일은 문의에 답하고 서비스를 개선하는 데만 사용합니다.")}</p>
      <p>{translate(" 방문 통계는 Google LLC의 Google Analytics로 처리하며, 통계 정보는 미국 등 Google의 서버로 이전됩니다. 이전 시점은 사이트를 방문할 때이고, 네트워크를 통해 전송됩니다. Google의 처리 방식은")}{text(" ")}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">{translate(" Google 개인정보처리방침 ")}</a>{translate(" 을 따릅니다. ")}</p>
      <p>{translate("B2B 구독은 공식 판매자(Merchant of Record)인 Paddle.com이 판매하고 결제를 처리합니다. 결제할 때 입력한 이름, 이메일, 청구지, 결제 수단 정보는 Paddle이 직접 수집하며, 담강은 카드 번호 전체를 받지 않습니다. 담강은 구독 제공과 고객 지원에 필요한 구매자 이름, 이메일, 요금제, 결제 상태를 Paddle에서 받아 구독 기간과 법령상 기록 보관 기간 동안 보관합니다.")}{text(" ")}
        <a href="https://www.paddle.com/legal/privacy" target="_blank" rel="noreferrer">{translate("Paddle 개인정보처리방침")}</a></p>
      <p>{translate("구독 지도를 설정할 때 입력한 이름과 산지는 지도 페이지에 공개됩니다. 연락 이메일, 웹사이트, 도메인, 메모는 공개하지 않습니다. 설정 안내 메일은 Amazon Simple Email Service(서울 리전)로 구매자와 운영자에게 보내며, 메일 사본은 Amazon S3(서울 리전)에 저장합니다. 설정 페이지와 고객 지도 페이지에서는 Google Analytics와 광고 태그를 사용하지 않습니다.")}</p>

      <h2>{translate("3. 이용자의 권리")}</h2>
      <p>{translate("보낸 문의의 열람·삭제를 요청할 수 있습니다. ")}<a href={infoPath(locale, "contact")}>{translate("문의")}</a>{translate("로 보낸 날짜와 내용 일부를 알려 주시면 확인 후 지웁니다.")}</p>
      <p>{translate("지원 이메일 주소로 보낸 메일의 열람·삭제도 같은 방법으로 요청할 수 있습니다.")}</p>

      <h2>{translate("4. 파기")}</h2>
      <p>{translate("보관 기간이 지난 문의의 저장소 사본은 수명 주기 설정으로 자동 삭제됩니다. 운영자에게 전달된 이메일 사본도 같은 기간이 지나면 삭제합니다.")}</p>
      <p>{translate("지원 이메일 주소로 받아 Amazon S3에 저장한 메일도 1년이 지나면 삭제합니다.")}</p>

      <h2>{translate("5. 문의처")}</h2>
      <p>{translate(" 개인정보 관련 문의도 ")}<a href={infoPath(locale, "contact")}>{translate("문의")}</a>{translate(" 페이지로 받습니다. ")}</p>
      <p className="muted">{translate("시행일: 2026년 12월 22일")}</p>
    </>
  );
}
