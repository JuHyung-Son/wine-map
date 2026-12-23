import { useState } from "react";
import { ORIGIN_CATALOG, euOriginScheme } from "../origins";
import { translate, useLocale } from "../locale";
import { ITALY_CLASSIFICATION_SOURCE, ITALY_ORIGIN_EXAMPLES, type OriginExample } from "../italy";
import {trackSectionOpen} from "../sectionTrack";

/** Keep legal designation, geography and wine terms independent, never a rank ladder. */
export function OriginClassification({ example,onPickUnit }: { example: OriginExample;onPickUnit?:(id:string)=>void }) {
  useLocale();
  const units = ORIGIN_CATALOG.units.filter(u => u.origin_id === example.id);
  return <div className="origin-example">
    <h3>{example.name}</h3>
    <dl className="origin-facts">
      <div><dt>{translate("원산지 분류")}</dt><dd><strong>{example.designation}</strong><span>{euOriginScheme(example)}</span></dd></div>
      <div><dt>{translate("지리 구분")}</dt><dd><strong>{example.geography.term}</strong><p>{translate(example.geography.description)}</p></dd></div>
      {!!example.within?.length && <div><dt>{translate("상위 산지")}</dt><dd><strong>{example.within.join(" › ")}</strong></dd></div>}
      <div><dt>{translate("와인별 규정")}</dt><dd><strong>{example.wine.terms.join(" · ")}</strong><p>{translate(example.wine.description)}</p></dd></div>
    </dl>
    {units.length > 0 && <details className="origin-units" onToggle={trackSectionOpen(example.country === "IT" ? "italy_units" : "classification")}>
      <summary>{translate("확인한 지리 명칭")}</summary>
      <p>{translate("출처에 기재된 지리 명칭입니다. 경계는 확인한 구역만 표시하며, 개별 와인의 라벨 사용 자격을 뜻하지 않습니다.")}</p>
      <ul>{units.map(u => <li key={u.id}>{onPickUnit?<button className="link" onClick={()=>onPickUnit(u.id)}>{u.name}</button>:u.name}{u.municipality && <small> · {u.municipality}</small>}{u.kind === "Vigna" && <small> · Vigna</small>}</li>)}</ul>
    </details>}
    <details className="origin-sources" onToggle={trackSectionOpen(example.country === "IT" ? "italy_sources" : "origin_sources")}>
      <summary>{translate("공식 출처와 적용 범위")}</summary>
      <p>{translate("분류를 이해하기 위한 사례이며 전체 규정이나 모든 빈티지의 인증을 보장하지 않습니다. 개별 와인은 해당 시점의 규정과 라벨을 확인해야 합니다.")}</p>
      <ul>{[...new Map([...example.sources,...units.flatMap(u => u.sources)].map(s => [s.url,s])).values()].map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a></li>)}</ul>
      <p>{translate("확인일")} · {example.sources.map(s => s.accessed).sort().at(-1)}</p>
    </details>
  </div>;
}

export function ItalyGuide() {
  useLocale();
  const [index, setIndex] = useState(0);
  return <section className="italy-guide" aria-labelledby="italy">
    <h2 id="italy">{translate("이탈리아 산지 읽기")}</h2>
    <p>{translate("원산지 분류, 지리 구분, 와인별 규정을 나누어 읽습니다. 이들을 하나의 밭 등급 피라미드로 합치지 않습니다.")}</p>
    <p className="origin-status">{translate("원산지 분류와 지리 명칭, 출처가 확인된 생산자·뀌베를 탐색합니다. 포도밭 참고면은 법정 산지·소유 경계와 다릅니다.")}</p>

    <h3>{translate("DOCG·DOC·IGT는 무엇인가요?")}</h3>
    <dl className="origin-classes">
      <div><dt>DOP / PDO</dt><dd><strong>DOCG · DOC</strong><p>{translate("EU의 원산지명 보호 범주에 속하는 이탈리아 전통 표기입니다.")}</p></dd></div>
      <div><dt>IGP / PGI</dt><dd><strong>IGT</strong><p>{translate("EU의 지리적 표시 보호 범주에 대응하는 이탈리아 전통 표기입니다.")}</p></dd></div>
    </dl>
    <p>{translate("이 분류만으로 개별 와인의 맛·가격 순위를 매기지 않습니다. 지리적 표시가 없는 Vino는 별도의 산지 경계로 만들지 않습니다.")} <a href={ITALY_CLASSIFICATION_SOURCE} target="_blank" rel="noopener noreferrer">MASAF</a></p>

    <label className="origin-picker">{translate("산지별 표현 예시")}
      <select value={index} onChange={e => setIndex(Number(e.target.value))}>
        {ITALY_ORIGIN_EXAMPLES.map((e, i) => <option key={e.name} value={i}>{e.name}</option>)}
      </select>
    </label>
    <OriginClassification key={index} example={ITALY_ORIGIN_EXAMPLES[index]} />

    <details className="origin-terms" onToggle={trackSectionOpen("italy_terms")}>
      <summary>{translate("함께 알아둘 표기")}</summary>
      <dl>
        <dt>Classico</dt><dd>{translate("역사적 원산지와 관련된 표기입니다. 모든 와인에 붙일 수 있는 상위 품질 등급은 아닙니다.")}</dd>
        <dt>Superiore</dt><dd>{translate("산지 규정에 따른 더 엄격한 생산 요건의 표기입니다. 적용 와인과 생산 구역이 달라질 수 있습니다.")}</dd>
        <dt>Vigna</dt><dd>{translate("지명·전통 이름을 동반하는 포도밭 표기입니다. 등록·추적 요건을 확인해야 하며, 이름만으로 소유 경계나 MGA의 하위 등급을 만들지 않습니다.")}</dd>
        <dt>Sottozona</dt><dd>{translate("개별 원산지 규정에 정해진 하위 구역입니다. MGA·UGA·Contrada와 자동으로 같은 단계에 놓지 않습니다.")}</dd>
      </dl>
      <a href="https://www.gazzettaufficiale.it/eli/id/2016/12/28/16G00251/sg" target="_blank" rel="noopener noreferrer">Legge 238/2016 · artt. 29–31</a>
    </details>
  </section>;
}
