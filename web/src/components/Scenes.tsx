import { useEffect, useRef, useState } from 'react';
import { translate, useLocale } from '../locale';
import { readScenes, SCENES_KEY, sceneURL, writeScenes, type SavedScene, type Scene } from '../scenes';
export function useScenes() {
  const [saved, setSaved] = useState<SavedScene[]>(() => { try { return readScenes(localStorage.getItem(SCENES_KEY)); } catch { return []; } });
  const [error, setError] = useState(false);
  const persist = (next: SavedScene[]) => {
    try { localStorage.setItem(SCENES_KEY, writeScenes(next)); setSaved(next); setError(false); return true; }
    catch { setError(true); return false; }
  };
  return {saved, error, save: (name: string, scene: Scene) => persist([{id:crypto.randomUUID(),name:name.trim(),scene},...saved]), remove: (id: string) => persist(saved.filter(s => s.id !== id))};
}
export type ScenesState = ReturnType<typeof useScenes>;
export function SceneList({ scenes }: {scenes: ScenesState}) {
  useLocale();
  return <>
    {scenes.saved.length ? <ul>{scenes.saved.map(s => <li key={s.id}>
      <a className="library-open" href={sceneURL(location.origin,s.scene)}>{s.name}</a>
      <button aria-label={`${translate('장면 삭제')}: ${s.name}`} onClick={() => scenes.remove(s.id)}>×</button>
    </li>)}</ul> : <p className="muted">{translate('저장한 장면이 없습니다.')}</p>}
    {scenes.error && <p role="alert">{translate('장면을 저장하거나 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.')}</p>}
  </>;
}
export function SceneDialog({scene, initialName, unsupportedSelection, scenes, onClose, onLibrary}: {
  scene: Scene; initialName: string; unsupportedSelection: boolean; scenes: ScenesState; onClose: () => void; onLibrary: () => void;
}) {
  useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name,setName] = useState(initialName.slice(0,80)), [status,setStatus] = useState(''), [manual,setManual] = useState('');
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; dialog.current?.showModal(); return () => {previous?.focus();}; }, []);
  const copy = async () => {
    const url = sceneURL(location.origin,scene);
    try { await navigator.clipboard.writeText(url); setManual(''); setStatus(translate('링크를 복사했습니다.')); }
    catch { setManual(url); setStatus(translate('아래 링크를 직접 복사해 주세요.')); }
  };
  return <dialog ref={dialog} className="scene-dialog" aria-labelledby="scene-heading" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="scene-heading">{translate('장면 저장·공유')}</h2><button autoFocus aria-label={translate('닫기')} onClick={onClose}>×</button></header>
    <div className="scene-body">
      <p>{translate('지금 보고 있는 위치와 각도, 배경·레이어를 그대로 다시 열 수 있습니다.')}</p>
      {unsupportedSelection && <p role="note">{translate('현재 선택한 대상은 공유를 지원하지 않아 지도 화면만 저장됩니다.')}</p>}
      <label htmlFor="scene-name">{translate('보관함에 저장할 이름')}</label>
      <input id="scene-name" maxLength={80} value={name} onChange={e=>{setName(e.target.value);setStatus('');}} />
      <div className="scene-actions"><button onClick={copy}>{translate('링크 복사')}</button><button className="primary" disabled={!name.trim()} onClick={()=>{
        if(scenes.save(name,scene)) setStatus(translate('장면을 저장했습니다.')); else setStatus(translate('장면을 저장하거나 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
      }}>{translate('장면 저장')}</button></div>
      <p role="status">{status}</p>
      {manual && <input aria-label={translate('공유 링크')} value={manual} readOnly onFocus={e=>e.currentTarget.select()} />}
      <small>{translate('이름은 내 보관함에서만 사용됩니다. 저장한 장면은 이 브라우저에만 남습니다.')}</small>
    </div>
    <footer><button onClick={onLibrary}>{translate('보관함의 장면 열기')} →</button></footer>
  </dialog>;
}
