import { placeName } from "../champagneGuide";
import {ORIGIN_CATALOG} from "../origins";
import { ItemActions } from "./Library";
import { nameAlias, text, translate, useLocale } from "../locale";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { api, type ClimatDetail, type Entry, type Grade, type HistoryEvent, type Place, type PlaceWines, type Producer, type Source, type TourStop, type VillageCard, type WineDetail, type WineRef, type WineView } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { businessHref } from "../brand";
import { COLOUR_DOT, COLOUR_KO, fieldPlaces, KIND_KO, PRODUCER_COLOR, ROLE_KO, winePlaces, wineTags } from "../wines";
import { Close, PanelShell } from "./ExtraPanel";

export const DOMAINE_COLOR = PRODUCER_COLOR;

/** Reliability of a set of sources: the best one decides. */
function reliability(sources: Source[]): { label: string; cls: string } {
  if (sources.some((s) => s.type === "official")) return { label: "공식 자료", cls: "ok" };
  if (sources.some((s) => s.type === "domaine")) return { label: "도멘 공식", cls: "ok" };
  return { label: "2차 자료", cls: "w2" };
}

function WineTrust({ wines }: { wines: { source_type?: string }[] }) {
  useLocale();
  if (!wines.length) return null;
  const secondary = wines.some((w) => w.source_type === "secondary");
  return <span className={`trust ${secondary ? "w2" : "ok"}`}>{text(secondary ? "2차 자료 포함" : "공식 자료")}</span>;
}

export function TrustTag({ sources, label }: { sources?: Source[]; label?: string }) {
  useLocale();
  const r = label ? { label, cls: "ok" } : reliability(sources ?? []);
  return <span className={`trust ${r.cls}`}>{text(r.label)}</span>;
}

function sourceLabel(url: string) {
  if (url === "https://api-features.ign.es/collections/administrativeunit") {
    return "Obra derivada de Unidades Administrativas 2026 CC-BY 4.0 IGN España";
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function SourceLinks({ sources }: { sources: (Source | string)[] }) {
  useLocale();
  if (!sources.length) return null;
  return (
    <p className="sources">{translate(" 출처:")}{text(" ")}
      {text(sources.map((s, i) => {
        const url = typeof s === "string" ? s : s.url;
        return (
          <span key={url + i}>
            {text(i > 0 && " · ")}
            <a href={url} target="_blank" rel="noreferrer noopener">
              {text(sourceLabel(url))}
            </a>
          </span>
        );
      }))}
    </p>
  );
}

/** Climat panel sections from the hand-made content: name origin, owners, wines. */
export function ClimatContent({ detail, onPickProducer, onPickWine }: { detail: ClimatDetail | null; onPickProducer: (id: string) => void; onPickWine: (id: string) => void }) {
  useLocale();
  if (!detail) return null;
  const { etymology: ety, owners: o } = detail;
  const wines = detail.wines ?? [];
  return (
    <>
      {text(ety && (
        <section className="place-sec">
          <h3>{translate(" 이름 유래 ")}<TrustTag sources={ety.sources} />
          </h3>
          <p className="story">{text(ety.text_ko)}</p>
          <SourceLinks sources={ety.sources} />
        </section>
      ))}
      {text(o && (
        <section className="place-sec">
          <h3>{translate(" 소유 ")}<TrustTag sources={o.sources} />
          </h3>
          <dl className="facts">
            <dt>{translate("모노폴")}</dt>
            <dd>{text(o.monopole == null ? "확인 안 됨" : o.monopole ? `예${o.owner ? ` · ${o.owner}` : ""}` : "아님")}</dd>
            {text(!o.monopole && (
              <>
                <dt>{translate("소유자 수")}</dt>
                <dd>{text(o.owners_count != null ? <>{translate("약 ")}{text(o.owners_count)}{translate("명 ")}<span className="muted">{translate("(자료·연도마다 다름)")}</span></> : <span className="muted">{translate("찾지 못함")}</span>)}</dd>
              </>
            ))}
          </dl>
          <SourceLinks sources={o.sources} />
        </section>
      ))}
      {text(wines.length > 0 && (
        <section className="place-sec">
          <h3>{translate(" 이 밭의 뀌베 ")}{text(wines.length)} <WineTrust wines={wines} />
          </h3>
          <WineList wines={wines} lead="producer" onPickWine={onPickWine} onPickProducer={onPickProducer} />
          <p className="note">{translate("출처를 확인해 등록한 뀌베 목록입니다. 이 밭의 전체 생산자 목록이 아닙니다.")}</p>
        </section>
      ))}
    </>
  );
}

const viaNote = (w: WineRef) => (w.via === "vineyard" ? "이 밭 포도 사용" : "");

function ClassificationLink({ classification }: Pick<WineView, "classification">) {
  if (!classification) return null;
  return <a className="link" href={classification.source_url} target="_blank" rel="noopener noreferrer">
    {classification.label} · {translate(`적용 빈티지: ${classification.vintages}`)}
  </a>;
}

/** Wines in a list. lead="producer": producer first (a place's wines,
 * where the names repeat); lead="wine": the wine first (a producer's). */
export function WineList({ wines, lead, onPickWine, onPickProducer }: { wines: WineRef[]; lead: "producer" | "wine"; onPickWine: (id: string) => void; onPickProducer?: (id: string) => void }) {
  useLocale();
  return (
    <ul className="cuvees">
      {text(wines.map((w) => {
        const wine = (
          <button className="link" onClick={() => onPickWine(w.id)}>
            <span className="dot" style={{ background: COLOUR_DOT[w.colour] }} title={translate(COLOUR_KO[w.colour])} />
            {text(w.name)}
          </button>
        );
        const tags = [w.role && ROLE_KO[w.role], viaNote(w)].filter(Boolean).join(" · ");
        return (
          <li key={w.id + (w.via ?? "")}>
            {text(lead === "producer" && onPickProducer ? (
              <>
                <button className="link" onClick={() => onPickProducer(w.producer)}>
                  {text(w.producer_name)}
                </button>
                <span className="muted">
                  <button className="link" onClick={() => onPickWine(w.id)}>
                    {text(w.name)}
                  </button>
                  {text(tags && ` · ${tags}`)}
                </span>
              </>
            ) : (
              <>
                {text(wine)}
                <span className="muted">{text(tags || COLOUR_KO[w.colour])}</span>
              </>
            ))}
          </li>
        );
      }))}
    </ul>
  );
}

/** The wines of a place (a château, a Bordeaux AOC), fetched by reference. */
export function PlaceWinesSection({ place, title, onPickWine, onPickProducer }: { place: string; title: string; onPickWine: (id: string) => void; onPickProducer?: (id: string) => void }) {
  useLocale();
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
        {text(title)} {text(pw.wines.length)} <WineTrust wines={pw.wines} />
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

export function VillagePanel({ entry, onPickId, onPickProducer, onZoom, storyEntry, ...shell }: Common & { entry: Entry; onPickId: (id: string) => void; onPickProducer: (id: string) => void; onZoom: () => void; storyEntry?: ReactNode }) {
  useLocale();
  const [v, setV] = useState<VillageCard | null>(null);
  useEffect(() => {
    setV(null);
    const ctl = new AbortController();
    api.village(entry.id, ctl.signal).then(setV).catch(() => {});
    return () => ctl.abort();
  }, [entry]);
  return (
    <PanelShell label={translate("마을 정보")} {...shell}>
      <header className="place-head">
        <h2>{text(entry.name)}</h2>
        {text(entry.ko && <p className="place-ko">{text(entry.ko)}</p>)}
        <div className="place-sub">
          <span className="badge" style={{ background: gradeColor.village, color: "#fff" }}>{translate(" 마을 ")}</span>
          <span className="muted">{translate("마을 AOC")}</span>
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="climat" id={entry.id} name={entry.name} />
      <div className="actions">
        <button className="action" onClick={onZoom}>
          <span className="action-icon" aria-hidden>
            ⌖
          </span>{translate(" 확대 ")}</button>
        <button className="action" onClick={() => onPickId(entry.id)}>
          <span className="action-icon" aria-hidden>
            ▦
          </span>{translate(" AOC 상세 ")}</button>
      </div>
      {storyEntry}
      {text(!v ? (
        <p className="muted" style={{ padding: 24 }}>{translate(" 불러오는 중… ")}</p>
      ) : (
        <>
          {text(v.style && (
            <section className="place-sec">
              <h3>{translate(" 마을 이야기 ")}<TrustTag sources={v.style.sources} />
              </h3>
              <p className="story">{text(v.style.text_ko)}</p>
              <SourceLinks sources={v.style.sources} />
            </section>
          ))}
          <section className="place-sec">
            <h3>{translate("이 마을의 밭")}</h3>
            <dl className="facts">
              <dt>{translate("그랑 크뤼")}</dt>
              <dd>{text(v.grands.length || "없음")}</dd>
              <dt>{translate("1er 크뤼")}</dt>
              <dd>{text(v.premiers || "없음")}</dd>
              <dt>{translate("리외디")}</dt>
              <dd>{text(v.lieux ? `${v.lieux} (마을 등급)` : "—")}</dd>
            </dl>
            {text(v.grands.length > 0 && (
              <ul className="chips-list">
                {text(v.grands.map((g) => (
                  <li key={g.id}>
                    <button className="mini-chip" onClick={() => onPickId(g.id)}>
                      <span className="dot" style={{ background: gradeColor[g.grade] }} />
                      {text(g.name)}
                    </button>
                  </li>
                )))}
              </ul>
            ))}
          </section>
          {text(v.elev_max > 0 && (
            <section className="place-sec">
              <h3>{translate("지형")}</h3>
              <dl className="facts">
                <dt>{translate("고도")}</dt>
                <dd>
                  {text(fmt(v.elev_min))}–{text(fmt(v.elev_max))} m
                </dd>
              </dl>
            </section>
          ))}
          {text(v.domaines.length > 0 && (
            <section className="place-sec">
              <h3>{translate(" 이 마을의 등록 도멘 ")}</h3>
              <ul className="kids">
                {text(v.domaines.map((d) => (
                  <li key={d.id}>
                    <button className="link" onClick={() => onPickProducer(d.id)}>
                      {text(d.name)}
                    </button>
                  </li>
                )))}
              </ul>
              <p className="note">{translate("등록된 도멘 중 이 마을에 셀러가 있는 곳입니다.")}</p>
            </section>
          ))}
        </>
      ))}
    </PanelShell>
  );
}

export function ProducerPanel({
  id,
  onPickWine,
  onPickProducer,
  onPickPlace,
  onHighlight,
  onZoom,
  ...shell
}: Common & { id: string; onPickWine: (id: string) => void; onPickProducer: (id: string) => void; onPickPlace: (p: Place) => void; onHighlight: (places: Place[], at?: [number, number]) => void; onZoom: (c: [number, number]) => void }) {
  const locale = useLocale();
  const [p, setP] = useState<Producer | null>(null);
  useEffect(() => {
    setP(null);
    const ctl = new AbortController();
    api.producer(id, ctl.signal).then(setP).catch(() => {});
    return () => ctl.abort();
  }, [id]);
  if (!p)
    return (
      <PanelShell label={translate("생산자 정보")} {...shell}>
        <p className="muted" style={{ padding: 24 }}>{translate(" 불러오는 중… ")}</p>
      </PanelShell>
    );
  const fields = fieldPlaces([...p.wines.flatMap(winePlaces), ...(p.vineyards ?? [])]);
  const kind = KIND_KO[p.kind];
  const alias = nameAlias(p.name, p.ko);
  return (
    <PanelShell label={`${kind} 정보`} {...shell}>
      <header className="place-head">
        <h2>{text(p.name)}</h2>
        {alias && <p className="place-alias">{alias}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: PRODUCER_COLOR, color: "#fff" }}>
            {text(kind)}
          </span>
          <span className="muted">{text(p.village)}{p.location_area && ` · ${p.location_area} DO`}</span>
          {p.registration && p.registration_source && <a className="link" href={p.registration_source}
            target="_blank" rel="noopener noreferrer" title={translate("등록 유형 출처")}>
            {p.registration} · {p.registration === "RM" ? "Récoltant Manipulant" : "Négociant Manipulant"}
          </a>}
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="producer" id={p.id} name={p.name} />
      <div className="actions">
        {text(p.lonlat && (
          <button className="action" onClick={() => onZoom(p.lonlat!)}>
            <span className="action-icon" aria-hidden>
              ⌖
            </span>{translate(" 생산자 위치 ")}</button>
        ))}
        {text(fields.length > 0 && (
          <button className="action" onClick={() => onHighlight(fields, p.lonlat ?? undefined)}>
            <span className="action-icon" aria-hidden>
              ▦
            </span>{translate(" 밭 모두 강조 ")}</button>
        ))}
        {text(p.site && <a className="action" href={p.site} target="_blank" rel="noreferrer noopener">
          <span className="action-icon" aria-hidden>
            ↗
          </span>{translate(" 공식 사이트 ")}</a>)}
      </div>
      {p.expert_pick && <section className="place-sec expert-pick">
        <h3>{p.expert_pick.title} · {translate("전문가 선정")}</h3>
        <a href={p.expert_pick.url} target="_blank" rel="noreferrer">{p.expert_pick.credit}</a>
      </section>}
      {!!p.vineyards?.length && <section className="place-sec">
        <h3>{translate("생산자가 소개한 포도밭")}</h3>
        <ul className="plain-list">{p.vineyards.map(place => <li key={place.id}><button className="link" onClick={() => onPickPlace(place)}>{place.name}</button></li>)}</ul>
      </section>}
      {p.profile && <section className="place-sec">
        <h3>{translate("생산자 이야기")} <TrustTag sources={p.profile.sources} /></h3>
        <p className="story">{text(p.profile.text_ko)}</p>
        <SourceLinks sources={p.profile.sources} />
      </section>}
      <section className="place-sec">
        <h3>{translate("위치")}</h3>
        {text(p.estate ? (
          <p className="story">
            <button className="link" onClick={() => onPickPlace(p.estate!)}>
              {text(p.estate.name)}
            </button>
          </p>
        ) : p.lonlat && p.expert_pick ? (
          <>
            <p className="note">{translate("전문가 지도에 표시된 생산자 위치입니다. 산지명은 지도상 위치를 나타내며 DO 인증이나 밭 소유를 뜻하지 않습니다.")}</p>
            <SourceLinks sources={p.sources.filter(url => url !== p.expert_pick?.url)} />
          </>
        ) : p.lonlat ? (
          <p className="story">
            {text(p.address)} <span className="muted">{translate(p.coord_src === "rvf-ban-housenumber" ? "· RVF에 공개된 생산자 주소를 BAN으로 확인한 위치입니다. 방문 가능 여부나 양조장 출입구를 보장하지 않습니다." : p.coord_src?.startsWith("ban") ? "· 공식 주소를 BAN으로 좌표 변환한 셀러 위치" : p.coord_src === "google-maps" ? "Google Maps에서 이름·주소를 대조한 생산자 대표 위치입니다. 소유자 GPS 실측점·밭·소유 경계가 아닙니다." : p.coord_src === "official-directory" ? "공식 자료로 확인한 생산자 대표 위치입니다. 실제 출입구·밭·소유 경계는 확인하지 않았습니다." : p.coord_src === "napa-county" ? "나파 카운티의 와이너리 등록 위치입니다. 방문 장소·밭·소유 경계를 보장하지 않습니다." : "생산자·와이너리 대표 위치입니다. 밭이나 소유 경계가 아닙니다.")}{text(p.coord_src === "ban-street" ? " (번지 없이 거리 단위라 오차가 큼)" : "")}</span>
            {p.coord_evidence && /^https?:\/\/\S+$/.test(p.coord_evidence) && <> <a href={p.coord_evidence} target="_blank" rel="noopener noreferrer">{translate("좌표 출처")}</a></>}
            {p.coord_src === "osm" && <> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a> · <a href="/api/producers" target="_blank" rel="noopener noreferrer">{translate("생산자 위치 데이터 내려받기")}</a></>}
          </p>
        ) : (
          <p className="muted">{translate("셀러 위치를 확인하지 못했습니다.")}</p>
        ))}
      </section>
      {p.wines.length > 0 ? (
        <section className="place-sec">
          <h3>{translate(p.wines.some(w=>w.record_kind==="brand") ? "등록 브랜드·와인" : " 뀌베 ")}{" "}{text(p.wines.length)} <WineTrust wines={p.wines} />
          </h3>
          <ul className="cuvees">
            {text(p.wines.map((w) => {
              const at = winePlaces(w);
              return (
                <li key={w.id}>
                  <button className="link" onClick={() => onPickWine(w.id)}>
                    <span className="dot" style={{ background: COLOUR_DOT[w.colour] }} title={translate(COLOUR_KO[w.colour])} />
                    {text(w.name)}
                  </button>
                  {w.classification ? <ClassificationLink classification={w.classification} /> :
                    <span className="muted">{text((w.vineyards?.length ?? 0) > 1 ? (w.vineyards!.every(p => p.kind === "commune") ? "확인된 원산 마을" : "여러 밭") : at.length ? placeGrade(at[at.length - 1]) : "장소 연결 없음")}</span>}
                </li>
              );
            }))}
          </ul>
          <SourceLinks sources={p.sources} />
        </section>
      ) : (
        !p.expert_pick && <ProducerOnward p={p} onPickPlace={onPickPlace} onPickProducer={onPickProducer} onZoom={onZoom} />
      )}
      <p className="business-cta"><a href={businessHref(locale)}>{translate("이 와이너리 또는 수입사 담당자이신가요? 자사 사이트에 3D 지도를 넣어보세요")}</a></p>
    </PanelShell>
  );
}

/** A producer without catalogued wines: what it lists with the BIVB, its
 * village AOC, its map position and neighbours with wines. */
export function ProducerOnward({ p, onPickPlace, onPickProducer, onZoom }: {
  p: Producer; onPickPlace: (p: Place) => void; onPickProducer: (id: string) => void; onZoom: (c: [number, number]) => void;
}) {
  useLocale();
  const villages = p.village_places ?? [], peers = p.peers ?? [];
  return (
    <>
      {p.produced && (
        <section className="place-sec" data-testid="produced">
          <h3>{translate("생산 아펠라시옹")} {text(p.produced.items.length)} <TrustTag sources={[{ url: p.produced.source_url, type: "official", accessed: p.produced.accessed }]} /></h3>
          <ul className="produced-list">
            {p.produced.items.map((it) => (
              <li key={it.label + it.colour}>
                <span>
                  <span className="dot" style={{ background: COLOUR_DOT[it.colour] }} title={translate(COLOUR_KO[it.colour])} />
                  {it.place ? <button className="link" onClick={() => onPickPlace(it.place!)}>{it.label}</button> : it.label}
                </span>
                {!it.place && <span className="muted">{translate("지도에 없는 명칭")}</span>}
              </li>
            ))}
          </ul>
          <p className="note">{translate("생산자가 부르고뉴 와인 협회(BIVB) 명부에 등록한 아펠라시옹과 색입니다. 개별 뀌베명, 빈티지, 현재 판매 여부, 밭 소유를 뜻하지 않습니다.")}</p>
          <SourceLinks sources={[p.produced.source_url]} />
        </section>
      )}
      <section className="place-sec" data-testid="producer-onward">
        <h3>{translate(" 뀌베 ")}</h3>
        <p className="muted">{translate("이 생산자의 개별 뀌베는 아직 등록하지 않았습니다. 셀러가 있는 마을과 같은 마을 생산자의 뀌베로 이어서 볼 수 있습니다.")}</p>
        {(villages.length > 0 || p.lonlat) && (
          <ul className="chips-list">
            {villages.map((v) => (
              <li key={v.id}>
                <button className="mini-chip" onClick={() => onPickPlace(v)}>
                  <span className="dot" style={{ background: gradeColor.village }} />
                  {v.name} · {translate("마을 AOC")}
                </button>
              </li>
            ))}
            {p.lonlat && (
              <li>
                <button className="mini-chip" onClick={() => onZoom(p.lonlat!)}>{translate("생산자 위치로 지도 이동")}</button>
              </li>
            )}
          </ul>
        )}
        {p.village_by_commune && <p className="note">{translate("셀러가 있는 코뮌에 밭이 걸쳐 있는 마을 AOC입니다. 생산자가 이 AOC를 만든다는 뜻은 아닙니다.")}</p>}
        {peers.length > 0 && (
          <>
            <h4>{translate("같은 마을의 뀌베 등록 생산자")}</h4>
            <ul className="kids">
              {peers.map((d) => (
                <li key={d.id}>
                  <button className="link" onClick={() => onPickProducer(d.id)}>{d.name}</button> <span className="muted">{text(d.wines)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <SourceLinks sources={p.sources} />
      </section>
    </>
  );
}

/** "그랑 크뤼", "리외디", "AOC" */
function placeGrade(p: Place): string {
  if (p.kind === "origin") return p.designation ?? "";
  if (p.kind === "vineyard") return "포도밭 구역";
  if (p.kind === "commune") return "확인된 원산 마을";
  if (p.kind === "lieudit" || p.kind === "champagne-lieu") return "리외디";
  if (p.kind === "climat") return gradeLabel[p.grade as Grade] ?? "";
  if (p.kind === "chateau") return "샤토";
  return "AOC";
}

function PlaceLink({ p, onPickPlace }: { p: Place; onPickPlace: (p: Place) => void }) {
  useLocale();
  const color = p.kind === "climat" || p.kind === "lieudit" ? (gradeColor[p.grade as Grade] ?? "#999") : PRODUCER_COLOR;
  return (
    <button className="link" onClick={() => onPickPlace(p)}>
      <span className="dot" style={{ background: color }} />
      {text(p.kind === "champagne-lieu" ? placeName(p.name) : p.name)}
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
  useLocale();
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
      <PanelShell label={translate("와인 정보")} {...shell}>
        <p className="muted" style={{ padding: 24 }}>{translate(" 불러오는 중… ")}</p>
      </PanelShell>
    );
  const { wine: w, producer: p } = d;
  const alias = nameAlias(w.name, w.ko);
  const places = winePlaces(w);
  const blend = (w.vineyards?.length ?? 0) > 1;
  const communeOrigins = !!w.vineyards?.length && w.vineyards.every(place => place.kind === "commune");
  const others = d.same_place.filter((x) => x.wines.length > 0);
  return (
    <PanelShell label={translate("와인 정보")} {...shell}>
      <header className="place-head">
        <h2>{text(w.name)}</h2>
        {alias && <p className="place-alias">{alias}</p>}
        <div className="place-sub">
          <span className="badge" style={{ background: COLOUR_DOT[w.colour], color: "#fff" }}>
            {text(wineTags(w))}
          </span>
          {text(w.monopole && <span className="muted">{translate("모노폴")}</span>)}
          <ClassificationLink classification={w.classification} />
        </div>
        <Close onClose={shell.onClose} />
      </header>
      <ItemActions kind="wine" id={w.id} name={w.name} />
      <section className="place-sec">
        <h3>{translate(" 생산자 ")}<WineTrust wines={[w]} />
        </h3>
        <p className="story">
          <button className="link" onClick={() => onPickProducer(p.id)}>
            {text(p.name)}
          </button>{text(" ")}
          <span className="muted">
            {text(KIND_KO[p.kind])} · {text(p.village)}
          </span>
        </p>
      </section>
      <section className="place-sec">
        <h3>{translate("어디서 나오나")}</h3>
        {text(places.length ? (
          <dl className="facts">
            {text(w.appellation && (
              <>
                <dt>{text(w.appellation.kind === "origin" ? "원산지 분류" : w.appellation.kind === "climat" && (w.appellation.grade === "grand" || w.appellation.grade === "premier") ? "밭 (AOC)" : "AOC")}</dt>
                <dd>
                  <PlaceLink p={w.appellation} onPickPlace={onPickPlace} /> <span className="muted">{text(placeGrade(w.appellation))}</span>
                </dd>
              </>
            ))}
            {text(places
              .filter((x) => x.ref !== w.appellation?.ref)
              .map((x, i) => (
                <Fragment key={x.ref}>
                  <dt>{text(i === 0 ? (communeOrigins ? "확인된 원산 마을" : x.kind === "champagne-lieu" ? "포도가 나온 밭" : blend ? "섞은 밭" : "밭") : "")}</dt>
                  <dd>
                    <PlaceLink p={x} onPickPlace={onPickPlace} /> <span className="muted">{text(placeGrade(x))}</span>
                  </dd>
                </Fragment>
              )))}
            {text(p.estate && (
              <>
                <dt>{translate("샤토")}</dt>
                <dd>
                  <PlaceLink p={p.estate} onPickPlace={onPickPlace} />
                </dd>
              </>
            ))}
          </dl>
        ) : (
          <p className="muted">{translate("출처로 확인한 밭·AOC가 아직 연결되지 않았습니다.")}</p>
        ))}
        {w.geographical_units && w.geographical_units.length > 0 && <p>{translate("지리 구분")} · {w.geographical_units.map(id => {const u=ORIGIN_CATALOG.units.find(u=>u.id===id)!;return <button key={id} className="link" onClick={()=>onPickPlace({ref:`origin-unit:${id}`,id,kind:"origin-unit",name:u.name,region:p.region,bbox:u.boundary?.bbox})}>{u.name} </button>;})}</p>}
        {w.wine_terms && w.wine_terms.length > 0 && <p>{translate("와인별 규정")} · {w.wine_terms.join(" · ")}</p>}
        {text(w.note && <p className="note">{text(w.note)}</p>)}
        {text(communeOrigins && <p className="note">{translate("출처에서 확인된 원산 마을입니다. 전체 산지나 개별 필지의 소유권을 뜻하지 않습니다.")}</p>)}
        {w.record_kind === "brand" && <p className="note">{translate("공식 등록 브랜드")}</p>}
        {text(blend && !communeOrigins && <p className="note">{translate(`밭 ${w.vineyards!.length}곳의 포도를 섞은 뀌베입니다.`)}</p>)}
      </section>
      {text(w.grapes && w.grapes.length > 0 && (
        <section className="place-sec">
          <h3>{translate("품종")}</h3>
          <p className="story">{text(w.grapes.join(", "))}</p>
          <p className="note">{translate("출처에서 확인된 품종입니다. 출시분에 따라 구성과 비율이 달라질 수 있습니다.")}</p>
        </section>
      ))}
      {text(d.siblings.length > 0 && (
        <section className="place-sec">
          <h3>
            {text(p.name)}{translate("의 다른 뀌베 ")}{text(d.siblings.length)}
          </h3>
          <WineList wines={d.siblings} lead="wine" onPickWine={onPickWine} />
        </section>
      ))}
      {text(others.map((x) => (
        <section className="place-sec" key={x.place.ref}>
          <h3>
            {text(x.place.name)}{translate("의 다른 생산자 뀌베 ")}{text(x.wines.length)}
          </h3>
          <WineList wines={x.wines} lead="producer" onPickWine={onPickWine} onPickProducer={onPickProducer} />
        </section>
      )))}
      {text(w.source_url && <SourceLinks sources={[w.source_url]} />)}
    </PanelShell>
  );
}

/** Bottom card stepping through the grand cru tour. */
export function TourCard({ stops, index, onStep, onOpen, onClose }: { stops: TourStop[]; index: number; onStep: (i: number) => void; onOpen: (id: string) => void; onClose: () => void }) {
  const locale = useLocale();
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => (index + 1 < stops.length ? onStep(index + 1) : setAuto(false)), 6000);
    return () => window.clearTimeout(t);
  }, [auto, index, stops.length, onStep]);
  const s = stops[index];
  if (!s) return null;
  const regional = "look_at" in s;
  return (
    <section className="story-card tour-card" aria-label={translate(regional ? "전문가 투어" : "그랑 크뤼 투어")}>
      <div className="story-hd">
        <span>{translate(regional ? "전문가 투어" : "그랑 크뤼 투어 · 코트 드 뉘 북→남")}</span>
        <Close onClose={onClose} />
      </div>
      <h4>
        {text(index + 1)} / {text(stops.length)} · {regional ? s.title[locale] : text(s.name)}
      </h4>
      <p className="story">{regional ? s.text[locale] : text(s.text_ko)}</p>
      {regional && <p className="sources"><a href={s.sources[0].url} target="_blank" rel="noreferrer">{s.credit}</a></p>}
      <SourceLinks sources={regional ? s.sources.slice(1) : s.sources} />
      <div className="story-nav">
        <button onClick={() => onStep(index - 1)} disabled={index === 0}>{translate(" ← 이전 ")}</button>
        <button onClick={() => onStep(index + 1)} disabled={index + 1 >= stops.length}>{translate(" 다음 → ")}</button>
        {!regional && <button onClick={() => onOpen(s.climat_id)}>{translate("자세히")}</button>}
        <button onClick={() => setAuto(!auto)} aria-pressed={auto}>
          {text(auto ? "⏸ 멈춤" : "▶ 자동")}
        </button>
      </div>
      <div className="tour-dots" aria-hidden>
        {text(stops.map((x, i) => (
          <i key={"look_at" in x ? i : x.climat_id} className={i <= index ? "on" : ""} />
        )))}
      </div>
    </section>
  );
}

/** Bottom timeline of sourced history events. */
export function HistoryBar({ events, index, onStep, onClose }: { events: HistoryEvent[]; index: number; onStep: (i: number) => void; onClose: () => void }) {
  useLocale();
  const ev = events[index];
  if (!ev) return null;
  // evenly spaced: close years (1855, 1875) would overlap on a year scale
  const pos = (i: number) => (events.length > 1 ? 4 + (i / (events.length - 1)) * 92 : 50);
  return (
    <section className="story-card history-card" aria-label={translate("역사")}>
      <div className="story-hd">
        <span>{translate("역사 · 사건을 누르면 해당 장소로 이동")}</span>
        <Close onClose={onClose} />
      </div>
      <h4>
        {text(ev.year_label || ev.year)} · {text(ev.title_ko)} <TrustTag sources={ev.sources} />
      </h4>
      <p className="story">{text(ev.text_ko)}</p>
      <SourceLinks sources={ev.sources} />
      <div className="timeline">
        <span className="tl-line" />
        {text(events.map((e, i) => (
          <button
            key={e.year + e.title_ko}
            className={`tl-pt${i === index ? " on" : ""}`}
            style={{ left: `${pos(i)}%` }}
            onClick={() => onStep(i)}
            aria-label={`${translate(e.year_label || String(e.year))} ${translate(e.title_ko)}`}
            title={`${translate(e.year_label || String(e.year))} ${translate(e.title_ko)}`}
          />
        )))}
      </div>
      <div className="tl-years">
        {text(events.map((e, i) => (
          <span key={e.year + e.title_ko} style={{ left: `${pos(i)}%` }} className={i === index ? "on" : ""}>
            {text(e.year)}
          </span>
        )))}
      </div>
    </section>
  );
}
