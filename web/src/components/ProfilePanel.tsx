import { PALETTE as P } from "../map/cartography";
import { profileStats } from "../map/elevationProfile";
import { text, translate, useLocale } from "../locale";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Profile } from "../api";
import { RHONE_CATEGORIES } from "../rhone";
import { gradeColor, gradeLabel } from "../grades";

interface Props {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
  hint: string | null;
  onClose: () => void;
  onHover: (d: number | null) => void;
  onPickId: (id: string, kind?: "rh") => void;
}

const M = { left: 46, right: 14, top: 14, bottom: 44 };
const BAND = 16;

const fmtD = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`);

function niceStep(range: number, target: number) {
  const raw = range / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw;
}

/**
 * Elevation profile along the drawn line, with the climat (and its grade)
 * under each stretch as a band below: the slope's west-to-east story.
 */
export function ProfilePanel({ profile, loading, error, hint, onClose, onHover, onPickId }: Props) {
  useLocale();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [hoverX, setHoverX] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(150, Math.round(e.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const h = 190;

  const chart = useMemo(() => {
    if (!profile) return null;
    const stats = profileStats(profile);
    if (!stats) return null;
    const pts = profile.points;
    const {lo, hi} = stats;
    // a little headroom; at least 40 m of range so flat lines stay flat
    const pad = Math.max(8, (hi - lo) * 0.12);
    const y0 = Math.floor((lo - pad) / 10) * 10;
    const y1 = Math.max(Math.ceil((hi + pad) / 10) * 10, y0 + 40);
    const iw = w - M.left - M.right;
    const ih = h - M.top - M.bottom;
    const X = (d: number) => M.left + (d / profile.length) * iw;
    const Y = (z: number) => M.top + ih - ((z - y0) / (y1 - y0)) * ih;
    const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.d).toFixed(1)},${Y(p.elev).toFixed(1)}`).join("");
    const area = `${line}L${X(pts[pts.length - 1].d).toFixed(1)},${M.top + ih}L${X(pts[0].d).toFixed(1)},${M.top + ih}Z`;
    const ys = niceStep(y1 - y0, 3);
    const yt: number[] = [];
    for (let v = Math.ceil(y0 / ys) * ys; v <= y1; v += ys) yt.push(v);
    const xs = niceStep(profile.length, Math.max(3, Math.floor(iw / 110)));
    const xt: number[] = [];
    for (let v = 0; v <= profile.length + 1e-6; v += xs) xt.push(v);
    return { X, Y, line, area, yt, xt, ih, iw, ...stats };
  }, [profile, w]);

  const at = (x: number) => {
    if (!profile || !chart) return null;
    const d = Math.min(profile.length, Math.max(0, ((x - M.left) / chart.iw) * profile.length));
    let best = profile.points[0];
    for (const p of profile.points) if (Math.abs(p.d - d) < Math.abs(best.d - d)) best = p;
    const seg = profile.segments.find((s) => d >= s.from && d <= s.to);
    return { p: best, seg };
  };
  const hov = hoverX != null ? at(hoverX) : null;

  const climats = profile ? profile.segments.filter((s) => s.id && s.grade !== "regional") : [];
  const distinct = new Map(climats.map((s) => [s.id!, s]));

  return (
    <section className="profile" aria-label={translate("단면도")}>
      <header className="profile-head">
        <h2>{translate("단면도")}</h2>
        {text(chart && profile && (
          <p className="muted">
            <span>{text(fmtD(profile.length))}</span>
            <span>{translate("최저")} <b>{text(Math.round(chart.lo))} m</b></span>
            <span>{translate("최고")} <b>{text(Math.round(chart.hi))} m</b></span>
            <span>{translate("누적 상승")} <b>{text(Math.round(chart.gain))} m</b></span>
            <span>{translate("끝점 경사")} <b>{text(chart.grade.toFixed(1))}°</b></span>
            {distinct.size > 0 && <span>{translate("구역")} {text(distinct.size)}</span>}
          </p>
        ))}
        <button className="icon-btn" onClick={onClose} aria-label={translate("단면도 닫기")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="profile-body" ref={box}>
        {text(hint && !profile && <p className="profile-hint">{text(hint)}</p>)}
        {text(loading && <p className="profile-hint">{translate("고도를 읽는 중…")}</p>)}
        {text(error && <p className="profile-hint error-text">{text(error)}</p>)}
        {text(chart && profile && (
          <svg
            width={w}
            height={h}
            role="img"
            aria-label={translate(`고도 단면: ${Math.round(chart.first)} m에서 ${Math.round(chart.last)} m, 길이 ${fmtD(profile.length)}`)}
            onMouseMove={(e) => {
              const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
              setHoverX(x);
              onHover(at(x)?.p.d ?? null);
            }}
            onMouseLeave={() => {
              setHoverX(null);
              onHover(null);
            }}
          >
            <defs>
              <linearGradient id="pf-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={P.wine} stopOpacity="0.32" />
                <stop offset="1" stopColor={P.ochre} stopOpacity="0.04" />
              </linearGradient>
            </defs>
            {text(chart.yt.map((v) => (
              <g key={v}>
                <line x1={M.left} x2={w - M.right} y1={chart.Y(v)} y2={chart.Y(v)} className="pf-grid" />
                <text x={M.left - 6} y={chart.Y(v) + 4} textAnchor="end" className="pf-tick">
                  {text(v)}
                </text>
              </g>
            )))}
            <text x={M.left - 6} y={M.top - 3} textAnchor="end" className="pf-tick">
              m
            </text>
            <path d={chart.area} fill="url(#pf-fill)" />
            <path d={chart.line} fill="none" stroke={P.wine} strokeWidth="2" strokeLinejoin="round" />
            {/* grade band */}
            {text(profile.segments.map((s, i) => {
              const x0 = chart.X(s.from),
                x1 = chart.X(s.to);
              const y = M.top + chart.ih + 6;
              return (
                <g key={i} className={s.id ? "pf-seg" : ""} onClick={() => s.id && onPickId(s.id,s.kind)}>
                  <rect x={x0} y={y} width={Math.max(0.5, x1 - x0)} height={BAND} fill={s.category ? RHONE_CATEGORIES[s.category]?.color : s.grade ? gradeColor[s.grade] : "transparent"} stroke={s.grade || s.category ? "rgba(255,255,255,.7)" : "none"} strokeWidth="0.5" />
                  {text(s.name && x1 - x0 > 64 && (
                    <text x={(x0 + x1) / 2} y={y + 11.5} textAnchor="middle" className={`pf-seg-label${s.grade === "regional" || s.grade === "village" || s.category === "regional" || s.category === "villages" ? " dark" : ""}`}>
                      {text(s.name.length * 6 > x1 - x0 ? `${s.name.slice(0, Math.floor((x1 - x0) / 6.2) - 1)}…` : s.name)}
                    </text>
                  ))}
                </g>
              );
            }))}
            {text(chart.xt.map((v) => (
              <text key={v} x={chart.X(v)} y={h - 8} textAnchor="middle" className="pf-tick">
                {text(fmtD(v))}
              </text>
            )))}
            {text(hov && hoverX != null && (
              <g pointerEvents="none">
                <line x1={chart.X(hov.p.d)} x2={chart.X(hov.p.d)} y1={M.top} y2={M.top + chart.ih + 6 + BAND} className="pf-cursor" />
                <circle cx={chart.X(hov.p.d)} cy={chart.Y(hov.p.elev)} r="4" fill={P.ochre} stroke={P.wine} strokeWidth="1.5" />
              </g>
            ))}
          </svg>
        ))}
        {text(hov && hoverX != null && chart && (
          <div className="pf-tip" style={{ left: Math.min(Math.max(chart.X(hov.p.d), 80), w - 80) }}>
            <b>{text(Math.round(hov.p.elev))} m</b> · {text(fmtD(hov.p.d))}
            {text(hov.seg?.name && (
              <span>
                {text(" ")}
                · {text(hov.seg.name)} <span className="muted">{text(hov.seg.category ? RHONE_CATEGORIES[hov.seg.category]?.label : gradeLabel[hov.seg.grade!])}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
