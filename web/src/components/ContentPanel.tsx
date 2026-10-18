import { Fragment, useEffect, useState } from "react";
import { api, type ClimatDetail, type Entry, type Grade, type HistoryEvent, type Place, type PlaceWines, type Producer, type Source, type TourStop, type VillageCard, type WineDetail, type WineRef } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { COLOUR_DOT, COLOUR_KO, fieldPlaces, KIND_KO, PRODUCER_COLOR, ROLE_KO, winePlaces, wineTags } from "../wines";
import { Close, PanelShell } from "./ExtraPanel";

export const DOMAINE_COLOR = PRODUCER_COLOR;

/** Reliability of a set of sources: the best one decides. */
function reliability(sources: Source[]): { label: string; cls: string } {
  if (sources.some((s) => s.type === "official")) return { label: "공식 자료", cls: "ok" };
  if (sources.some((s) => s.type === "domaine")) return { label: "도멘 공식", cls: "ok" };
  return { label: "2차 자료", cls: "w2" };
}

export function TrustTag({ sources, label }: { sources?: Source[]; label?: string }) {
  const r = label ? { label, cls: "ok" } : reliability(sources ?? []);
  return <span className={`trust ${r.cls}`}>{r.label}</span>;
}

function host(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function SourceLinks({ sources }: { sources: (Source | string)[] }) {
  if (!sources.length) return null;
  return (
    <p className="sources">
      출처:{" "}
      {sources.map((s, i) => {
        const url = typeof s === "string" ? s : s.url;
        return (
          <span key={url + i}>
            {i > 0 && " · "}
            <a href={url} target="_blank" rel="noreferrer noopener">
              {host(url)}
            </a>
          </span>
        );
      })}
    </p>
  );
}

/** Climat panel sections from the hand-made content: name origin, owners, wines. */
export function ClimatContent({ detail, onPickProducer, onPickWine }: { detail: ClimatDetail | null; onPickProducer: (id: string) => void; onPickWine: (id: string) => void }) {
  if (!detail) return null;
  const { etymology: ety, owners: o } = detail;
  const wines = detail.wines ?? [];
  return (
    <>
      {ety && (
        <section className="place-sec">
          <h3>
            이름 유래 <TrustTag sources={ety.sources} />
          </h3>
          <p className="story">{ety.text_ko}</p>
          <SourceLinks sources={ety.sources} />
        </section>
      )}
      {o && (
        <section className="place-sec">
          <h3>
            소유 <TrustTag sources={o.sources} />
          </h3>
          <dl className="facts">
            <dt>모노폴</dt>
            <dd>{o.monopole == null ? "확인 안 됨" : o.monopole ? `예${o.owner ? ` · ${o.owner}` : ""}` : "아님"}</dd>
            {!o.monopole && (
              <>
                <dt>소유자 수</dt>
                <dd>{o.owners_count != null ? <>약 {o.owners_count}명 <span className="muted">(자료·연도마다 다름)</span></> : <span className="muted">찾지 못함</span>}</dd>
              </>
            )}
          </dl>
          <SourceLinks sources={o.sources} />
        </section>
      )}
      {wines.length > 0 && (
        <section className="place-sec">
          <h3>
            이 밭의 뀌베 {wines.length} <TrustTag label="생산자 공식" />
          </h3>
          <WineList wines={wines} lead="producer" onPickWine={onPickWine} onPickProducer={onPickProducer} />
          <p className="note">등록된 생산자의 공식 뀌베 목록 기준입니다. 이 밭의 전체 생산자 목록이 아닙니다.</p>
        </section>
      )}
    </>
  );
}

const viaNote = (w: WineRef) => (w.via === "vineyard" ? "이 밭 포도 사용" : "");

/** Wines in a list. lead="producer": producer first (a place's wines,
 * where the names repeat); lead="wine": the wine first (a producer's). */
export function WineList({ wines, lead, onPickWine, onPickProducer }: { wines: WineRef[]; lead: "producer" | "wine"; onPickWine: (id: string) => void; onPickProducer?: (id: string) => void }) {
  return (
    <ul className="cuvees">
      {wines.map((w) => {
        const wine = (
          <button className="link" onClick={() => onPickWine(w.id)}>
            <span className="dot" style={{ background: COLOUR_DOT[w.colour] }} title={COLOUR_KO[w.colour]} />
            {w.name}
          </button>
        );
        const tags = [w.role && ROLE_KO[w.role], viaNote(w)].filter(Boolean).join(" · ");
        return (
          <li key={w.id + (w.via ?? "")}>
            {lead === "producer" && onPickProducer ? (
              <>
                <button className="link" onClick={() => onPickProducer(w.producer)}>
                  {w.producer_name}
                </button>
                <span className="muted">
                  <button className="link" onClick={() => onPickWine(w.id)}>
                    {w.name}
                  </button>
                  {tags && ` · ${tags}`}
                </span>
              </>
            ) : (
              <>
                {wine}
                <span className="muted">{tags || COLOUR_KO[w.colour]}</span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The wines of a place (a château, a Bordeaux AOC), fetched by reference. */
export function PlaceWinesSection({ place, title, onPickWine, onPickProducer }: { place: string; title: string; onPickWine: (id: string) => void; onPickProducer?: (id: string) => void }) {
  const [pw, setPw] = useState<PlaceWines | null>(null);
  useEffect(() => {
    setPw(null);
    const ctl = new AbortController();
    api.wines(place, ctl.signal).then(setPw).catch(() => {});
    return () => ctl.abort();
  }, [place]);
  if (!pw?.wines.length) return null;
  const own = pw.wines.every((w) => w.via === "estate");
  return (
    <section className="place-sec">
      <h3>
        {title} {pw.wines.length} <TrustTag label="생산자 공식" />
      </h3>
      <WineList wines={pw.wines} lead={own ? "wine" : "producer"} onPickWine={onPickWine} onPickProducer={onPickProducer} />
    </section>
  );
}

interface Common {
  collapsed: boolean;
  onClose: () => void;
  onToggle: () => void;
}

const fmt = (v: number) => v.toLocaleString("ko-KR", { maximumFractionDigits: 0 });

export function VillagePanel({ entry, onPickId, onPickProducer, onZoom, ...shell }: Common & { entry: Entry; onPickId: (id: string) => void; onPickProducer: (id: string) => void; onZoom: () => void }) {
  const [v, setV] = useState<VillageCard | null>(null);
  useEffect(() => {
    setV(null);
    const ctl = new AbortController();
    api.village(entry.id, ctl.signal).then(setV).catch(() => {});
    return () => ctl.abort();
  }, [entry]);
  return (
    <PanelShell label="마을 정보" {...shell}>
      <header className="place-head">
        <h2>{entry.name}</h2>
        {entry.ko && <p className="place-ko">{entry.ko}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: gradeColor.village, color: "#fff" }}>
            마을
          </span>
          <span className="muted">마을 AOC</span>
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <div className="actions">
        <button className="action" onClick={onZoom}>
          <span className="action-icon" aria-hidden>
            ⌖
          </span>
          확대
        </button>
        <button className="action" onClick={() => onPickId(entry.id)}>
          <span className="action-icon" aria-hidden>
            ▦
          </span>
          AOC 상세
        </button>
      </div>
      {!v ? (
        <p className="muted" style={{ padding: 24 }}>
          불러오는 중…
        </p>
      ) : (
        <>
          {v.style && (
            <section className="place-sec">
              <h3>
                마을 이야기 <TrustTag sources={v.style.sources} />
              </h3>
              <p className="story">{v.style.text_ko}</p>
              <SourceLinks sources={v.style.sources} />
            </section>
          )}
          <section className="place-sec">
            <h3>이 마을의 밭</h3>
            <dl className="facts">
              <dt>그랑 크뤼</dt>
              <dd>{v.grands.length || "없음"}</dd>
              <dt>1er 크뤼</dt>
              <dd>{v.premiers || "없음"}</dd>
              <dt>리외디</dt>
              <dd>{v.lieux ? `${v.lieux} (마을 등급)` : "—"}</dd>
            </dl>
            {v.grands.length > 0 && (
              <ul className="chips-list">
                {v.grands.map((g) => (
                  <li key={g.id}>
                    <button className="mini-chip" onClick={() => onPickId(g.id)}>
                      <span className="dot" style={{ background: gradeColor[g.grade] }} />
                      {g.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {v.elev_max > 0 && (
            <section className="place-sec">
              <h3>지형</h3>
              <dl className="facts">
                <dt>고도</dt>
                <dd>
                  {fmt(v.elev_min)}–{fmt(v.elev_max)} m
                </dd>
              </dl>
            </section>
          )}
          {v.domaines.length > 0 && (
            <section className="place-sec">
              <h3>
                이 마을의 도멘 <TrustTag label="도멘 공식" />
              </h3>
              <ul className="kids">
                {v.domaines.map((d) => (
                  <li key={d.id}>
                    <button className="link" onClick={() => onPickProducer(d.id)}>
                      {d.name}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="note">등록된 도멘 중 이 마을에 셀러가 있는 곳입니다.</p>
            </section>
          )}
        </>
      )}
    </PanelShell>
  );
}

export function ProducerPanel({
  id,
  onPickWine,
  onPickPlace,
  onHighlight,
  onZoom,
  ...shell
}: Common & { id: string; onPickWine: (id: string) => void; onPickPlace: (p: Place) => void; onHighlight: (places: Place[], at?: [number, number]) => void; onZoom: (c: [number, number]) => void }) {
  const [p, setP] = useState<Producer | null>(null);
  useEffect(() => {
    setP(null);
    const ctl = new AbortController();
    api.producer(id, ctl.signal).then(setP).catch(() => {});
    return () => ctl.abort();
  }, [id]);
  if (!p)
    return (
      <PanelShell label="생산자 정보" {...shell}>
        <p className="muted" style={{ padding: 24 }}>
          불러오는 중…
        </p>
      </PanelShell>
    );
  const fields = fieldPlaces(p.wines.flatMap(winePlaces));
  const kind = KIND_KO[p.kind];
  return (
    <PanelShell label={`${kind} 정보`} {...shell}>
      <header className="place-head">
        <h2>{p.name}</h2>
        {p.ko && <p className="place-ko">{p.ko}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: PRODUCER_COLOR, color: "#fff" }}>
            {kind}
          </span>
          <span className="muted">{p.village}</span>
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <div className="actions">
        {p.lonlat && (
          <button className="action" onClick={() => onZoom(p.lonlat!)}>
            <span className="action-icon" aria-hidden>
              ⌖
            </span>
            셀러 위치
          </button>
        )}
        {fields.length > 0 && (
          <button className="action" onClick={() => onHighlight(fields, p.lonlat ?? undefined)}>
            <span className="action-icon" aria-hidden>
              ▦
            </span>
            밭 모두 강조
          </button>
        )}
        <a className="action" href={p.site} target="_blank" rel="noreferrer noopener">
          <span className="action-icon" aria-hidden>
            ↗
          </span>
          공식 사이트
        </a>
      </div>
      <section className="place-sec">
        <h3>위치</h3>
        {p.estate ? (
          <p className="story">
            <button className="link" onClick={() => onPickPlace(p.estate!)}>
              {p.estate.name}
            </button>
          </p>
        ) : p.lonlat ? (
          <p className="story">
            {p.address} <span className="muted">· 공식 주소를 BAN으로 좌표 변환한 셀러 위치{p.coord_src === "ban-street" ? " (번지 없이 거리 단위라 오차가 큼)" : ""}</span>
          </p>
        ) : (
          <p className="muted">셀러 위치를 확인하지 못했습니다.</p>
        )}
      </section>
      <section className="place-sec">
        <h3>
          뀌베 {p.wines.length} <TrustTag label="생산자 공식" />
        </h3>
        <ul className="cuvees">
          {p.wines.map((w) => {
            const at = winePlaces(w);
            return (
              <li key={w.id}>
                <button className="link" onClick={() => onPickWine(w.id)}>
                  <span className="dot" style={{ background: COLOUR_DOT[w.colour] }} title={COLOUR_KO[w.colour]} />
                  {w.name}
                </button>
                <span className="muted">{(w.vineyards?.length ?? 0) > 1 ? "여러 밭" : at.length ? placeGrade(at[at.length - 1]) : "장소 연결 없음"}</span>
              </li>
            );
          })}
        </ul>
        <SourceLinks sources={p.sources} />
      </section>
    </PanelShell>
  );
}

/** "그랑 크뤼", "리외디", "AOC" */
function placeGrade(p: Place): string {
  if (p.kind === "lieudit") return "리외디";
  if (p.kind === "climat") return gradeLabel[p.grade as Grade] ?? "";
  if (p.kind === "chateau") return "샤토";
  return "AOC";
}

function PlaceLink({ p, onPickPlace }: { p: Place; onPickPlace: (p: Place) => void }) {
  const color = p.kind === "climat" || p.kind === "lieudit" ? (gradeColor[p.grade as Grade] ?? "#999") : PRODUCER_COLOR;
  return (
    <button className="link" onClick={() => onPickPlace(p)}>
      <span className="dot" style={{ background: color }} />
      {p.name}
    </button>
  );
}

/** One wine: its producer, where it comes from, the producer's other wines
 * and the other producers' wines from the same places. */
export function WinePanel({
  id,
  onPickWine,
  onPickProducer,
  onPickPlace,
  onLoaded,
  ...shell
}: Common & { id: string; onPickWine: (id: string) => void; onPickProducer: (id: string) => void; onPickPlace: (p: Place) => void; onLoaded: (d: WineDetail) => void }) {
  const [d, setD] = useState<WineDetail | null>(null);
  useEffect(() => {
    setD(null);
    const ctl = new AbortController();
    api
      .wine(id, ctl.signal)
      .then((x) => {
        setD(x);
        onLoaded(x);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [id, onLoaded]);
  if (!d)
    return (
      <PanelShell label="뀌베 정보" {...shell}>
        <p className="muted" style={{ padding: 24 }}>
          불러오는 중…
        </p>
      </PanelShell>
    );
  const { wine: w, producer: p } = d;
  const places = winePlaces(w);
  const blend = (w.vineyards?.length ?? 0) > 1;
  const others = d.same_place.filter((x) => x.wines.length > 0);
  return (
    <PanelShell label="뀌베 정보" {...shell}>
      <header className="place-head">
        <h2>{w.name}</h2>
        {w.ko && <p className="place-ko">{w.ko}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: COLOUR_DOT[w.colour], color: "#fff" }}>
            {wineTags(w)}
          </span>
          {w.monopole && <span className="muted">모노폴</span>}
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <section className="place-sec">
        <h3>
          생산자 <TrustTag label="생산자 공식" />
        </h3>
        <p className="story">
          <button className="link" onClick={() => onPickProducer(p.id)}>
            {p.name}
          </button>{" "}
          <span className="muted">
            {KIND_KO[p.kind]} · {p.village}
          </span>
        </p>
      </section>
      <section className="place-sec">
        <h3>어디서 나오나</h3>
        {places.length ? (
          <dl className="facts">
            {w.appellation && (
              <>
                <dt>{w.appellation.kind === "climat" && (w.appellation.grade === "grand" || w.appellation.grade === "premier") ? "밭 (AOC)" : "AOC"}</dt>
                <dd>
                  <PlaceLink p={w.appellation} onPickPlace={onPickPlace} /> <span className="muted">{placeGrade(w.appellation)}</span>
                </dd>
              </>
            )}
            {places
              .filter((x) => x.ref !== w.appellation?.ref)
              .map((x, i) => (
                <Fragment key={x.ref}>
                  <dt>{i === 0 ? (blend ? "섞은 밭" : "밭") : ""}</dt>
                  <dd>
                    <PlaceLink p={x} onPickPlace={onPickPlace} /> <span className="muted">{placeGrade(x)}</span>
                  </dd>
                </Fragment>
              ))}
            {p.estate && (
              <>
                <dt>샤토</dt>
                <dd>
                  <PlaceLink p={p.estate} onPickPlace={onPickPlace} />
                </dd>
              </>
            )}
          </dl>
        ) : (
          <p className="muted">공식 자료로 확인한 밭·AOC가 아직 연결되지 않았습니다.</p>
        )}
        {blend && <p className="note">밭 {w.vineyards!.length}곳의 포도를 섞은 뀌베입니다.</p>}
      </section>
      {w.grapes && w.grapes.length > 0 && (
        <section className="place-sec">
          <h3>품종</h3>
          <p className="story">{w.grapes.join(", ")}</p>
          <p className="note">생산자가 공개한 포도밭 식재 품종입니다. 해마다 블렌딩 비율은 다릅니다.</p>
        </section>
      )}
      {d.siblings.length > 0 && (
        <section className="place-sec">
          <h3>
            {p.name}의 다른 뀌베 {d.siblings.length}
          </h3>
          <WineList wines={d.siblings} lead="wine" onPickWine={onPickWine} />
        </section>
      )}
      {others.map((x) => (
        <section className="place-sec" key={x.place.ref}>
          <h3>
            {x.place.name}의 다른 생산자 뀌베 {x.wines.length}
          </h3>
          <WineList wines={x.wines} lead="producer" onPickWine={onPickWine} onPickProducer={onPickProducer} />
        </section>
      ))}
      {w.source_url && <SourceLinks sources={[w.source_url]} />}
    </PanelShell>
  );
}

/** Bottom card stepping through the grand cru tour. */
export function TourCard({ stops, index, onStep, onOpen, onClose }: { stops: TourStop[]; index: number; onStep: (i: number) => void; onOpen: (id: string) => void; onClose: () => void }) {
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => (index + 1 < stops.length ? onStep(index + 1) : setAuto(false)), 6000);
    return () => window.clearTimeout(t);
  }, [auto, index, stops.length, onStep]);
  const s = stops[index];
  if (!s) return null;
  return (
    <section className="story-card tour-card" aria-label="그랑 크뤼 투어">
      <div className="story-hd">
        <span>그랑 크뤼 투어 · 코트 드 뉘 북→남</span>
        <Close onClose={onClose} />
      </div>
      <h4>
        {index + 1} / {stops.length} · {s.name}
      </h4>
      <p className="story">{s.text_ko}</p>
      <SourceLinks sources={s.sources} />
      <div className="story-nav">
        <button onClick={() => onStep(index - 1)} disabled={index === 0}>
          ← 이전
        </button>
        <button onClick={() => onStep(index + 1)} disabled={index + 1 >= stops.length}>
          다음 →
        </button>
        <button onClick={() => onOpen(s.climat_id)}>자세히</button>
        <button onClick={() => setAuto(!auto)} aria-pressed={auto}>
          {auto ? "⏸ 멈춤" : "▶ 자동"}
        </button>
      </div>
      <div className="tour-dots" aria-hidden>
        {stops.map((x, i) => (
          <i key={x.climat_id} className={i <= index ? "on" : ""} />
        ))}
      </div>
    </section>
  );
}

/** Bottom timeline of sourced history events. */
export function HistoryBar({ events, index, onStep, onClose }: { events: HistoryEvent[]; index: number; onStep: (i: number) => void; onClose: () => void }) {
  const ev = events[index];
  if (!ev) return null;
  // evenly spaced: close years (1855, 1875) would overlap on a year scale
  const pos = (i: number) => (events.length > 1 ? 4 + (i / (events.length - 1)) * 92 : 50);
  return (
    <section className="story-card history-card" aria-label="역사">
      <div className="story-hd">
        <span>역사 · 사건을 누르면 해당 장소로 이동</span>
        <Close onClose={onClose} />
      </div>
      <h4>
        {ev.year_label || ev.year} · {ev.title_ko} <TrustTag sources={ev.sources} />
      </h4>
      <p className="story">{ev.text_ko}</p>
      <SourceLinks sources={ev.sources} />
      <div className="timeline">
        <span className="tl-line" />
        {events.map((e, i) => (
          <button
            key={e.year + e.title_ko}
            className={`tl-pt${i === index ? " on" : ""}`}
            style={{ left: `${pos(i)}%` }}
            onClick={() => onStep(i)}
            aria-label={`${e.year_label || e.year} ${e.title_ko}`}
            title={`${e.year_label || e.year} ${e.title_ko}`}
          />
        ))}
      </div>
      <div className="tl-years">
        {events.map((e, i) => (
          <span key={e.year + e.title_ko} style={{ left: `${pos(i)}%` }} className={i === index ? "on" : ""}>
            {e.year}
          </span>
        ))}
      </div>
    </section>
  );
}
