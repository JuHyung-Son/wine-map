import type { Scene } from "../scenes";
import { SceneList, type ScenesState } from "./Scenes";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { translate, useLocale } from "../locale";
import { LIBRARY_KEY, readLibrary, sameItem, toggleSaved, visit, type Library, type LibraryItem } from "../library";

export function useLibrary() {
  const [data, setData] = useState<Library>(() => {
    try { return readLibrary(localStorage.getItem(LIBRARY_KEY)); } catch { return readLibrary(null); }
  });
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(data)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [data]);
  const record = useCallback((item: LibraryItem) => setData(d =>
    d.recent[0] && sameItem(d.recent[0], item) && d.recent[0].name === item.name ? d : { ...d, recent: visit(d.recent, item) }), []);
  const toggle = useCallback((item: LibraryItem) => setData(d => ({ ...d, saved: toggleSaved(d.saved, item) })), []);
  const clearRecent = useCallback(() => setData(d => ({ ...d, recent: [] })), []);
  return { data, storageError, record, toggle, clearRecent };
}
type LibraryState = ReturnType<typeof useLibrary>;
export const LibraryContext = createContext<(LibraryState & { link: (item: LibraryItem) => string }) | null>(null);
export function ItemActions({ kind, id, name }: LibraryItem) {
  useLocale();
  const ctx = useContext(LibraryContext);
  const [copyState, setCopyState] = useState<"idle" | "done" | "failed">("idle");
  const [manualURL, setManualURL] = useState("");
  const record = ctx?.record;
  useEffect(() => { record?.({ kind, id, name }); setCopyState("idle"); setManualURL(""); }, [record, kind, id, name]);
  if (!ctx) return null;
  const item = { kind, id, name }, saved = ctx.data.saved.some(x => sameItem(x, item));
  const copy = async () => {
    const url = ctx.link(item);
    try { await navigator.clipboard.writeText(url); setCopyState("done"); setManualURL(""); }
    catch { setCopyState("failed"); setManualURL(url); }
  };
  return <div className="item-actions">
    <button aria-pressed={saved} onClick={() => ctx.toggle(item)}>{saved ? "★ " : "☆ "}{translate(saved ? "저장됨" : "저장")}</button>
    <button onClick={copy}>{translate("링크 복사")}</button>
    <span role="status">{copyState === "done" ? translate("링크를 복사했습니다.") : copyState === "failed" ? translate("아래 링크를 직접 복사해 주세요.") : ""}</span>
    {manualURL && <input aria-label={translate("공유 링크")} readOnly value={manualURL} onFocus={e => e.currentTarget.select()} />}
    {ctx.storageError && <p role="status">{translate("브라우저에 저장하지 못했습니다. 현재 화면에서만 유지됩니다.")}</p>}
  </div>;
}
const labels = { vineyard:"포도밭 구역", priorat:"프리오랏 지역", ava: "AVA", climat: "밭·산지", lieudit: "밭", bx: "산지", rh: "산지", fr: "산지", chateau: "샤토", producer: "생산자", wine: "와인" };
export function LibrarySection({ initiallyCollapsed, onOpen, scenes, tab, onTab, onFilm, onSceneOpen }: { initiallyCollapsed?: boolean; onOpen: (item: LibraryItem) => void; scenes: ScenesState; onFilm: (id:string) => void; onSceneOpen:(scene:Scene)=>void; tab: "saved" | "recent" | "scenes"; onTab: (tab: "saved" | "recent" | "scenes") => void }) {
  useLocale();
  const ctx = useContext(LibraryContext)!;

  const items = tab === "scenes" ? [] : ctx.data[tab];
  const hasItems = ctx.data.saved.length + ctx.data.recent.length + scenes.saved.length > 0;
  const [expanded, setExpanded] = useState(hasItems && !initiallyCollapsed);
  return <details className="library" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>{translate("보관함")}</summary>
    <div className="library-tabs">
      <button aria-pressed={tab === "saved"} onClick={() => onTab("saved")}>{translate("즐겨찾기")}</button>
      <button aria-pressed={tab === "scenes"} onClick={() => onTab("scenes")}>{translate("장면")}</button>
      <button aria-pressed={tab === "recent"} onClick={() => onTab("recent")}>{translate("최근 본 항목")}</button>
    </div>
    {tab === "scenes" ? <SceneList onSceneOpen={onSceneOpen} onFilm={onFilm} scenes={scenes} /> : items.length ? <ul>{items.map(item => <li key={item.kind + ":" + item.id}>
      <button className="library-open" onClick={() => onOpen(item)}><small>{translate(labels[item.kind])}</small>{item.name}</button>
      <button aria-label={translate("즐겨찾기 변경") + ": " + item.name} aria-pressed={ctx.data.saved.some(x => sameItem(x, item))} onClick={() => ctx.toggle(item)}>{ctx.data.saved.some(x => sameItem(x, item)) ? "★" : "☆"}</button>
    </li>)}</ul> : <p className="muted">{translate(tab === "saved" ? "저장한 항목이 없습니다." : "최근 본 항목이 없습니다.")}</p>}
    {tab === "recent" && items.length > 0 && <button className="link" onClick={ctx.clearRecent}>{translate("최근 기록 전체 삭제")}</button>}
    <p className="muted">{translate("이 브라우저에만 저장됩니다.")}</p>
    {ctx.storageError && <p role="status">{translate("브라우저에 저장하지 못했습니다. 현재 화면에서만 유지됩니다.")}</p>}
  </details>;
}
