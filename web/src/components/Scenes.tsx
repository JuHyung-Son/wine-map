import {track,pinCountBucket} from '../analytics';
import { dialogDismiss } from "./dismiss";
import type { FilmSettings } from '../filming';
import { useEffect, useRef, useState } from 'react';
import { translate, useLocale } from '../locale';
import { readSceneLibrary, writeSceneLibrary, deleteSceneFolder, moveScene, SCENES_KEY, sceneURL, type SceneLibrary, type SavedScene, type SceneFolder, type Scene } from '../scenes';
export function useScenes() {
  const [data, setData] = useState<SceneLibrary>(() => { try { return readSceneLibrary(localStorage.getItem(SCENES_KEY)); } catch { return readSceneLibrary(null); } });
  const [error, setError] = useState(false);
  const [folder, setFolder] = useState<string | null>(null);
  const persist = (next: SceneLibrary) => {
    try { localStorage.setItem(SCENES_KEY, writeSceneLibrary(next)); setData(next); setError(false); return true; }
    catch { setError(true); return false; }
  };
  return {...data, error, folder, setFolder,
    save: (name: string, scene: Scene, folderId: string) => {
      const ok=persist({...data,lastFolder:folderId,saved:[{id:crypto.randomUUID(),name:name.trim(),scene,...(folderId ? {folderId} : {})},...data.saved]});
      track('scene_action',{action:'save',result:ok?'success':'error',...(ok?{}:{error_code:'storage_failed'})});
      return ok;
    },
    updateShot: (id: string, scene: Scene) => persist({...data,saved:data.saved.map(s=>s.id===id?{...s,scene}:s)}),
    setFilm: (id: string, film: FilmSettings) => persist({...data,folders:data.folders.map(f=>f.id===id?{...f,film}:f)}),
    reorder: (ids: string[]) => {
      const ordered=ids.map(id=>data.saved.find(s=>s.id===id)!);
      let i=0;
      return persist({...data,saved:data.saved.map(s=>ids.includes(s.id)?ordered[i++]:s)});
    },
    remove: (id: string) => persist({...data,saved:data.saved.filter(s => s.id !== id)}),
    renameScene: (id: string, name: string) => persist({...data,saved:data.saved.map(s => s.id === id ? {...s,name:name.trim()} : s)}),
    move: (id: string, folderId: string) => persist(moveScene(data,id,folderId)),
    addFolder: (name: string) => persist({...data,folders:[...data.folders,{id:crypto.randomUUID(),name:name.trim()}]}),
    renameFolder: (id: string, name: string) => persist({...data,folders:data.folders.map(f => f.id === id ? {...f,name:name.trim()} : f)}),
    deleteFolder: (id: string) => { const ok=persist(deleteSceneFolder(data,id)); if(ok) setFolder(null); return ok; },
  };
}
export type ScenesState = ReturnType<typeof useScenes>;
type Edit = {kind:'create'} | {kind:'renameFolder'; folder:SceneFolder} | {kind:'deleteFolder'; folder:SceneFolder} | {kind:'renameScene'; scene:SavedScene} | {kind:'move'; scene:SavedScene};
function FolderOptions({scenes}: {scenes:ScenesState}) {
  return <><option value="">{translate('미분류')}</option>{scenes.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</>;
}
function SceneEditDialog({edit,scenes,onClose}: {edit:Edit;scenes:ScenesState;onClose:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState('folder' in edit ? edit.folder.name : 'scene' in edit ? edit.scene.name : '');
  const [target,setTarget]=useState(edit.kind === 'move' ? edit.scene.folderId ?? '' : '');
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>previous?.focus();},[]);
  const deleting=edit.kind === 'deleteFolder', moving=edit.kind === 'move';
  const title=deleting ? translate('폴더를 삭제할까요?') : moving ? translate('다른 폴더로 이동') : edit.kind === 'create' ? translate('새 폴더') : translate('이름 변경');
  const duplicate=!moving && !deleting && edit.kind !== 'renameScene' && scenes.folders.some(f=>f.name === name.trim() && (edit.kind !== 'renameFolder' || f.id !== edit.folder.id));
  return <dialog {...dialogDismiss(onClose)} className="scene-dialog folder-dialog" ref={dialog} aria-labelledby="folder-heading" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="folder-heading">{title}</h2><button aria-label={translate('닫기')} onClick={onClose}>×</button></header>
    <form className="scene-body" onSubmit={e=>{
      e.preventDefault();
      if(duplicate || (!deleting && !moving && !name.trim())) return;
      const ok=edit.kind === 'create' ? scenes.addFolder(name) : edit.kind === 'renameFolder' ? scenes.renameFolder(edit.folder.id,name) : edit.kind === 'deleteFolder' ? scenes.deleteFolder(edit.folder.id) : edit.kind === 'move' ? scenes.move(edit.scene.id,target) : scenes.renameScene(edit.scene.id,name);
      if(ok) onClose();
    }}>
      {deleting ? <><p><strong>{edit.folder.name}</strong></p><p>{translate('이 폴더의 장면 {count}개도 함께 삭제됩니다.').replace('{count}',String(scenes.saved.filter(s=>s.folderId === edit.folder.id).length))}</p><p>{translate('삭제한 폴더와 장면은 복구할 수 없습니다.')}</p></>
        : moving ? <><p>{edit.scene.name}</p><label htmlFor="scene-target">{translate('이동할 폴더')}</label><select autoFocus id="scene-target" value={target} onChange={e=>setTarget(e.target.value)}><FolderOptions scenes={scenes}/></select></>
        : <><label htmlFor="folder-name">{translate('이름')}</label><input autoFocus id="folder-name" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></>}
      {duplicate && <p role="alert">{translate('같은 이름의 폴더가 있습니다.')}</p>}
      {scenes.error && <p role="alert">{translate('장면을 저장하거나 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.')}</p>}
      <div className="scene-actions"><button type="button" autoFocus={deleting} onClick={onClose}>{translate('취소')}</button><button className={deleting ? 'danger' : 'primary'} disabled={!!duplicate || (!deleting && !moving && !name.trim()) || (moving && target === (edit.scene.folderId ?? ''))}>{deleting ? translate('폴더와 장면 삭제') : moving ? translate('이동') : translate('저장')}</button></div>
    </form>
  </dialog>;
}
export function SceneList({ scenes, onFilm, onSceneOpen }: {scenes: ScenesState; onFilm:(id:string)=>void;onSceneOpen:(scene:Scene)=>void}) {
  useLocale();
  const [edit,setEdit]=useState<Edit|null>(null);
  const [menu,setMenu]=useState<string|null>(null);
  const folder=scenes.folders.find(f=>f.id === scenes.folder);
  const items=scenes.saved.filter(s=>(s.folderId ?? '') === scenes.folder);
  return <div className="scene-library">
    {scenes.folder === null ? <>
      <div className="folder-heading"><span>{translate('내 폴더')}</span><button onClick={()=>setEdit({kind:'create'})}>＋ {translate('새 폴더')}</button></div>
      <ul>{[{id:'',name:translate('미분류')},...scenes.folders].map(f=><li key={f.id}><button className="folder-open" onClick={()=>{scenes.setFolder(f.id);setMenu(null);}}><span aria-hidden="true">▱</span><span>{f.name}</span><small>{scenes.saved.filter(s=>(s.folderId ?? '') === f.id).length}</small><span aria-hidden="true">›</span></button></li>)}</ul>
    </> : <>
      <button className="folder-back" onClick={()=>{scenes.setFolder(null);setMenu(null);}}>‹ {translate('모든 폴더')}</button>
      <div className="folder-heading"><h3>{folder?.name ?? translate('미분류')}</h3>{folder && <button className="folder-film" disabled={!items.length} onClick={()=>onFilm(folder.id)}>{translate('촬영하기')} →</button>}{folder && <button aria-label={translate('폴더 메뉴')} aria-expanded={menu === 'folder'} onClick={()=>setMenu(menu === 'folder' ? null : 'folder')}>⋯</button>}</div>
      {menu === 'folder' && folder && <div className="scene-menu"><button onClick={()=>{setEdit({kind:'renameFolder',folder});setMenu(null);}}>{translate('이름 변경')}</button><button className="danger" onClick={()=>{setEdit({kind:'deleteFolder',folder});setMenu(null);}}>{translate('폴더 삭제')}</button></div>}
      {items.length ? <ul>{items.map(s=><li className="scene-row" key={s.id}>
        <div><button className="library-open scene-open" onClick={()=>{onSceneOpen(s.scene);}}>{s.name}</button><button aria-label={translate('장면 메뉴')+': '+s.name} aria-expanded={menu === s.id} onClick={()=>setMenu(menu === s.id ? null : s.id)}>⋯</button></div>
        {menu === s.id && <div className="scene-menu"><button onClick={()=>{setEdit({kind:'move',scene:s});setMenu(null);}}>{translate('다른 폴더로 이동')}</button><button onClick={()=>{setEdit({kind:'renameScene',scene:s});setMenu(null);}}>{translate('이름 변경')}</button><button className="danger" aria-label={translate('장면 삭제')+': '+s.name} onClick={()=>{if(scenes.remove(s.id)) setMenu(null);}}>{translate('장면 삭제')}</button></div>}
      </li>)}</ul> : <p className="muted">{translate('저장한 장면이 없습니다.')}</p>}
    </>}
    {scenes.error && !edit && <p role="alert">{translate('장면을 저장하거나 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.')}</p>}
    {edit && <SceneEditDialog edit={edit} scenes={scenes} onClose={()=>setEdit(null)}/>}
  </div>;
}
export function SceneDialog({scene, initialName, unsupportedSelection, scenes, onClose, onLibrary}: {
  scene: Scene; initialName: string; unsupportedSelection: boolean; scenes: ScenesState; onClose: () => void; onLibrary: () => void;
}) {
  useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name,setName] = useState(initialName.slice(0,80)), [status,setStatus] = useState(''), [manual,setManual] = useState('');
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; dialog.current?.showModal(); return () => {previous?.focus();}; }, []);
  const [folderId,setFolderId] = useState(scenes.folder ?? scenes.lastFolder);
  const [busy,setBusy] = useState(false);
  const shortURL = useRef('');
  const copy = async () => {
    if(busy) return;
    setBusy(true);
    let url = shortURL.current;
    try {
      if(!url) {
        track('share_create',{result:'start',pin_count_bucket:pinCountBucket(scene.annotations?.length ?? 0)});
        const response = await fetch('/api/shares', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query:new URL(sceneURL(location.origin,scene)).search})});
        if(!response.ok) throw new Error('share');
        const data = await response.json();
        if(typeof data.id !== 'string' || !/^[A-Za-z0-9_-]{16}$/.test(data.id)) throw new Error('id');
        url = location.origin + '/s/' + data.id;
        shortURL.current = url;
        track('share_create',{result:'success',pin_count_bucket:pinCountBucket(scene.annotations?.length ?? 0)});
      }
    } catch {track('share_create',{result:'error',error_code:'share_create_failed'});setStatus(translate('공유 링크를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'));setBusy(false);return;}
    setBusy(false);
    try { await navigator.clipboard.writeText(url); setManual(''); setStatus(translate('링크를 복사했습니다.'));track('share_copy',{result:'success'}); }
    catch { track('share_copy',{result:'error',error_code:'clipboard_failed'});setManual(url); setStatus(translate('아래 링크를 직접 복사해 주세요.')); }
  };
  return <dialog {...dialogDismiss(onClose)} ref={dialog} className="scene-dialog" aria-labelledby="scene-heading" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>e.stopPropagation()}>
    <header><h2 id="scene-heading">{translate('장면 저장·공유')}</h2><button autoFocus aria-label={translate('닫기')} onClick={onClose}>×</button></header>
    <div className="scene-body">
      <p>{translate('지금 보고 있는 위치와 각도, 배경·레이어를 그대로 다시 열 수 있습니다.')}</p>
      {unsupportedSelection && <p role="note">{translate('현재 선택한 대상은 공유를 지원하지 않아 지도 화면만 저장됩니다.')}</p>}
      <p>{translate("공유하면 위치 표시와 메모가 서버에 저장됩니다. 링크를 아는 누구나 볼 수 있으며, 이후 수정은 기존 링크에 반영되지 않습니다.")}</p>
      <label htmlFor="scene-name">{translate('보관함에 저장할 이름')}</label>
      <input id="scene-name" maxLength={80} value={name} onChange={e=>{setName(e.target.value);setStatus('');}} />
      <label htmlFor="scene-folder">{translate('저장할 폴더')}</label>
      <select id="scene-folder" value={folderId} onChange={e=>setFolderId(e.target.value)}><FolderOptions scenes={scenes}/></select>
      <div className="scene-actions"><button disabled={busy} onClick={copy}>{translate('링크 복사')}</button><button className="primary" disabled={!name.trim()} onClick={()=>{
        if(scenes.save(name,scene,folderId)) onClose(); else setStatus(translate('장면을 저장하거나 삭제하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
      }}>{translate('장면 저장')}</button></div>
      <p role="status">{status}</p>
      {manual && <input aria-label={translate('공유 링크')} value={manual} readOnly onFocus={e=>e.currentTarget.select()} />}
      <small>{translate('이름은 내 보관함에서만 사용됩니다. 저장한 장면은 이 브라우저에만 남습니다.')}</small>
    </div>
    <footer><button onClick={onLibrary}>{translate('보관함의 장면 열기')} →</button></footer>
  </dialog>;
}
