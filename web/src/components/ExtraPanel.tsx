import { useEffect, useState, type ReactNode } from "react";
import { api, type Bordeaux, type Entry, type GeolBrief, type LieuDitDetail } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { chateauColor, CHATEAU_CLASSES, LITH_COLOR } from "../map/extraLayers";

const fmt = (v: number, d = 0) => v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (v: number) => `${Math.round(v * 100)}%`;

const LIEUDIT_COLOR = "#8a6d3b";
const BORDEAUX_COLOR = "#5b2a86";

/** Share bar with a caption line per segment. */
export function ShareBar({ parts, rest }: { parts: { label: ReactNode; color: string; share: number; key: string }[]; rest?: string }) {
  const total = parts.reduce((a, p) => a + p.share, 0);
  return (
    <>
      <div className="share-bar" aria-hidden>
        {parts.map((p) => (
          <span key={p.key} style={{ width: pct(p.share), background: p.color }} />
        ))}
      </div>
      <ul className="share-list">
        {parts.map((p) => (
          <li key={p.key}>
            <span className="dot" style={{ background: p.color }} />
            {p.label} <span className="muted">{pct(p.share)}</span>
          </li>
        ))}
        {rest && total < 0.97 && (
          <li className="muted">
            {rest} {pct(1 - total)}
          </li>
        )}
      </ul>
    </>
  );
}

/** Surface geology of an area (BRGM 1:50 000). */
export function GeologySection({ geol }: { geol?: GeolBrief[] }) {
  if (!geol?.length) return null;
  return (
    <section className="place-sec">
      <h3>지표 지질</h3>
      <ShareBar
        parts={geol.map((g, i) => ({
          key: `${g.ko}-${i}`,
          share: g.share,
          color: LITH_COLOR[g.lith] ?? LITH_COLOR.other,
          label: <span title={g.descr}>{g.ko}</span>,
        }))}
        rest="기타"
      />
      <p className="note">BRGM 1:5만 지질도의 지표 기준입니다. 붕적층·충적층이 덮은 곳은 그 아래 기반암 대신 퇴적층으로 나옵니다. 항목에 마우스를 올리면 원문 설명이 보입니다.</p>
    </section>
  );
}

/** Close button, placed inside each panel's header. */
export function Close({ onClose }: { onClose: () => void }) {
  return (
    <button className="place-close" onClick={onClose} aria-label="닫기">
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export function PanelShell({ label, children, collapsed, onToggle }: { label: string; children: ReactNode; collapsed: boolean; onClose: () => void; onToggle: () => void }) {
  return (
    <>
      <aside className={`place${collapsed ? " collapsed" : ""}`} aria-label={label} aria-hidden={collapsed || undefined}>
        <div className="place-scroll">
          {children}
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

interface Common {
  collapsed: boolean;
  onClose: () => void;
  onToggle: () => void;
}

export function LieuDitPanel({
  id,
  byId,
  onPickId,
  onZoom,
  onProfile,
  onLoaded,
  ...shell
}: Common & { id: string; byId: Map<string, Entry>; onPickId: (id: string) => void; onZoom: (bbox: LieuDitDetail["bbox"]) => void; onProfile: (l: LieuDitDetail) => void; onLoaded: (l: LieuDitDetail) => void }) {
  const [d, setD] = useState<LieuDitDetail | null>(null);
  useEffect(() => {
    setD(null);
    const ctl = new AbortController();
    api
      .lieudit(id, ctl.signal)
      .then((x) => {
        setD(x);
        onLoaded(x);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [id, onLoaded]);
  if (!d) return <PanelShell label="리외디 정보" {...shell}><p className="muted" style={{ padding: 24 }}>불러오는 중…</p></PanelShell>;
  const main = byId.get(d.main);
  return (
    <PanelShell label="리외디 정보" {...shell}>
      <header className="place-head">
        <h2>{d.name}</h2>
        <div className="place-sub">
          <span className="badge" style={{ background: LIEUDIT_COLOR, color: "#fff" }}>리외디</span>
          <span className="badge" style={{ background: gradeColor[d.grade], color: d.grade === "regional" ? "#3a2a10" : "#fff" }}>
            {gradeLabel[d.grade]} 구역
          </span>
          <span className="muted">{d.commune}</span>
        </div>
        {d.cadastre.toLowerCase() !== d.name.toLowerCase() && <p className="official">지적도 표기: {d.cadastre}</p>}
        <Close onClose={shell.onClose} />
      </header>
      <div className="actions">
        <button className="action" onClick={() => onZoom(d.bbox)}>
          <span className="action-icon" aria-hidden>⌖</span>확대
        </button>
        {d.elev_max > 0 && (
          <button className="action" onClick={() => onProfile(d)}>
            <span className="action-icon" aria-hidden>⛰</span>단면도
          </button>
        )}
        {main && (
          <button className="action" onClick={() => onPickId(main.id)}>
            <span className="action-icon" aria-hidden>↗</span>소속 AOC
          </button>
        )}
      </div>
      <section className="place-sec">
        <h3>어느 AOC 땅인가</h3>
        <ShareBar
          parts={d.overlaps.map((o) => {
            const e = byId.get(o.id);
            return {
              key: o.id,
              share: o.share,
              color: e ? gradeColor[e.grade] : "#999",
              label: e ? (
                <button className="link" onClick={() => onPickId(e.id)}>
                  {e.name} <span className="muted">({gradeLabel[e.grade]})</span>
                </button>
              ) : (
                o.id
              ),
            };
          })}
          rest="AOC 밖 (숲·마을·길)"
        />
        {d.grade === "village" && !d.climat && (
          <p className="note">마을 등급 구역의 이름 있는 밭입니다. 라벨에 "{main?.name ?? d.village} {d.name}"처럼 마을 이름과 함께 쓸 수 있습니다. 1er Cru가 아닙니다.</p>
        )}
      </section>
      {d.elev_max > 0 && (
        <section className="place-sec">
          <h3>지형</h3>
          <dl className="facts">
            <dt>면적</dt>
            <dd>{fmt(d.area_ha, d.area_ha < 10 ? 2 : 1)} ha</dd>
            <dt>고도</dt>
            <dd>
              {fmt(d.elev_min)}–{fmt(d.elev_max)} m <span className="muted">평균 {fmt(d.elev_mean)}</span>
            </dd>
            <dt>경사</dt>
            <dd>평균 {fmt(d.slope_mean, 1)}°</dd>
            <dt>향</dt>
            <dd>{d.aspect >= 0 ? `${d.aspect_label}향 (${fmt(d.aspect)}°)` : d.aspect_label || "—"}</dd>
          </dl>
        </section>
      )}
      <GeologySection geol={d.geol} />
      <p className="note">리외디 경계와 이름: 국가 지적도(cadastre Etalab). 지적도 이름은 대문자·악센트 없이 적혀 있습니다.</p>
    </PanelShell>
  );
}

type Bx = Bordeaux["entries"][number];
type Ch = Bordeaux["chateaux"][number];

const TIER_LABEL = ["광역", "지구", "코뮌"];

export function ChateauPanel({ ch, bx, onPick, onZoom, wines, ...shell }: Common & { ch: Ch; bx: Bordeaux; onPick: (kind: "chateau" | "bx", id: string) => void; onZoom: (c: [number, number]) => void; wines?: ReactNode }) {
  const aoc = bx.entries.find((e) => e.id === ch.aoc);
  const same = bx.chateaux.filter((c) => c.aoc && c.aoc === ch.aoc && c.id !== ch.id && c.class === ch.class);
  const cls = CHATEAU_CLASSES.find(([k]) => k === ch.class)?.[1] ?? ch.class;
  const src: Record<string, string> = { wikidata: "Wikidata", "ign-bdtopo": "IGN 지명", "ban-address": "주소 지오코딩 (BAN)", "official-site": "샤토 공식 사이트 GPS", osm: "OpenStreetMap" };
  return (
    <PanelShell label="샤토 정보" {...shell}>
      <header className="place-head">
        <h2>{ch.name}</h2>
        <div className="place-sub">
          <span className="badge" style={{ background: chateauColor(ch.class, ch.tier), color: "#fff" }}>{ch.rank}</span>
          {aoc && <span className="muted">{aoc.name} · {aoc.ko}</span>}
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <div className="actions">
        {ch.lonlat && (
          <button className="action" onClick={() => onZoom(ch.lonlat!)}>
            <span className="action-icon" aria-hidden>⌖</span>확대
          </button>
        )}
        {aoc && (
          <button className="action" onClick={() => onPick("bx", aoc.id)}>
            <span className="action-icon" aria-hidden>↗</span>소속 AOC
          </button>
        )}
      </div>
      <section className="place-sec">
        <h3>등급</h3>
        <p>{cls} 등급의 샤토입니다.</p>
        <p className="note">보르도는 부르고뉴와 달리 밭이 아니라 샤토(생산자)에 등급을 매깁니다. 샤토의 포도밭은 여러 필지에 흩어져 있고, 경계는 공개 데이터에 없습니다.</p>
      </section>
      {wines}
      <section className="place-sec">
        <h3>위치</h3>
        <dl className="facts">
          <dt>AOC</dt>
          <dd>{aoc ? `${aoc.name} (${TIER_LABEL[aoc.tier]} AOC)` : "—"}</dd>
          <dt>좌표</dt>
          <dd>{ch.lonlat ? `샤토 건물 기준 · ${src[ch.coord_src ?? ""] ?? "출처 미상"}` : "위치 미확인"}</dd>
        </dl>
      </section>
      {same.length > 0 && (
        <section className="place-sec">
          <h3>같은 AOC의 {cls} 샤토 {same.length}</h3>
          <ul className="chips-list">
            {same.map((c) => (
              <li key={c.id}>
                <button className="mini-chip" onClick={() => onPick("chateau", c.id)}>
                  <span className="dot" style={{ background: chateauColor(c.class, c.tier) }} />
                  {c.name.replace(/^Château /, "")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </PanelShell>
  );
}

export function BxPanel({ e, bx, onPick, onZoom, wines, ...shell }: Common & { e: Bx; bx: Bordeaux; onPick: (kind: "chateau" | "bx", id: string) => void; onZoom: () => void; wines?: ReactNode }) {
  const chs = bx.chateaux.filter((c) => c.aoc === e.id);
  const parent = e.parent ? bx.entries.find((x) => x.id === e.parent) : undefined;
  return (
    <PanelShell label="보르도 AOC 정보" {...shell}>
      <header className="place-head">
        <h2>{e.name}</h2>
        <p className="place-ko">{e.ko}</p>
        <div className="place-sub">
          <span className="badge" style={{ background: BORDEAUX_COLOR, color: "#fff" }}>보르도 {TIER_LABEL[e.tier]} AOC</span>
          <span className="muted">{bx.regions[e.region]}</span>
        </div>
        {e.official !== e.name && <p className="official">{e.official}</p>}
        <Close onClose={shell.onClose} />
      </header>
      <div className="actions">
        <button className="action" onClick={onZoom}>
          <span className="action-icon" aria-hidden>⌖</span>확대
        </button>
      </div>
      <section className="place-sec">
        <h3>위치</h3>
        <dl className="facts">
          <dt>면적</dt>
          <dd>{fmt(e.area_ha)} ha <span className="muted">INAO 지정 구역</span></dd>
          <dt>코뮌</dt>
          <dd>{e.communes.length > 8 ? `${e.communes.length}개 코뮌` : e.communes.join(", ")}</dd>
          {parent && (
            <>
              <dt>상위</dt>
              <dd>
                <button className="link" onClick={() => onPick("bx", parent.id)}>
                  {parent.name}
                </button>
              </dd>
            </>
          )}
        </dl>
      </section>
      {chs.length > 0 && (
        <section className="place-sec">
          <h3>등급 샤토 {chs.length}</h3>
          <ul className="chips-list">
            {chs.map((c) => (
              <li key={c.id}>
                <button className="mini-chip" onClick={() => onPick("chateau", c.id)}>
                  <span className="dot" style={{ background: chateauColor(c.class, c.tier) }} />
                  {c.name.replace(/^Château /, "")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {wines}
    </PanelShell>
  );
}
