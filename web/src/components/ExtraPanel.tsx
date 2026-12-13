import {HighlightButton} from "./Highlights";
import { ItemActions } from "./Library";
import { nameAlias, text, translate, useLocale } from "../locale";
import { useEffect, useState, type ReactNode } from "react";
import { api, type Bordeaux, type Entry, type GeolBrief, type LieuDitDetail } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { chateauColor, CHATEAU_CLASSES, LITH_COLOR } from "../map/extraLayers";

const fmt = (v: number, d = 0) => v.toLocaleString("ko-KR", { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (v: number) => `${Math.round(v * 100)}%`;

const LIEUDIT_COLOR = "#8a6d3b";
const BORDEAUX_COLOR = "#5b2a86";
const BX_RULES: Record<string, { source: string; summary: string }> = {
  "bx-pessac-leognan": {
    source: "https://info.agriculture.gouv.fr/boagri/document_administratif-e28efa61-5405-45cc-a24d-28f73e6589f6/telechargement",
    summary: "2026년 11월 승인 규정은 별도 협약에 따라 백포도 Floréal·Sauvignac·Souvignier gris, 적포도 Arinarnoa·Castets의 사용을 허용합니다. 개별 와인에 이 품종이 들어갔다는 뜻은 아닙니다.",
  },
};

/** Share bar with a caption line per segment. */
export function ShareBar({ parts, rest }: { parts: { label: ReactNode; color: string; share: number; key: string }[]; rest?: string }) {
  useLocale();
  const total = parts.reduce((a, p) => a + p.share, 0);
  return (
    <>
      <div className="share-bar" aria-hidden>
        {text(parts.map((p) => (
          <span key={p.key} style={{ width: pct(p.share), background: p.color }} />
        )))}
      </div>
      <ul className="share-list">
        {text(parts.map((p) => (
          <li key={p.key}>
            <span className="dot" style={{ background: p.color }} />
            {text(p.label)} <span className="muted">{text(pct(p.share))}</span>
          </li>
        )))}
        {text(rest && total < 0.97 && (
          <li className="muted">
            {text(rest)} {text(pct(1 - total))}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Surface geology of an area (BRGM 1:50 000). */
export function GeologySection({ geol }: { geol?: GeolBrief[] }) {
  useLocale();
  if (!geol?.length) return null;
  return (
    <section className="place-sec">
      <h3>{translate("지표 지질")}</h3>
      <ShareBar
        parts={geol.map((g, i) => ({
          key: `${g.ko}-${i}`,
          share: g.share,
          color: LITH_COLOR[g.lith] ?? LITH_COLOR.other,
          label: <span title={translate(g.descr)}>{text(g.ko)}</span>,
        }))}
        rest={translate("기타")}
      />
      <p className="note">{translate("BRGM 1:5만 지질도의 지표 기준입니다. 붕적층·충적층이 덮은 곳은 그 아래 기반암 대신 퇴적층으로 나옵니다. 항목에 마우스를 올리면 원문 설명이 보입니다.")}</p>
    </section>
  );
}

/** Close button, placed inside each panel's header. */
export function Close({ onClose }: { onClose: () => void }) {
  useLocale();
  return (
    <button className="place-close" onClick={onClose} aria-label={translate("닫기")}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
        <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    </button>
  );
}

export function PanelShell({ label, children, collapsed, onToggle }: { label: string; children: ReactNode; collapsed: boolean; onClose: () => void; onToggle: () => void }) {
  useLocale();
  return (
    <>
      <aside className={`place${collapsed ? " collapsed" : ""}`} aria-label={translate(label)} aria-hidden={collapsed || undefined}>
        <div className="place-scroll">
          <HighlightButton />
          {text(children)}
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
  wines,
  ...shell
}: Common & { id: string; byId: Map<string, Entry>; onPickId: (id: string) => void; onZoom: (bbox: LieuDitDetail["bbox"]) => void; onProfile: (l: LieuDitDetail) => void; onLoaded: (l: LieuDitDetail) => void; wines?: ReactNode }) {
  useLocale();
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
  if (!d) return <PanelShell label={translate("리외디 정보")} {...shell}><p className="muted" style={{ padding: 24 }}>{translate("불러오는 중…")}</p></PanelShell>;
  const main = byId.get(d.main);
  return (
    <PanelShell label={translate("리외디 정보")} {...shell}>
      <header className="place-head">
        <h2>{text(d.name)}</h2>
        <div className="place-sub">
          <span className="badge" style={{ background: LIEUDIT_COLOR, color: "#fff" }}>{translate("리외디")}</span>
          <span className="badge" style={{ background: gradeColor[d.grade], color: d.grade === "regional" ? "#3a2a10" : "#fff" }}>
            {text(gradeLabel[d.grade])}{translate(" 구역 ")}</span>
          <span className="muted">{text(d.commune)}</span>
        </div>
        {text(d.cadastre.toLowerCase() !== d.name.toLowerCase() && <p className="official">{translate("지적도 표기: ")}{text(d.cadastre)}</p>)}
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="lieudit" id={d.id} name={d.name} />
      <div className="actions">
        <button className="action" onClick={() => onZoom(d.bbox)}>
          <span className="action-icon" aria-hidden>⌖</span>{translate("확대 ")}</button>
        {text(d.elev_max > 0 && (
          <button className="action" onClick={() => onProfile(d)}>
            <span className="action-icon" aria-hidden>⛰</span>{translate("단면도 ")}</button>
        ))}
        {text(main && (
          <button className="action" onClick={() => onPickId(main.id)}>
            <span className="action-icon" aria-hidden>↗</span>{translate("소속 AOC ")}</button>
        ))}
      </div>
      <section className="place-sec">
        <h3>{translate("어느 AOC 땅인가")}</h3>
        <ShareBar
          parts={d.overlaps.map((o) => {
            const e = byId.get(o.id);
            return {
              key: o.id,
              share: o.share,
              color: e ? gradeColor[e.grade] : "#999",
              label: e ? (
                <button className="link" onClick={() => onPickId(e.id)}>
                  {text(e.name)} <span className="muted">({text(gradeLabel[e.grade])})</span>
                </button>
              ) : (
                o.id
              ),
            };
          })}
          rest={translate("AOC 밖 (숲·마을·길)")}
        />
        {text(d.grade === "village" && !d.climat && (
          <p className="note">{translate("마을 등급 구역의 이름 있는 밭입니다. 라벨에 \"")}{text(main?.name ?? d.village)} {text(d.name)}{translate("\"처럼 마을 이름과 함께 쓸 수 있습니다. 1er Cru가 아닙니다.")}</p>
        ))}
      </section>
      {text(d.elev_max > 0 && (
        <section className="place-sec">
          <h3>{translate("지형")}</h3>
          <dl className="facts">
            <dt>{translate("면적")}</dt>
            <dd>{text(fmt(d.area_ha, d.area_ha < 10 ? 2 : 1))} ha</dd>
            <dt>{translate("고도")}</dt>
            <dd>
              {text(fmt(d.elev_min))}–{text(fmt(d.elev_max))} m <span className="muted">{translate("평균 ")}{text(fmt(d.elev_mean))}</span>
            </dd>
            <dt>{translate("경사")}</dt>
            <dd>{translate("평균 ")}{text(fmt(d.slope_mean, 1))}°</dd>
            <dt>{translate("향")}</dt>
            <dd>{text(d.aspect >= 0 ? `${d.aspect_label}향 (${fmt(d.aspect)}°)` : d.aspect_label || "—")}</dd>
          </dl>
        </section>
      ))}
      <GeologySection geol={d.geol} />
      {text(wines)}
      <p className="note">{translate("리외디 경계와 이름: 국가 지적도(cadastre Etalab, Licence Ouverte). 지적도 이름은 대문자·악센트 없이 적혀 있습니다.")}</p>
    </PanelShell>
  );
}

type Bx = Bordeaux["entries"][number];
type Ch = Bordeaux["chateaux"][number];

const TIER_LABEL = ["광역", "지구", "코뮌"];

export function ChateauPanel({ ch, bx, onPick, onZoom, wines, ...shell }: Common & { ch: Ch; bx: Bordeaux; onPick: (kind: "chateau" | "bx", id: string) => void; onZoom: (c: [number, number]) => void; wines?: ReactNode }) {
  useLocale();
  const aoc = bx.entries.find((e) => e.id === ch.aoc);
  const aocAlias = aoc && nameAlias(aoc.name, aoc.ko);
  const same = bx.chateaux.filter((c) => c.aoc && c.aoc === ch.aoc && c.id !== ch.id && c.class === ch.class);
  const cls = CHATEAU_CLASSES.find(([k]) => k === ch.class)?.[1] ?? ch.class;
  const src: Record<string, string> = { wikidata: "Wikidata", "ign-bdtopo": "IGN 지명", "ban-address": "주소 지오코딩 (BAN)", "official-site": "샤토 공식 사이트 GPS", osm: "OpenStreetMap" };
  return (
    <PanelShell label={translate("샤토 정보")} {...shell}>
      <header className="place-head">
        <h2>{text(ch.name)}</h2>
        <div className="place-sub">
          <span className="badge" style={{ background: chateauColor(ch.class, ch.tier), color: "#fff" }}>{text(ch.rank)}</span>
          {aoc && <span className="muted">{aoc.name}{aocAlias && ` · ${aocAlias}`}</span>}
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="chateau" id={ch.id} name={ch.name} />
      <div className="actions">
        {text(ch.lonlat && (
          <button className="action" onClick={() => onZoom(ch.lonlat!)}>
            <span className="action-icon" aria-hidden>⌖</span>{translate("확대 ")}</button>
        ))}
        {text(aoc && (
          <button className="action" onClick={() => onPick("bx", aoc.id)}>
            <span className="action-icon" aria-hidden>↗</span>{translate("소속 AOC ")}</button>
        ))}
      </div>
      <section className="place-sec">
        <h3>{translate("등급")}</h3>
        <p>{text(cls)}{translate(" 등급의 샤토입니다.")}</p>
        <p className="note">{translate("보르도는 부르고뉴와 달리 밭이 아니라 샤토(생산자)에 등급을 매깁니다. 샤토의 포도밭은 여러 필지에 흩어져 있고, 경계는 공개 데이터에 없습니다.")}</p>
      </section>
      {text(wines)}
      <section className="place-sec">
        <h3>{translate("위치")}</h3>
        <dl className="facts">
          <dt>AOC</dt>
          <dd>{aoc ? `${aoc.name} (${translate(TIER_LABEL[aoc.tier])} AOC)` : "—"}</dd>
          <dt>{translate("좌표")}</dt>
          <dd>{text(ch.lonlat ? `샤토 건물 기준 · ${src[ch.coord_src ?? ""] ?? "출처 미상"}` : "위치 미확인")}</dd>
        </dl>
      </section>
      {text(same.length > 0 && (
        <section className="place-sec">
          <h3>{translate("같은 AOC의 ")}{text(cls)}{translate(" 샤토 ")}{text(same.length)}</h3>
          <ul className="chips-list">
            {text(same.map((c) => (
              <li key={c.id}>
                <button className="mini-chip" onClick={() => onPick("chateau", c.id)}>
                  <span className="dot" style={{ background: chateauColor(c.class, c.tier) }} />
                  {text(c.name.replace(/^Château /, ""))}
                </button>
              </li>
            )))}
          </ul>
        </section>
      ))}
    </PanelShell>
  );
}

export function BxPanel({ e, bx, stack, onPick, onZoom, wines, ...shell }: Common & { e: Bx; bx: Bordeaux; stack?: string[]; onPick: (kind: "chateau" | "bx", id: string) => void; onZoom: () => void; wines?: ReactNode }) {
  useLocale();
  const alias = nameAlias(e.name, e.ko);
  const chs = bx.chateaux.filter((c) => c.aoc === e.id);
  const parent = e.parent ? bx.entries.find((x) => x.id === e.parent) : undefined;
  const stacked = (stack ?? []).flatMap(id => {
    const entry = bx.entries.find(x => x.id === id);
    return entry ? [entry] : [];
  }).sort((a, b) => b.tier - a.tier || (a.area_ha ?? Number.POSITIVE_INFINITY) - (b.area_ha ?? Number.POSITIVE_INFINITY) || a.id.localeCompare(b.id));
  const rules = BX_RULES[e.id];
  const source = rules?.source ?? e.source_url;
  return (
    <PanelShell label={translate("보르도 AOC 정보")} {...shell}>
      <header className="place-head">
        <h2>{text(e.name)}</h2>
        {alias && <p className="place-alias">{alias}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: BORDEAUX_COLOR, color: "#fff" }}>{translate("보르도 ")}{text(TIER_LABEL[e.tier])} AOC</span>
          <span className="muted">{text(bx.regions[e.region])}</span>
        </div>
        {text(e.official !== e.name && <p className="official">{text(e.official)}</p>)}
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="bx" id={e.id} name={e.name} />
      {e.bbox && <div className="actions">
        <button className="action" onClick={onZoom}>
          <span className="action-icon" aria-hidden>⌖</span>{translate("확대 ")}</button>
      </div>}
      <section className="place-sec">
        <h3>{translate("위치")}</h3>
        {!e.bbox && <p>{translate("공개 INAO 데이터에 필지 경계가 제공되지 않았습니다. 경계를 임의로 그리지 않습니다.")}</p>}
        <dl className="facts">
          {e.area_ha != null && <><dt>{translate("면적")}</dt>
          <dd>{text(fmt(e.area_ha))} ha <span className="muted">{translate("INAO 지정 구역")}</span></dd></>}
          {!!e.communes?.length && <><dt>{translate("코뮌")}</dt>
          <dd>{text(e.communes.length > 8 ? `${e.communes.length}개 코뮌` : e.communes.join(", "))}</dd></>}
          {text(parent && !stacked.some(x => x.id === parent.id) && (
            <>
              <dt>{translate("상위")}</dt>
              <dd>
                <button className="link" onClick={() => onPick("bx", parent.id)}>
                  {text(parent.name)}
                </button>
              </dd>
            </>
          ))}
        </dl>
        {stacked.length > 1 && (
          <>
            <h3>{translate("이 지점의 아펠라시옹")}</h3>
            <ul className="chips-list">
              {stacked.map(entry => (
                <li key={entry.id}>
                  {entry.id === e.id
                    ? <span className="mini-chip">{text(entry.name)}</span>
                    : <button className="mini-chip" onClick={() => onPick("bx", entry.id)}>{text(entry.name)}</button>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {source && (
        <section className="place-sec">
          <h3>{translate("출처")}</h3>
          {rules && <p>{translate(rules.summary)}</p>}
          <a href={source} target="_blank" rel="noopener noreferrer">{rules ? translate("공식 자료") : "INAO"}</a>
        </section>
      )}
      {text(chs.length > 0 && (
        <section className="place-sec">
          <h3>{translate("등급 샤토 ")}{text(chs.length)}</h3>
          <ul className="chips-list">
            {text(chs.map((c) => (
              <li key={c.id}>
                <button className="mini-chip" onClick={() => onPick("chateau", c.id)}>
                  <span className="dot" style={{ background: chateauColor(c.class, c.tier) }} />
                  {text(c.name.replace(/^Château /, ""))}
                </button>
              </li>
            )))}
          </ul>
        </section>
      ))}
      {text(wines)}
    </PanelShell>
  );
}
