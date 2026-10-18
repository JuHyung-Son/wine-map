import { text, translate, useLocale } from "../locale";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Entry } from "../api";
import { gradeColor, gradeLabel } from "../grades";
import type { RegionNode, VillageNode } from "../tree";

interface Props {
  tree: RegionNode[];
  selected: Entry | null;
  onPick: (e: Entry) => void;
}

function Dot({ e }: { e: Entry }) {
  useLocale();
  return <span className="dot" style={{ background: gradeColor[e.grade] }} title={translate(gradeLabel[e.grade])} />;
}

function Item({ e, label, selected, onPick }: { e: Entry; label?: string; selected: boolean; onPick: (e: Entry) => void }) {
  useLocale();
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  return (
    <li>
      <button ref={ref} className={`item${selected ? " selected" : ""}`} onClick={() => onPick(e)} aria-current={selected || undefined}>
        <Dot e={e} />
        <span>{text(label ?? e.name)}</span>
      </button>
    </li>
  );
}

function Village({ v, open, toggle, selected, onPick }: { v: VillageNode; open: boolean; toggle: () => void; selected: Entry | null; onPick: (e: Entry) => void }) {
  useLocale();
  const count = v.grands.length + v.premiers.length;
  return (
    <li className="village">
      <div className="village-row">
        <button className="twisty" onClick={toggle} aria-expanded={open} aria-label={translate(`${v.name} 펼치기`)} disabled={count === 0}>
          {text(count > 0 ? (open ? "▾" : "▸") : "·")}
        </button>
        {text(v.entry ? (
          <button className={`item village-name${selected?.id === v.entry.id ? " selected" : ""}`} onClick={() => onPick(v.entry!)}>
            <Dot e={v.entry} />
            <span>{text(v.name)}</span>
          </button>
        ) : (
          <span className="village-name">{text(v.name)}</span>
        ))}
        {text(count > 0 && <span className="count">{text(count)}</span>)}
      </div>
      {text(open && (
        <ul className="children">
          {text(v.grands.map((g) => (
            <Item key={g.id} e={g} selected={selected?.id === g.id} onPick={onPick} />
          )))}
          {text(v.premierArea && <Item e={v.premierArea} label={translate("1er Cru 전체 구역")} selected={selected?.id === v.premierArea.id} onPick={onPick} />)}
          {text(v.premiers.map((p) => (
            <Item key={p.id} e={p} selected={selected?.id === p.id} onPick={onPick} />
          )))}
        </ul>
      ))}
    </li>
  );
}

export function Sidebar({ tree, selected, onPick }: Props) {
  useLocale();
  const [openRegions, setOpenRegions] = useState<Set<string>>(() => new Set(["cote-nuits"]));
  const [openVillages, setOpenVillages] = useState<Set<string>>(() => new Set());

  // Reveal the selected entry in the tree.
  const path = useMemo(() => {
    if (!selected) return null;
    for (const r of tree) {
      if (r.regional.some((e) => e.id === selected.id)) return { region: r.id, village: null };
      for (const v of r.villages) {
        if (v.entry?.id === selected.id) return { region: r.id, village: null };
        if (v.grands.some((e) => e.id === selected.id) || v.premiers.some((e) => e.id === selected.id) || v.premierArea?.id === selected.id)
          return { region: r.id, village: v.name };
      }
    }
    return null;
  }, [selected, tree]);
  useEffect(() => {
    if (!path) return;
    setOpenRegions((s) => (s.has(path.region) ? s : new Set(s).add(path.region)));
    if (path.village) setOpenVillages((s) => (s.has(path.village!) ? s : new Set(s).add(path.village!)));
  }, [path]);

  const flip = (set: Set<string>, k: string) => {
    const n = new Set(set);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    return n;
  };

  return (
    <nav className="sidebar" aria-label={translate("지역 탐색")}>
      <ul className="regions">
        {text(tree.map((r) => {
          const open = openRegions.has(r.id);
          return (
            <li key={r.id} className="region">
              <button className="region-name" onClick={() => setOpenRegions((s) => flip(s, r.id))} aria-expanded={open}>
                <span className="twisty-static">{text(open ? "▾" : "▸")}</span>
                {text(r.name)}
              </button>
              {text(open && (
                <ul className="villages">
                  {text(r.villages.map((v) => (
                    <Village
                      key={v.name}
                      v={v}
                      open={openVillages.has(v.name)}
                      toggle={() => setOpenVillages((s) => flip(s, v.name))}
                      selected={selected}
                      onPick={onPick}
                    />
                  )))}
                  {text(r.regional.length > 0 && (
                    <li className="regional-group">
                      <div className="group-title">{translate("레지오날")}</div>
                      <ul className="children">
                        {text(r.regional.map((e) => (
                          <Item key={e.id} e={e} selected={selected?.id === e.id} onPick={onPick} />
                        )))}
                      </ul>
                    </li>
                  ))}
                </ul>
              ))}
            </li>
          );
        }))}
      </ul>
    </nav>
  );
}
