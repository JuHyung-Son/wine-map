import {HighlightButton} from "./Highlights";
import { ItemActions } from "./Library";
import { text, translate, useLocale } from "../locale";
import { useEffect, useState, type ReactNode } from "react";
import { api, type ClimatDetail, type Entry } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { GeologySection } from "./ExtraPanel";
import { ClimatContent } from "./ContentPanel";

interface Props {
  entry: Entry;
  narrow: boolean;
  neighbours: Entry[];
  collapsed: boolean;
  regionName: (id: string) => string;
  onPickId: (id: string) => void;
  onPickLieuDit: (id: string) => void;
  onPickProducer: (id: string) => void;
  onPickWine: (id: string) => void;
  onClose: () => void;
  onToggle: () => void;
  onZoom: () => void;
  onView3D: () => void;
  onProfile: () => void;
  comparing: boolean;
  compareFull: boolean;
  onCompare: () => void;
  /** Burgundy tour / history entry points, shown under the header. */
  storyEntry?: ReactNode;
}

const fmt = (v: number, d = 0) => v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });

function title(c: string) {
  return c.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

function Action({ label, onClick, children, disabled, pressed }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; pressed?: boolean }) {
  useLocale();
  return (
    <button className={`action${pressed ? " on" : ""}`} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      <span className="action-icon" aria-hidden>
        {text(children)}
      </span>
      {text(label)}
    </button>
  );
}

/** Google-Maps-style place panel on the left, under the search box. */
export function PlacePanel({ narrow, entry, neighbours, collapsed, regionName, onPickId, onPickLieuDit, onPickProducer, onPickWine, onClose, onToggle, onZoom, onView3D, onProfile, comparing, compareFull, onCompare, storyEntry }: Props) {
  useLocale();
  const [detail, setDetail] = useState<ClimatDetail | null>(null);
  useEffect(() => {
    setDetail(null);
    const ctl = new AbortController();
    api.climat(entry.id, ctl.signal).then(setDetail).catch(() => {});
    return () => ctl.abort();
  }, [entry]);

  const e = detail ?? entry;
  const chablisNote = e.village === "Chablis" && e.grade === "premier";
  const place = [e.village && e.village !== e.name ? e.village : null, regionName(e.region)].filter(Boolean).join(" · ");
  const tools = <>
      <HighlightButton />
      <ItemActions kind="climat" id={e.id} name={e.name} />

          <div className="actions">
            <Action label={translate("확대")} onClick={onZoom}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="3" fill="currentColor" />
                <path d="M9 1v3M9 14v3M1 9h3M14 9h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </Action>
            <Action label={translate("3D로 보기")} onClick={onView3D}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path d="M9 1.8 15.5 5.4v7.2L9 16.2 2.5 12.6V5.4z M2.5 5.4 9 9l6.5-3.6M9 9v7.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            </Action>
            {text(e.elev_max > 0 && (
              <Action label={translate("단면도")} onClick={onProfile}>
                <svg width="18" height="18" viewBox="0 0 18 18">
                  <path d="M1.5 14.5 6.5 6l3.5 5 2-3 4.5 6.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </Action>
            ))}
            <Action label={comparing ? "비교에서 빼기" : compareFull ? "비교 가득 참" : "비교에 추가"} onClick={onCompare} disabled={!comparing && compareFull} pressed={comparing}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path d="M2 5h9M8 2l3 3-3 3M16 13H7M10 10l-3 3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Action>
          </div>
  </>;
  return (
    <>
      <aside className={`place${collapsed ? " collapsed" : ""}`} aria-label={translate("클리마 정보")} aria-hidden={collapsed || undefined}>
        <div className="place-scroll">
          <header className="place-head">
            <h2>{text(e.name)}</h2>
            {text(e.ko && <p className="place-ko">{text(e.ko)}</p>)}
            <div className="place-sub">
              <span className="badge" style={{ background: gradeColor[e.grade], color: e.grade === "regional" ? "#3a2a10" : "#fff" }}>
                {text(gradeLabel[e.grade])}
              </span>
              {text(e.kind === "aggregate" && <span className="badge ghost">{translate("마을 1er 전체 구역")}</span>)}
              {text(e.approx && (
                <span className="trust" title={translate("INAO 도면이 아니라 규정에 적힌 지적도 리외디로 추정한 경계입니다")}>{translate(" 추정 경계 ")}</span>
              ))}
              {text(chablisNote && e.kind === "denom" && !e.approx && e.drawn && <span className="trust ok">{translate("INAO 공개 경계")}</span>)}
              <span className="muted">{text(place)}</span>
            </div>
            {text(e.official !== e.name && <p className="official">{text(e.official)}</p>)}
            {text(e.approx && <p className="note approx-note">{translate("이 경계는 추정입니다. INAO가 공개한 샤블리 1er 경계 중 이름이 따로 구분된 곳은 10곳뿐이라, 이 밭은 규정에 적힌 지적도 리외디를 INAO 1er 구역에 겹쳐 재구성했습니다. 법적 경계가 아닙니다.")}</p>)}
            <button className="place-close" onClick={onClose} aria-label={translate("닫기")}>
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>
          </header>
          {storyEntry}
          {narrow ? <details className="place-tools" key={e.id}><summary>{translate("저장·지도 도구")}</summary>{tools}</details> : tools}

          {text(e.elev_max > 0 && (
            <section className="place-sec">
              <h3>{translate("지형")}</h3>
              <dl className="facts">
                <dt>{translate("면적")}</dt>
                <dd>{text(fmt(e.area_ha, e.area_ha < 10 ? 2 : e.area_ha < 1000 ? 1 : 0))} ha</dd>
                <dt>{translate("고도")}</dt>
                <dd>
                  {text(fmt(e.elev_min))}–{text(fmt(e.elev_max))} m <span className="muted">{translate("평균 ")}{text(fmt(e.elev_mean))}</span>
                </dd>
                <dt>{translate("경사")}</dt>
                <dd>{translate(" 평균 ")}{text(fmt(e.slope_mean, 1))}° <span className="muted">{translate("상위 10% ")}{text(fmt(e.slope_p90, 1))}°</span>
                </dd>
                <dt>{translate("향")}</dt>
                <dd>{text(e.aspect >= 0 ? `${e.aspect_label}향 (${fmt(e.aspect)}°)` : e.aspect_label || "—")}</dd>
              </dl>
            </section>
          ))}

          <ClimatContent detail={detail} onPickProducer={onPickProducer} onPickWine={onPickWine} />

          <GeologySection geol={detail?.geology} />

          <section className="place-sec">
            <h3>{translate("위치")}</h3>
            <dl className="facts">
              {text(e.elev_max <= 0 && (
                <>
                  <dt>{translate("면적")}</dt>
                  <dd>{text(fmt(e.area_ha, e.area_ha < 10 ? 2 : e.area_ha < 1000 ? 1 : 0))} ha</dd>
                </>
              ))}
              <dt>{translate("코뮌")}</dt>
              <dd>{text(e.communes.map(title).join(", "))}</dd>
              {text(detail?.parent && detail.parent_name && (
                <>
                  <dt>{translate("상위")}</dt>
                  <dd>
                    <button className="link" onClick={() => onPickId(detail.parent!)}>
                      {text(detail.parent_name)}
                    </button>
                  </dd>
                </>
              ))}
              {text(e.aliases && e.aliases.length > 0 && (
                <>
                  <dt>{translate("다른 표기")}</dt>
                  <dd>{text(e.aliases.join(", "))}</dd>
                </>
              ))}
            </dl>
          </section>

          {text(neighbours.length > 0 && (
            <section className="place-sec">
              <h3>{translate("주변 클리마")}</h3>
              <ul className="chips-list">
                {text(neighbours.map((n) => (
                  <li key={n.id}>
                    <button className="mini-chip" onClick={() => onPickId(n.id)}>
                      <span className="dot" style={{ background: gradeColor[n.grade] }} />
                      {text(n.name)}
                    </button>
                  </li>
                )))}
              </ul>
            </section>
          ))}

          {text(detail?.children && detail.children.length > 0 && (
            <section className="place-sec">
              <h3>{translate("하위 클리마 ")}{text(detail.children.length)}</h3>
              <ul className="kids">
                {text(detail.children.map((c) => (
                  <li key={c.id}>
                    <button className="link" onClick={() => onPickId(c.id)}>
                      {text(c.name)}
                    </button>
                  </li>
                )))}
              </ul>
            </section>
          ))}

          {text(detail?.lieuxdits && detail.lieuxdits.length > 0 && (
            <section className="place-sec">
              <h3>{translate(" 리외디 ")}{text(detail.lieuxdits.length)}
                <span className="muted">{translate(" · 지적도의 이름 있는 밭")}</span>
              </h3>
              <ul className="kids">
                {text(detail.lieuxdits.map((l) => (
                  <li key={l.id}>
                    <button className="link" onClick={() => onPickLieuDit(l.id)}>
                      {text(l.name)}
                    </button>
                    {text(l.main !== e.id && l.share != null && <span className="muted"> {text(Math.round(l.share * 100))}%</span>)}
                  </li>
                )))}
              </ul>
            </section>
          ))}

          {text(chablisNote && (
            <p className="note">{translate("샤블리 1er 40개 중 INAO 공개 경계가 있는 곳은 10곳이고, 27곳은 지적도와 INAO 1er 구역을 겹쳐 추정했습니다. Côte de Fontenay·Côte des Prés Girots·Côte de Vaubarousse 3곳은 근거가 부족해 경계를 그리지 않았습니다. 어느 쪽도 법적 효력이 있는 도면이 아니며, 공식 도면은 INAO 계획 포털과 시청에 있습니다.")}</p>
          ))}
        </div>
      </aside>
      <button className={`place-toggle${collapsed ? " collapsed" : ""}`} onClick={onToggle} aria-label={translate(collapsed ? "정보 패널 펼치기" : "정보 패널 접기")} aria-expanded={!collapsed}>
        <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden>
          <path d={collapsed ? "M3 2l5 5-5 5" : "M7 2 2 7l5 5"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  );
}
