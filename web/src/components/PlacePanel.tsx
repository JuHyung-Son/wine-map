import { useEffect, useState, type ReactNode } from "react";
import { api, type ClimatDetail, type Entry } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { GeologySection } from "./ExtraPanel";
import { ClimatContent } from "./ContentPanel";

interface Props {
  entry: Entry;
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
}

const fmt = (v: number, d = 0) => v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });

function title(c: string) {
  return c.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

function Action({ label, onClick, children, disabled, pressed }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean; pressed?: boolean }) {
  return (
    <button className={`action${pressed ? " on" : ""}`} onClick={onClick} disabled={disabled} aria-pressed={pressed}>
      <span className="action-icon" aria-hidden>
        {children}
      </span>
      {label}
    </button>
  );
}

/** Google-Maps-style place panel on the left, under the search box. */
export function PlacePanel({ entry, neighbours, collapsed, regionName, onPickId, onPickLieuDit, onPickProducer, onPickWine, onClose, onToggle, onZoom, onView3D, onProfile, comparing, compareFull, onCompare }: Props) {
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
  return (
    <>
      <aside className={`place${collapsed ? " collapsed" : ""}`} aria-label="클리마 정보" aria-hidden={collapsed || undefined}>
        <div className="place-scroll">
          <header className="place-head">
            <h2>{e.name}</h2>
            {e.ko && <p className="place-ko">{e.ko}</p>}
            <div className="place-sub">
              <span className="badge" style={{ background: gradeColor[e.grade], color: e.grade === "regional" ? "#3a2a10" : "#fff" }}>
                {gradeLabel[e.grade]}
              </span>
              {e.kind === "aggregate" && <span className="badge ghost">마을 1er 전체 구역</span>}
              {e.approx && (
                <span className="trust" title="INAO 도면이 아니라 규정에 적힌 지적도 리외디로 추정한 경계입니다">
                  추정 경계
                </span>
              )}
              <span className="muted">{place}</span>
            </div>
            {e.official !== e.name && <p className="official">{e.official}</p>}
            <button className="place-close" onClick={onClose} aria-label="닫기">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </button>
          </header>

          <div className="actions">
            <Action label="확대" onClick={onZoom}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <circle cx="9" cy="9" r="3" fill="currentColor" />
                <path d="M9 1v3M9 14v3M1 9h3M14 9h3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </Action>
            <Action label="3D로 보기" onClick={onView3D}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path d="M9 1.8 15.5 5.4v7.2L9 16.2 2.5 12.6V5.4z M2.5 5.4 9 9l6.5-3.6M9 9v7.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
              </svg>
            </Action>
            {e.elev_max > 0 && (
              <Action label="단면도" onClick={onProfile}>
                <svg width="18" height="18" viewBox="0 0 18 18">
                  <path d="M1.5 14.5 6.5 6l3.5 5 2-3 4.5 6.5z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
              </Action>
            )}
            <Action label={comparing ? "비교에서 빼기" : compareFull ? "비교 가득 참" : "비교에 추가"} onClick={onCompare} disabled={!comparing && compareFull} pressed={comparing}>
              <svg width="18" height="18" viewBox="0 0 18 18">
                <path d="M2 5h9M8 2l3 3-3 3M16 13H7M10 10l-3 3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Action>
          </div>

          {e.elev_max > 0 && (
            <section className="place-sec">
              <h3>지형</h3>
              <dl className="facts">
                <dt>면적</dt>
                <dd>{fmt(e.area_ha, e.area_ha < 10 ? 2 : e.area_ha < 1000 ? 1 : 0)} ha</dd>
                <dt>고도</dt>
                <dd>
                  {fmt(e.elev_min)}–{fmt(e.elev_max)} m <span className="muted">평균 {fmt(e.elev_mean)}</span>
                </dd>
                <dt>경사</dt>
                <dd>
                  평균 {fmt(e.slope_mean, 1)}° <span className="muted">상위 10% {fmt(e.slope_p90, 1)}°</span>
                </dd>
                <dt>향</dt>
                <dd>{e.aspect >= 0 ? `${e.aspect_label}향 (${fmt(e.aspect)}°)` : e.aspect_label || "—"}</dd>
              </dl>
            </section>
          )}

          <ClimatContent detail={detail} onPickProducer={onPickProducer} onPickWine={onPickWine} />

          <GeologySection geol={detail?.geology} />

          <section className="place-sec">
            <h3>위치</h3>
            <dl className="facts">
              {e.elev_max <= 0 && (
                <>
                  <dt>면적</dt>
                  <dd>{fmt(e.area_ha, e.area_ha < 10 ? 2 : e.area_ha < 1000 ? 1 : 0)} ha</dd>
                </>
              )}
              <dt>코뮌</dt>
              <dd>{e.communes.map(title).join(", ")}</dd>
              {detail?.parent && detail.parent_name && (
                <>
                  <dt>상위</dt>
                  <dd>
                    <button className="link" onClick={() => onPickId(detail.parent!)}>
                      {detail.parent_name}
                    </button>
                  </dd>
                </>
              )}
              {e.aliases && e.aliases.length > 0 && (
                <>
                  <dt>다른 표기</dt>
                  <dd>{e.aliases.join(", ")}</dd>
                </>
              )}
            </dl>
          </section>

          {neighbours.length > 0 && (
            <section className="place-sec">
              <h3>주변 클리마</h3>
              <ul className="chips-list">
                {neighbours.map((n) => (
                  <li key={n.id}>
                    <button className="mini-chip" onClick={() => onPickId(n.id)}>
                      <span className="dot" style={{ background: gradeColor[n.grade] }} />
                      {n.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {detail?.children && detail.children.length > 0 && (
            <section className="place-sec">
              <h3>하위 클리마 {detail.children.length}</h3>
              <ul className="kids">
                {detail.children.map((c) => (
                  <li key={c.id}>
                    <button className="link" onClick={() => onPickId(c.id)}>
                      {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {detail?.lieuxdits && detail.lieuxdits.length > 0 && (
            <section className="place-sec">
              <h3>
                리외디 {detail.lieuxdits.length}
                <span className="muted"> · 지적도의 이름 있는 밭</span>
              </h3>
              <ul className="kids">
                {detail.lieuxdits.map((l) => (
                  <li key={l.id}>
                    <button className="link" onClick={() => onPickLieuDit(l.id)}>
                      {l.name}
                    </button>
                    {l.main !== e.id && l.share != null && <span className="muted"> {Math.round(l.share * 100)}%</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {chablisNote && (
            <p className="note">샤블리 1er Cru는 INAO 공개 데이터에 일부 클리마만 이름별로 디지털화되어 있습니다. 나머지는 "1er Cru 전체 구역"에 포함됩니다.</p>
          )}
        </div>
      </aside>
      <button className={`place-toggle${collapsed ? " collapsed" : ""}`} onClick={onToggle} aria-label={collapsed ? "정보 패널 펼치기" : "정보 패널 접기"} aria-expanded={!collapsed}>
        <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden>
          <path d={collapsed ? "M3 2l5 5-5 5" : "M7 2 2 7l5 5"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  );
}
