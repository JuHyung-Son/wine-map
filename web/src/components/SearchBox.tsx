import { nameAlias, text, translate, useLocale } from "../locale";
import { RHONE_CATEGORIES } from "../rhone";
import { useEffect, useRef, useState } from "react";
import { track } from "../analytics";
import { api, type Grade, type LabelResult, type LabelRole, type SearchResult } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import { COLOUR_DOT, PRODUCER_COLOR } from "../wines";
import { REGIONS, type RegionId } from "../regions";

/** A place that is not a Burgundy climat: a lieu-dit, a Bordeaux
 * appellation or a château, with what to highlight. */
export interface ExtraPick {
  name: string;
  /** camera target; absent for a domaine without a known cellar */
  bbox?: [number, number, number, number];
  lieuxdits?: string[];
  bordeaux?: string[];
  rhone?: string[];
  france?: string[];
  priorat?: string[];
  ava?: string[];
  vineyard?: string[];
  point?: [number, number];
  /** also select this Burgundy climat (a village with its lieux-dits) */
  selectId?: string;
  /** open the panel of this feature */
  open?: { kind: NonNullable<SearchResult["type"]>; id: string };
  /** region to switch to, for producers and wines (their data says it) */
  region?: string;
}

interface Props {
  inputRef: React.RefObject<HTMLInputElement | null>;
  onSearchStart?: () => void;
  narrow: boolean;
  /** name of the current selection, shown in the box like a place search */
  current: string | null;
  onPickId: (id: string) => void;
  onPickExtra: (p: ExtraPick) => void;
  onMenu: () => void;
  onClear: () => void;
}

const ROLE: Record<LabelRole, string> = {
  village: "마을",
  grade: "등급",
  climat: "클리마",
  appellation: "AOC",
  lieudit: "리외디",
  chateau: "샤토",
  producer: "생산자",
  wine: "뀌베",
  term: "표기",
  year: "빈티지",
  unknown: "해석 못 함",
};

const BORDEAUX_COLOR = "#5b2a86";
const LIEUDIT_COLOR = "#8a6d3b";

const pointBox = ([lon, lat]: [number, number]): [number, number, number, number] => [lon - 0.006, lat - 0.004, lon + 0.006, lat + 0.004];

/** The map action of a non-climat search result, if it can be shown. */
function resultPick(r: SearchResult): ExtraPick | null {
  if (r.type === "origin" || r.type === "origin-unit") return {name:r.name, bbox:r.bbox, open:{kind:r.type, id:r.id}, region:r.region};
  if (r.type === "producer") {
    const c = r.bbox ? ([(r.bbox[0] + r.bbox[2]) / 2, (r.bbox[1] + r.bbox[3]) / 2] as [number, number]) : undefined;
    return { name: r.name, bbox: r.bbox, point: c, open: { kind: "producer", id: r.id }, region: r.region };
  }
  // the wine panel outlines its places and frames them once loaded
  if (r.type === "wine") return { name: r.name, open: { kind: "wine", id: r.id }, region: r.region };
  if (r.type === "vineyard") return {name:r.name,bbox:r.bbox,vineyard:r.vineyards ?? [r.id],open:{kind:"vineyard",id:r.id},region:r.region};
  if (r.type === "priorat") return {name:r.name,bbox:r.bbox,priorat:[r.id],open:{kind:"priorat",id:r.id},region:r.region};
  if (r.type === "ava") return { name:r.name, bbox:r.bbox, ava:[r.id], open:{kind:"ava",id:r.id}, region:r.region };
  if (r.type === "rh") return { name: r.name, bbox: r.bbox, rhone: r.bbox ? [r.id] : [], open: {kind: "rh", id: r.id}, region: "rhone" };
  if (r.type === "fr") return { name: r.name, bbox: r.bbox, france: r.bbox ? [r.id] : [], open: {kind: "fr", id: r.id}, region: r.region };
  if (r.type === "bx") return { name: r.name, bbox: r.bbox, bordeaux: r.bbox ? [r.id] : [], open: { kind: "bx", id: r.id } };
  if (!r.type || !r.bbox) return null;
  switch (r.type) {
    case "lieudit":
      return { name: r.name, bbox: r.bbox, lieuxdits: [r.id], open: { kind: "lieudit", id: r.id } };
    case "chateau": {
      const c: [number, number] = [(r.bbox[0] + r.bbox[2]) / 2, (r.bbox[1] + r.bbox[3]) / 2];
      return { name: r.name, bbox: r.bbox, point: c, open: { kind: "chateau", id: r.id } };
    }
  }
  return null;
}

const resultColor = (r: SearchResult) =>
  r.type === "fr" ? REGIONS[r.region as RegionId]?.france?.color ?? "#999" :
  r.type === "rh" ? RHONE_CATEGORIES[r.category ?? ""]?.color ?? "#803247" :
  r.type === "lieudit"
    ? LIEUDIT_COLOR
    : r.type === "producer"
      ? PRODUCER_COLOR
      : r.type === "wine"
        ? (gradeColor[r.grade as Grade] ?? COLOUR_DOT.rouge)
        : r.type
          ? BORDEAUX_COLOR
          : (gradeColor[r.grade as Grade] ?? "#999");

const resultMeta = (r: SearchResult) => {
  switch (r.type) {
    case "origin":
    case "origin-unit": return [r.category, translate(REGIONS[r.region as RegionId]?.name)].filter(Boolean).join(" · ");
    case "vineyard": return `${translate("포도밭")}${r.note ? ` · ${r.note}` : ""}${r.bbox ? "" : ` · ${translate("위치 미확인")}`}`;
    case "priorat": return "프리오랏 지역";
    case "ava": return "AVA";
    case "rh": return `${r.category === "lieudit" ? "론 리외디" : "론 AOC"}${r.note ? ` · ${r.note}` : ""}`;
    case "fr": return [r.category === "geographical-denomination" ? "보완 지리 명칭" : "AOC", REGIONS[r.region as RegionId]?.name, !r.bbox && "경계 미제공"].filter(Boolean).join(" · ");
    case "lieudit":
      return `리외디 · ${r.village}`;
    case "bx":
      return `보르도 AOC${r.village ? ` · ${r.village}` : ""}`;
    case "producer":
      return `${r.note ?? "생산자"} · ${r.village}`;
    case "wine":
      return `뀌베 · ${r.village}${r.note ? ` · ${r.note}` : ""}`;
    case "chateau":
      return `${r.note ?? "샤토"}${r.village ? ` · ${r.village}` : ""}${r.bbox ? "" : " · 위치 미확인"}`;
  }
  return `${gradeLabel[r.grade as Grade] ?? ""}${r.village && r.village !== r.name ? ` · ${r.village}` : ""}`;
};

/** What the label card's main button does. */
interface LabelAction {
  text: string;
  sub: string;
  color: string;
  run: () => void;
}

function labelAction(l: LabelResult, onPickId: (id: string) => void, onPickExtra: (p: ExtraPick) => void): LabelAction | null {
  // the label reads as a registered wine: its panel joins producer and places
  if (l.wine) {
    const w = l.wine;
    return { text: w.name, sub: `${w.producer_name} · 뀌베 보기`, color: gradeColor[w.grade as Grade] ?? COLOUR_DOT[w.colour], run: () => onPickExtra({ name: w.name, open: { kind: "wine", id: w.id } }) };
  }
  if (l.chateau) {
    const c = l.chateau;
    const bx = l.bordeaux;
    if (c.lonlat) {
      const ll = c.lonlat;
      return { text: c.name, sub: `${c.rank} · 지도에서 보기`, color: BORDEAUX_COLOR, run: () => onPickExtra({ name: c.name, bbox: pointBox(ll), point: ll, bordeaux: bx ? [bx.id] : [], open: { kind: "chateau", id: c.id } }) };
    }
    if (bx) return { text: bx.name, sub: `${c.rank} · 위치 미확인, AOC 보기`, color: BORDEAUX_COLOR, run: () => onPickExtra({ name: bx.name, bbox: bx.bbox, bordeaux: [bx.id], open: { kind: "chateau", id: c.id } }) };
    return null;
  }
  if (l.bordeaux) {
    const bx = l.bordeaux;
    const alias = nameAlias(bx.name, bx.ko);
    return { text: bx.name, sub: ["보르도 AOC", alias, bx.bbox ? "지도에서 보기" : translate("경계 미제공")].filter(Boolean).join(" · "), color: BORDEAUX_COLOR, run: () => onPickExtra({ name: bx.name, bbox: bx.bbox, bordeaux: bx.bbox ? [bx.id] : [], open: { kind: "bx", id: bx.id } }) };
  }
  if (l.lieudit) {
    const ld = l.lieudit;
    return { text: ld.name, sub: `리외디 · ${ld.commune} · 지도에서 보기`, color: LIEUDIT_COLOR, run: () => onPickExtra({ name: ld.name, bbox: ld.bbox, lieuxdits: [ld.id], open: { kind: "lieudit", id: ld.id } }) };
  }
  const m = l.match;
  if (!m) return null;
  if (l.lieuxdits?.length) {
    const ids = l.lieuxdits.map((x) => x.id);
    return {
      text: m.name,
      sub: `${gradeLabel[m.grade as Grade]} · 리외디 ${ids.length}개와 함께 보기`,
      color: gradeColor[m.grade as Grade],
      run: () => onPickExtra({ name: m.name, bbox: [0, 0, 0, 0], lieuxdits: ids, selectId: m.id }),
    };
  }
  return { text: m.name, sub: `${gradeLabel[m.grade as Grade]} · 지도에서 보기`, color: gradeColor[m.grade as Grade], run: () => onPickId(m.id) };
}

/** A query that reads like a label rather than a name: several words. */
const looksLikeLabel = (q: string) => !/[\uac00-\ud7a3]/.test(q) && q.trim().split(/[\s-]+/).length >= 2;

function LabelCard({ label, action, active, onHover }: { label: LabelResult; action: LabelAction | null; active: boolean; onHover: () => void }) {
  useLocale();
  return (
    <li className={`label-card${active ? " active" : ""}`} role="option" aria-selected={active} onMouseMove={onHover}>
      <div className="label-title">{translate("라벨 해석")}</div>
      <ol className="label-parts">
        {text(label.parts.map((p, i) => (
          <li key={i} className={`lp lp-${p.role}`} title={translate(p.note)}>
            <span className="lp-text">{text(p.text)}</span>
            <span className="lp-role">{text(ROLE[p.role])}</span>
          </li>
        )))}
      </ol>
      <ul className="label-notes">
        {text(label.notes.map((n) => (
          <li key={n}>{text(n)}</li>
        )))}
        {text(label.parts
          .filter((p) => p.note)
          .map((p) => (
            <li key={p.text}>
              <b>{text(p.text)}</b>: {text(p.note)}
            </li>
          )))}
      </ul>
      {text(label.lieuxdits && label.lieuxdits.length > 0 && (
        <div className="label-lieux" aria-label={translate("이 마을 AOC의 리외디")}>
          {text(label.lieuxdits.slice(0, 14).map((l) => l.name).join(" · "))}
          {text(label.lieuxdits.length > 14 ? ` 외 ${label.lieuxdits.length - 14}개` : "")}
        </div>
      ))}
      {text(action && (
        <button className="label-go" onMouseDown={(e) => e.preventDefault()} onClick={action.run}>
          <span className="dot" style={{ background: action.color }} />
          {text(action.text)}
          <span className="muted">{text(action.sub)}</span>
        </button>
      ))}
    </li>
  );
}

export function SearchBox({ inputRef, onSearchStart, narrow, current, onPickId, onPickExtra, onMenu, onClear }: Props) {
  useLocale();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [label, setLabel] = useState<LabelResult | null>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  // closing on blur waits for a click on a result; refocusing cancels it
  const blurTimer = useRef(0);
  const searchMeasurement = useRef<{ query: string; count: number; type: string; sent: boolean } | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const measureSearch = () => {
    const m = searchMeasurement.current;
    if (m && !m.sent) {
      m.sent = true;
      track("search_results", { result_count: m.count, search_type: m.type });
    }
  };
  useEffect(() => () => clearTimeout(searchTimer.current), []);

  // Mirror the selection into the box; typing replaces it.
  useEffect(() => {
    setQ(current ?? "");
    setOpen(false);
  }, [current]);

  useEffect(() => {
    const query = q.trim();
    clearTimeout(searchTimer.current);
    if (!query || !open) {
      setResults([]);
      setLabel(null);
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      const asLabel = looksLikeLabel(query);
      Promise.all([api.search(query, ctl.signal), asLabel ? api.label(query, ctl.signal) : Promise.resolve(null)])
        .then(([s, l]) => {
          // An exact catalog name is a name search, not an ambiguous label.
          const exactName = s.results.some(r => r.name.localeCompare(query, undefined, {sensitivity: "base"}) === 0);
          const useful = l && (l.match || l.wine || l.chateau || l.bordeaux || (!exactName && l.candidates.length > 0));
          setLabel(useful ? l : null);
          const shown = useful && !l.match && !exactName && l.candidates.length ? l.candidates : s.results;
          setResults(shown);
          setActive(0);
          if (ctl.signal.aborted) return;
          const a = useful ? labelAction(l, () => {}, () => {}) : null;
          const takenId = l?.wine?.id ?? l?.chateau?.id ?? l?.bordeaux?.id ?? l?.lieudit?.id ?? l?.match?.id;
          searchMeasurement.current = { query, count: a ? 1 + shown.filter(r => r.id !== takenId).length : shown.length, type: useful ? "label" : "name", sent: false };
          // Wait for a settled result rather than counting every autocomplete request.
          searchTimer.current = setTimeout(measureSearch, 800);
        })
        .catch(() => {});
    }, 140);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, open]);

  // "/" focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const done = () => {
    setOpen(false);
    inputRef.current?.blur();
  };
  const pickId = (id: string) => {
    onPickId(id);
    done();
  };
  const pickExtra = (p: ExtraPick) => {
    onPickExtra(p);
    done();
  };

  // options: the label's action first, then the name results without it
  const action = label ? labelAction(label, pickId, pickExtra) : null;
  const labelMatch = label?.match ?? null;
  const taken = label?.wine?.id ?? label?.chateau?.id ?? label?.bordeaux?.id ?? label?.lieudit?.id ?? labelMatch?.id;
  const list = action ? results.filter((r) => r.id !== taken) : results;
  const offset = action ? 1 : 0;
  const count = offset + list.length;
  const choose = (i: number) => {
    if (searchMeasurement.current?.query !== q.trim()) return;
    if (!(action && i === 0) && !list[i - offset]) return;
    measureSearch();
    // Preserve the historical meaning of search = result chosen; never send raw input.
    track("search", { label: !!label });
    track("search_result_select", { result_count: count, result_position: i + 1, search_type: label ? "label" : "name", feature_kind: action && i === 0 ? "label_result" : list[i - offset]?.type ?? "climat" });
    if (action && i === 0) return action.run();
    const r = list[i - offset];
    if (!r) return;
    if (!r.type) return pickId(r.id);
    const p = resultPick(r);
    if (p) pickExtra(p);
  };

  const showResults = open && (count > 0 || !!label);
  return (
    <div className={`search${showResults ? " open" : ""}`} role="search">
      <div className="search-bar">
        <button className="icon-btn search-menu" onClick={onMenu} aria-label={translate("탐색 메뉴 열기")} title={translate("지역·마을 탐색")}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path d="M2 4h14M2 9h14M2 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        <input
          ref={inputRef}
          type="search"
          value={q}
          placeholder={narrow ? translate("밭·생산자·뀌베·라벨 찾기") : translate("밭·생산자·뀌베·라벨 검색")}
          aria-label={translate("밭·생산자·뀌베 검색 또는 라벨 해석")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showResults}
          aria-controls="search-results"
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            onSearchStart?.();
            clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, count - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && count > 0) {
              choose(active);
            } else if (e.key === "Escape") {
              setOpen(false);
              inputRef.current?.blur();
            }
          }}
        />
        {text(q ? (
          <button
            className="icon-btn"
            aria-label={translate("검색 지우기")}
            onClick={() => {
              setQ("");
              onClear();
              inputRef.current?.focus();
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        ) : (
          <span className="icon-btn static" aria-hidden>
            <svg width="17" height="17" viewBox="0 0 17 17">
              <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
        ))}
      </div>
      {text(showResults && (
        <ul id="search-results" className="results" role="listbox">
          {text(label && <LabelCard label={label} action={action} active={!!action && active === 0} onHover={() => action && setActive(0)} />)}
          {list.map((r, i) => {
            const alias = nameAlias(r.name, r.ko);
            return (
              <li key={r.id} role="option" aria-selected={i + offset === active}>
                <button
                  className={i + offset === active ? "active" : ""}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i + offset)}
                  onMouseMove={() => setActive(i + offset)}
                >
                  <span className="dot" style={{ background: resultColor(r) }} />
                  <span className="r-name">
                    {text(r.name)}
                    {alias && <span className="r-alias">{alias}</span>}
                  </span>
                  <span className="r-meta">{text(resultMeta(r))}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}
