import { translate, useLocale } from "../locale";
import { RELEASES } from "./releaseNotes";

export function Releases() {
  useLocale();
  return (
    <>
      <h1>{translate("업데이트 내역")}</h1>
      <p className="lead">{translate("WineGIS에 새로 추가되고 개선된 내용을 확인하세요.")}</p>
      <p>{translate("확인된 배포 기록과 배포 전 변경을 구분해 안내합니다. 이전의 모든 변경을 포함하지는 않습니다.")}</p>
      {RELEASES.map((release) => (
        <article className="release-note" key={release.date}>
          <time dateTime={release.date}>{release.date}</time>
          <h2>{translate(release.title)}</h2>
          <ul>{release.changes.map((change) => <li key={change}>{translate(change)}</li>)}</ul>
        </article>
      ))}
    </>
  );
}
