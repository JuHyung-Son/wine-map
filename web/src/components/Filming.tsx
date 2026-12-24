import {track} from '../analytics';
import {MediaSave} from './MediaSave';
import {mobileMediaSave,downloadMedia} from '../mediaSave';
import { dialogDismiss } from './dismiss';
import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { translate, useLocale } from '../locale';
import { DEFAULT_FILM, DEFAULT_SHOT, filmCrop, filmEasing, turnBearing, shotStartTime, type FilmSettings, type ShotSettings, type FilmRatio } from '../filming';
import { filmMimeType, filmOutputSize, recordFilm } from '../filmRecording';
import { fullPixelRatio } from '../map/pixelRatio';
import { captureMap, mapCredits, moveCrop, resizeCrop, type Crop } from '../mapExport';
import type { SavedScene, Scene } from '../scenes';
import type { ScenesState } from './Scenes';

function sameMapSettings({camera: _a,...a}:Scene,{camera: _b,...b}:Scene) {
  return JSON.stringify(a)===JSON.stringify(b);
}

export function waitForFilmMap(map: MLMap, signal: AbortSignal, passThrough=false, ready=()=>true): Promise<void> {
  return new Promise((resolve,reject)=>{
    let stable=0, due=false;
    const clean=()=>{clearInterval(timer);clearTimeout(timeout);map.off('render',check);map.off('error',fail);map.off('moveend',finish);signal.removeEventListener('abort',fail);};
    const finish=()=>{clean();resolve();};
    const fail=()=>{clean();reject(new Error('map'));};
    // While the style animates, loaded() is only true right after a frame was drawn.
    const check=()=>{
      if(!due)return;
      due=false;
      if(map.loaded() && map.areTilesLoaded() && !map.isMoving() && ready()) {
        if(++stable>=3)finish();
      } else stable=0;
    };
    const timer=passThrough ? undefined : setInterval(()=>{due=true;map.triggerRepaint();},100);
    map.on('render',check);
    const timeout=setTimeout(fail,30000);
    map.on('error',fail);signal.addEventListener('abort',fail);
    if(signal.aborted) fail();
    else if(passThrough) {if(map.isMoving())map.once('moveend',finish);else finish();}
  });
}
function SecondsInput({label,value,min,max,disabled=false,onChange}:{label:string;value:number;min:number;max:number;disabled?:boolean;onChange:(value:number)=>void}) {
  const [draft,setDraft]=useState(String(value));
  useEffect(()=>setDraft(String(value)),[value]);
  return <input aria-label={label} type="number" inputMode="decimal" step="any" min={min} max={max} disabled={disabled} value={draft}
    onChange={e=>setDraft(e.target.value)}
    onBlur={()=>{const n=Number(draft);const next=draft.trim() && Number.isFinite(n)?Math.max(min,Math.min(max,n)):value;setDraft(String(next));if(next!==value)onChange(next);}}
    onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
}
type Status='ready'|'loading'|'playing'|'paused'|'ended'|'error';
export function Filming({map,scenes,folderId,apply,capture,onClose,mapSettings,ready,onFilmed}:{
  /** Whether the weather of the scene has arrived. */
  ready:()=>boolean;
  /** Told how much film time has passed. */
  onFilmed:(seconds:number)=>void;
  mapSettings:ReactNode;map:MLMap;scenes:ScenesState;folderId:string;apply:(scene:Scene,signal:AbortSignal,reload?:boolean)=>Promise<void>;capture:()=>Scene;onClose:()=>Promise<void>;
}) {
  const locale=useLocale();
  const mobile=mobileMediaSave();
  const [savedFile,setSavedFile]=useState<File|null>(null);
  const folder=scenes.folders.find(f=>f.id===folderId);
  const [shots,setShots]=useState<SavedScene[]>(()=>folder
    ? structuredClone(scenes.saved.filter(s=>s.folderId===folderId))
    : [{id:crypto.randomUUID(),name:translate('현재 지도'),scene:capture()}]);
  const [importing,setImporting]=useState(false);
  const [exiting,setExiting]=useState(false);
  const exitDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(exiting)exitDialog.current?.showModal();},[exiting]);
  const importDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(importing)importDialog.current?.showModal();},[importing]);
  const importOpen=useRef(false);importOpen.current=importing;
  const [thumbnails,setThumbnails]=useState<Record<string,string>>({});
  const [stage,setStage]=useState<'compose'|'preview'|'export'>('compose');
  const supported=!!filmMimeType();
  const [settings,setSettings]=useState<FilmSettings>(folder?.film ?? DEFAULT_FILM);
  const [active,setActive]=useState(0),[status,setStatus]=useState<Status>('ready');
  const [message,setMessage]=useState(''),[credits,setCredits]=useState('');
  const [size,setSize]=useState({w:map.getContainer().clientWidth,h:map.getContainer().clientHeight});
  const run=useRef({index:0,phase:'hold' as 'move'|'hold',remaining:0,last:0,frame:0,abort:new AbortController(),playing:false,closing:false,needsLoad:false});
  const live=useRef({settings,shots,status,apply,capture,onClose,ready,onFilmed});
  live.current={settings,shots,status,apply,capture,onClose,ready,onFilmed};
  const settle=(signal:AbortSignal,passThrough=false)=>waitForFilmMap(map,signal,passThrough,()=>live.current.ready());
  const current=shots[active], shot=settings.shots[current?.id] ?? DEFAULT_SHOT;
  const [customCrop,setCustomCrop]=useState<Crop|null>(null),[showCredits,setShowCredits]=useState(false);
  const cropOff=settings.ratio==='screen';
  const [elapsed,setElapsed]=useState(0),[recording,setRecording]=useState(false),[dirty,setDirty]=useState(false);
  const recorder=useRef<Awaited<ReturnType<typeof recordFilm>>|null>(null);
  const drag=useRef<{x:number;y:number;crop:Crop;resize:boolean}|null>(null);
  const draggedScene=useRef<string|null>(null);
  const selectionAfterDelete=useRef<string|null>(null);
  const crop=cropOff?{x:0,y:0,w:size.w,h:size.h}:customCrop??filmCrop(size.w,size.h,settings.ratio);
  const outputSize=filmOutputSize(crop,fullPixelRatio());
  const exportKey=JSON.stringify({shots,settings,crop,showCredits});
  useEffect(()=>{setSavedFile(null);},[exportKey,dirty]);
  const total=shots.reduce((sum,s,i)=>{const c=settings.shots[s.id]??DEFAULT_SHOT;return sum+c.duration+(i?c.move:0);},0);
  const unlimited=shots.some(s=>(settings.shots[s.id]??DEFAULT_SHOT).unlimited);
  const exportActive=useRef(false);
  const finishExport=(result:'generated'|'cancelled'|'error',error_code?:string)=>{
    if(!exportActive.current)return;
    exportActive.current=false;
    track('media_export',{action:'generate',media_type:'video',export_method:mobile?'share':'download',result,error_code});
  };
  const endRecording=(save=false)=>{if(!save)finishExport('cancelled');recorder.current?.stop(save);recorder.current=null;setRecording(false);};
  const dragCrop=(e:PointerEvent<HTMLButtonElement>,resize=false)=>{
    pause();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,crop,resize};
  };
  const moveFrame=(e:PointerEvent<HTMLButtonElement>)=>{
    const d=drag.current;if(!d)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    setCustomCrop(d.resize?resizeCrop(d.crop,'se',dx,dy,size.w,size.h,settings.ratio==='free'?0:d.crop.w/d.crop.h):moveCrop(d.crop,dx,dy,size.w,size.h));
  };
  const cancel=()=>{
    const r=run.current;r.playing=false;cancelAnimationFrame(r.frame);r.abort.abort();r.abort=new AbortController();map.stop();
  };
  const pause=(manual=false)=>{
    if(run.current.closing)return;
    endRecording();cancel();setStatus('paused');
    if(manual)setMessage(translate('지도 조작으로 일시정지했습니다. 저장된 구도는 바뀌지 않았습니다.'));
  };
  const fail=(signal:AbortSignal)=>{
    if(signal.aborted || run.current.closing)return;
    finishExport('error','video_capture_failed');endRecording();cancel();setStatus('error');setMessage(translate('지도를 불러오지 못했습니다. 재시도하거나 촬영을 종료해 주세요.'));
  };
  const thumbnail=async(id:string,signal:AbortSignal)=>{
    try {const canvas=await captureMap(map,signal);if(signal.aborted)return;
      const small=document.createElement('canvas');small.width=240;small.height=135;
      small.getContext('2d')!.drawImage(canvas,0,0,240,135);
      setThumbnails(old=>({...old,[id]:small.toDataURL('image/jpeg',.7)}));
    }catch{/* Thumbnail failure must not block editing. */}
  };
  const refreshCredits=()=>{try{setCredits(mapCredits(map));}catch{/* style is switching */}};
  const hold=()=>{
    const r=run.current;
    setDirty(false);r.phase='hold';r.playing=true;r.last=performance.now();setStatus('playing');setMessage('');
    const tick=(now:number)=>{
      if(!r.playing)return;
      const dt=(now-r.last)/1000;r.last=now;
      const s=live.current.shots[r.index], config=live.current.settings.shots[s.id] ?? DEFAULT_SHOT;
      const seconds=config.unlimited?dt:Math.min(dt,r.remaining);setElapsed(v=>v+seconds);live.current.onFilmed(seconds);
      if(config.rotate) map.setBearing(turnBearing(map.getBearing(),seconds,config));
      if(!config.unlimited)r.remaining=Math.max(0,r.remaining-dt);
      if(!config.unlimited && r.remaining===0) {
        r.playing=false;
        if(r.index+1<live.current.shots.length)void go(r.index+1,true,true);
        else {endRecording(true);setDirty(false);setElapsed(live.current.shots.reduce((sum,s,i)=>{const c=live.current.settings.shots[s.id]??DEFAULT_SHOT;return sum+c.duration+(i?c.move:0);},0));setStatus('ended');}
        return;
      }
      r.frame=requestAnimationFrame(tick);
    };
    r.frame=requestAnimationFrame(tick);
  };
  const move=async(seconds:number,signal:AbortSignal,fromChain=false)=>{
    const r=run.current,s=live.current.shots[r.index];
    setStatus('playing');r.phase='move';r.remaining=seconds;r.last=performance.now();
    const config=live.current.settings.shots[s.id]??DEFAULT_SHOT;
    const next=live.current.shots[r.index+1];
    const toChain=seconds>0 && !config.unlimited && config.duration===0 && !!next &&
      (live.current.settings.shots[next.id]??DEFAULT_SHOT).move>0;
    const easing=filmEasing(seconds,config,fromChain,toChain);
    // A pass-through waypoint must not wait for stationary tiles or pause the recorder.
    const arrived=()=>recorder.current?.pauseAfterFrame();
    if(seconds>0){
      recorder.current?.resume();
      if(!toChain)map.once('moveend',arrived);
    }
    map.easeTo({...s.scene.camera,duration:seconds*1000,easing,essential:true});
    const clock=(now:number)=>{
      const dt=Math.min(r.remaining,(now-r.last)/1000);r.remaining=Math.max(0,r.remaining-dt);r.last=now;setElapsed(v=>v+dt);live.current.onFilmed(dt);
      if(!signal.aborted)r.frame=requestAnimationFrame(clock);
    };
    r.frame=requestAnimationFrame(clock);
    try{await settle(signal,toChain);}finally{map.off('moveend',arrived);}
    cancelAnimationFrame(r.frame);
    if(signal.aborted)return;
    if(toChain){void go(r.index+1,true,'chain');return;}
    recorder.current?.resume();
    refreshCredits();
    r.remaining=config.duration;
    hold();
  };
  const go=async(index:number,play=false,transition:boolean|'chain'=false,reload=false)=>{
    const fromChain=transition==='chain';
    const sameView=fromChain && sameMapSettings(live.current.shots[index-1].scene,live.current.shots[index].scene);
    if(!sameView)recorder.current?.pause();
    cancel();
    const r=run.current, signal=r.abort.signal, list=live.current.shots;
    if(!list[index])return false;
    const s=list[index];
    const incoming=live.current.settings.shots[s.id]??DEFAULT_SHOT;
    setElapsed(shotStartTime(list.map(s=>s.id),live.current.settings,index)-(play&&transition&&index>0?incoming.move:0));
    setDirty(false);
    r.needsLoad=true;r.index=index;setActive(index);setStatus('loading');setMessage('');
    try{
      if(!sameView)await live.current.apply(s.scene,signal,reload);
      if(signal.aborted)return false;
      r.needsLoad=false;
      const config=live.current.settings.shots[s.id]??DEFAULT_SHOT;
      if(transition && play) {await move(config.move,signal,fromChain);return !signal.aborted;}
      map.jumpTo(s.scene.camera);
      await settle(signal);
      if(signal.aborted)return false;
      refreshCredits();r.phase='hold';r.remaining=config.duration;
      if(play)hold();else {setStatus('ready');void thumbnail(s.id,signal);}
      return true;
    }catch{fail(signal);return false;}
  };
  const requireApplied=()=>{
    if(!dirty)return false;
    setMessage(translate('변경한 구도·지도 설정을 먼저 현재 구도로 반영해 주세요. 변경을 버리려면 장면을 다시 선택하세요.'));
    return true;
  };
  const start=async()=>{
    if(requireApplied())return;
    if(status==='paused'){
      if(run.current.needsLoad){await go(run.current.index,true);return;}
      setMessage('');
      if(run.current.phase==='move'){
        setStatus('playing');
        try{await move(run.current.remaining,run.current.abort.signal);}catch{fail(run.current.abort.signal);}
      }else {if(run.current.remaining<=0){run.current.remaining=shot.duration;setElapsed(shotStartTime(shots.map(s=>s.id),settings,active));}hold();}
      return;
    }
    if(status==='ended' && !await go(0,false))return;
    setElapsed(shotStartTime(live.current.shots.map(s=>s.id),live.current.settings,run.current.index));
    cancel();
    const signal=run.current.abort.signal;
    try{
      setStatus('loading');await settle(signal);
      if(signal.aborted)return;
      run.current.remaining=(live.current.settings.shots[live.current.shots[run.current.index].id]??DEFAULT_SHOT).duration;hold();
    }catch{fail(signal);}
  };
  const close=async(confirmed=false)=>{
    if(run.current.closing)return;
    if(!confirmed){pause();setExiting(true);return;}
    endRecording();cancel();run.current.closing=true;setStatus('loading');
    await live.current.onClose();
  };
  useEffect(()=>{
    track('media_open',{media_type:'video'});
    let initial=true;
    const resize=()=>{map.resize();setSize({w:map.getContainer().clientWidth,h:map.getContainer().clientHeight});setCustomCrop(null);if(initial){initial=false;void go(0);}else {pause();const id=live.current.shots[run.current.index]?.id;if(id)void thumbnail(id,run.current.abort.signal);}};
    const observer=new ResizeObserver(resize);observer.observe(map.getContainer());
    const interaction=()=>{if(['playing','loading','ended'].includes(live.current.status))pause(true);};
    const canvas=map.getCanvas();
    canvas.addEventListener('pointerdown',interaction);canvas.addEventListener('wheel',interaction,{passive:true});canvas.addEventListener('touchstart',interaction,{passive:true});
    const hidden=()=>{if(document.hidden)pause();};
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();if(importOpen.current)setImporting(false);else void close();return;}
      if((e.target as HTMLElement)?.matches('input,select,textarea,button'))return;
      if(e.code==='Space'){e.preventDefault();if(live.current.status==='playing')pause();else document.querySelector<HTMLButtonElement>('.film-play')?.click();}
    };
    const mapError=()=>{if(!run.current.closing)fail(run.current.abort.signal);};
    window.addEventListener('resize',resize);window.addEventListener('keydown',key,true);document.addEventListener('visibilitychange',hidden);map.on('error',mapError);map.on('idle',refreshCredits);
    return()=>{observer.disconnect();requestAnimationFrame(()=>map.resize());endRecording();cancel();window.removeEventListener('resize',resize);window.removeEventListener('keydown',key,true);document.removeEventListener('visibilitychange',hidden);canvas.removeEventListener('pointerdown',interaction);canvas.removeEventListener('wheel',interaction);canvas.removeEventListener('touchstart',interaction);map.off('error',mapError);map.off('idle',refreshCredits);};
  },[]);
  useEffect(()=>{
    const changed=()=>{if(run.current.playing || live.current.status==='loading' || live.current.status==='playing' || live.current.status==='ended')return;const scene=capture(), camera=scene.camera, saved=current?.scene;setDirty(!!saved && ([...camera.center,camera.zoom,camera.bearing,camera.pitch].some((n,i)=>Math.abs(n-[...saved.camera.center,saved.camera.zoom,saved.camera.bearing,saved.camera.pitch][i])>0.00001) || scene.terrain!==saved.terrain || scene.basemap!==saved.basemap || scene.analysis!==saved.analysis || Object.keys(scene.layers).some(key=>scene.layers[key as keyof typeof scene.layers]!==saved.layers[key as keyof typeof saved.layers])));};
    map.on('moveend',changed);changed();return()=>{map.off('moveend',changed);};
  },[map,current,capture]);
  const saveVideo=async()=>{
    if(requireApplied())return;
    if(!supported){setMessage(translate('이 브라우저는 H.264 MP4 저장을 지원하지 않습니다. 다른 브라우저를 사용해 주세요.'));return;}
    setStage('export');
    if(unlimited){setMessage(translate('영상 저장하려면 모든 장면의 유지 시간을 정하세요.'));return;}
    exportActive.current=true;
    track('media_export',{action:'generate',media_type:'video',export_method:mobile?'share':'download',result:'start'});
    if(!await go(0)){finishExport('error','map_load_failed');return;}
    try{
      setElapsed(0);
      setStatus('loading');
      recorder.current=await recordFilm(map,crop,translate('참고용 경계 · 추정 경계 포함'),run.current.abort.signal,()=>fail(run.current.abort.signal),showCredits,file=>{finishExport('generated');if(mobile)setSavedFile(file);else {try{downloadMedia(file);}catch{setMessage(translate('이 브라우저에서 영상을 저장하지 못했습니다. 촬영 영역을 넓히거나 다른 브라우저에서 시도해 주세요.'));}}});
      setRecording(true);hold();
    }catch{finishExport('error','video_encode_failed');setStatus('ready');setMessage(translate('이 브라우저에서 영상을 저장하지 못했습니다. 촬영 영역을 넓히거나 다른 브라우저에서 시도해 주세요.'));}
  };
  const saveSettings=(next:FilmSettings)=>{
    pause();run.current.phase='hold';run.current.remaining=(next.shots[current?.id]??DEFAULT_SHOT).duration;setSettings(next);setStatus('ready');
    setMessage('');
  };
  const change=(patch:Partial<ShotSettings>)=>saveSettings({...settings,shots:{...settings.shots,[current.id]:{...shot,...patch}}});
  const reorder=(offset:number,index=active)=>{
    const ids=shots.map(s=>s.id),target=index+offset;if(target<0||target>=ids.length)return;
    [ids[index],ids[target]]=[ids[target],ids[index]];
    pause();setShots(ids.map(id=>shots.find(s=>s.id===id)!));const selected=ids.indexOf(current.id);run.current.index=selected;setActive(selected);
  };
  const dropScene=(target:string)=>{
    const from=draggedScene.current;draggedScene.current=null;if(!from||from===target)return;
    const ids=shots.map(s=>s.id),targetIndex=ids.indexOf(target);ids.splice(ids.indexOf(from),1);ids.splice(targetIndex,0,from);
    pause();setShots(ids.map(id=>shots.find(s=>s.id===id)!));const index=ids.indexOf(current.id);run.current.index=index;setActive(index);
  };
  const removeScene=(id=current.id)=>{
    pause();
    const remaining=shots.filter(s=>s.id!==id),index=Math.max(0,remaining.findIndex(s=>s.id===current?.id));
    if(id===current?.id)selectionAfterDelete.current=remaining[index]?.id??null;
    setShots(remaining);run.current.index=index;setActive(index);setStatus('ready');
  };
  useEffect(()=>{
    const id=selectionAfterDelete.current;if(!id)return;
    selectionAfterDelete.current=null;const index=shots.findIndex(s=>s.id===id);if(index>=0)void go(index,false,true);
  },[shots]);
  const overwrite=()=>{
    pause();
    setShots(shots.map(s=>s.id===current.id?{...s,scene:capture()}:s));setDirty(false);
    void thumbnail(current.id,run.current.abort.signal);
    setMessage(translate('현재 구도를 장면에 저장했습니다.'));
  };
  const chooseRatio=(ratio:FilmRatio)=>{setCustomCrop(null);saveSettings({...settings,ratio});};
  const editSize=(axis:'w'|'h',value:number)=>{
    if(!Number.isFinite(value)||value<1)return;
    pause();
    const next=resizeCrop(crop,'se',axis==='w'?value-crop.w:0,axis==='h'?value-crop.h:0,size.w,size.h,0);
    setCustomCrop(next);saveSettings({...settings,ratio:'free'});
  };
  const addShot=(source?:SavedScene)=>{
    pause();const id=crypto.randomUUID();
    setShots(old=>[...old,{id,name:source?.name??translate('현재 지도'),scene:structuredClone(source?.scene??capture())}]);
    const sourceSettings=source && scenes.folders.find(f=>f.id===source.folderId)?.film?.shots[source.id];
    if(sourceSettings)setSettings(old=>({...old,shots:{...old.shots,[id]:{...sourceSettings}}}));
    selectionAfterDelete.current=id;setImporting(false);
  };
  return <div className="filming-ui" data-status={status} onKeyDown={e=>e.stopPropagation()}>
    <header className="film-topbar"><strong className="film-brand">WineGIS</strong>
      <nav aria-label={translate('영상 만들기')}>
        <button aria-current={stage==='compose'?'step':undefined} onClick={()=>{pause();setStage('compose');document.querySelector<HTMLButtonElement>('.film-scene-pick')?.focus();}}>1 <span>{translate('장면 구성')}</span></button>
        <button aria-current={stage==='preview'?'step':undefined} disabled={!current||recording} onClick={()=>{setStage('preview');void start();}}>2 <span>{translate('미리보기')}</span></button>
        <button aria-current={stage==='export'?'step':undefined} onClick={()=>{setStage('export');document.querySelector<HTMLButtonElement>('.film-export')?.focus();}}>3 <span>{translate('MP4 저장')}</span></button>
      </nav>
      <button onClick={()=>void close()}>{translate('지도 돌아가기')}</button>
    </header>
    <div className="film-map-overlay">
    <div className={'film-crop'+(cropOff?' film-crop-off':'')} style={{left:crop.x,top:crop.y,width:crop.w,height:crop.h}}>
      {!cropOff && !recording && <><button className="film-frame-move" aria-label={translate('촬영 영역 이동')} onPointerDown={e=>dragCrop(e)} onPointerMove={moveFrame} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>⠿ {translate('영역 이동')}</button><button className="film-frame-resize" aria-label={translate('촬영 영역 크기 변경')} onPointerDown={e=>dragCrop(e,true)} onPointerMove={moveFrame} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} /></>}
      {showCredits && <div className="film-credits">WineGIS · {translate('참고용 경계 · 추정 경계 포함')} · {credits}</div>}
    </div>
    </div>
    <aside className="film-panel" aria-label={translate('촬영 설정')}>
      <h2>{translate('영상 설정')}</h2>
      {current && <div className="film-dirty">
        <strong>{active+1}. {current.name}</strong>
        <button onClick={overwrite} disabled={recording||!dirty||status==='loading'||status==='playing'}>{translate('현재 구도로 반영')}</button>
        <span>{translate(dirty?'구도·지도 설정이 변경되었습니다. 반영하면 선택 장면에 저장됩니다.':'지도 이동·확대 또는 지도 설정을 변경한 뒤 반영하세요.')}</span>
      </div>}
      <fieldset disabled={recording}>
      <details className="film-section film-map-settings" open><summary>{translate('지도 설정')}</summary><div onChangeCapture={()=>pause()} onClickCapture={()=>{if(live.current.status==='playing'||live.current.status==='loading'||live.current.status==='ended')pause();}}>{mapSettings}</div></details>
      <section className="film-section"><h3>{translate('촬영 영역')}</h3><div className="film-ratios">{(['screen','free','16:9','9:16','1:1'] as FilmRatio[]).map(r=><button key={r} aria-pressed={settings.ratio===r} onClick={()=>chooseRatio(r)}>{r==='screen'?translate('현재 화면'):r==='free'?translate('자유'):r}</button>)}</div>
      {settings.ratio==='free' && <div className="film-dimensions"><label>{translate('가로')}<input aria-label={translate('촬영 영역 가로')} type="number" min="64" max={size.w-crop.x} value={Math.round(crop.w)} onChange={e=>editSize('w',Number(e.target.value))}/></label><span>×</span><label>{translate('세로')}<input aria-label={translate('촬영 영역 세로')} type="number" min="64" max={size.h-crop.y} value={Math.round(crop.h)} onChange={e=>editSize('h',Number(e.target.value))}/></label><small>px</small></div>}
      <p>{translate(cropOff?'영역 제한 없이 전체 지도 화면을 사용합니다.':'손잡이로 이동하고, 모서리로 크기를 조절하세요.')}</p>

      </section>
      {current && <section className="film-section"><h3>{translate('선택한 장면')}</h3>
      <div className="film-segment"><button aria-pressed={!shot.rotate} onClick={()=>change({rotate:false})}>{translate('고정')}</button><button aria-pressed={shot.rotate} onClick={()=>change({rotate:true})}>{translate('계속 회전')}</button></div>
      {shot.rotate && <>
        <div className="film-segment film-directions"><button aria-pressed={shot.direction===1} onClick={()=>change({direction:1})}>{translate('시계 방향')}</button><button aria-pressed={shot.direction===-1} onClick={()=>change({direction:-1})}>{translate('반시계 방향')}</button></div>
        <label>{translate('회전 속도')} · {shot.speed}°/{translate('초')}<input aria-label={translate('회전 속도')} type="range" min="1" max="30" value={shot.speed} onChange={e=>change({speed:Number(e.target.value)})}/></label>
      </>}
      <div className="film-timing">
      {active>0 && <label>{translate('장면 전환 시간')}<div><SecondsInput key={current.id+'-move'} label={translate('장면 전환 시간')} min={0} max={60} value={shot.move} onChange={move=>change({move})}/><span>{translate('초')}</span></div></label>}
      <label>{translate('장면 유지 시간')}<div><SecondsInput key={current.id+'-duration'} label={translate('장면 유지 시간')} min={0} max={600} disabled={shot.unlimited} value={shot.duration} onChange={duration=>change({duration})}/><span>{translate('초')}</span></div></label>
      </div><label className="film-check"><input type="checkbox" checked={shot.unlimited} onChange={e=>change({unlimited:e.target.checked})}/>{translate('무제한 · 다음 장면을 누를 때까지')}</label>
      <p>{translate('전환은 이전 장면에서 이동하는 시간, 유지는 도착 후 머무르는 시간입니다.')}</p>
      </section>}
      <section className="film-section">      <label className="film-check"><input type="checkbox" checked={showCredits} onChange={e=>setShowCredits(e.target.checked)}/>{translate('출처 표시')}</label>
      <p>{translate('미리보기와 저장 영상에 적용됩니다. 공개 시 필요한 출처는 게시물이나 설명란에 별도로 표기해 주세요.')}</p></section>
</fieldset>

      <div className="film-save-section">{savedFile ? <MediaSave file={savedFile} className="film-export"/> : <button className="film-export" aria-label={recording?translate('영상 생성 취소'):undefined} disabled={!current||status==='loading'||!supported} onClick={()=>recording?pause():void saveVideo()}>{recording ? `${translate('영상 생성 중')} ${Math.min(100,Math.round(elapsed/(total||1)*100))}% · ${translate('취소')}` : translate(mobile?'영상 만들기':'MP4 저장')}</button>}
      <small>{outputSize.w} × {outputSize.h} · H.264 · MP4</small><p>{translate('미리보기는 파일을 만들지 않습니다.')}</p>
      {!supported && <p role="alert">{translate('이 브라우저는 H.264 MP4 저장을 지원하지 않습니다. 다른 브라우저를 사용해 주세요.')}</p>}</div>
    </aside>
    {message && <div className="film-message" role={status==='error'?'alert':'status'}>{message}</div>}
    <div className="film-transport">
      <div className="film-progress"><progress aria-label={translate('재생 진행률')} value={Math.min(elapsed,total)} max={total||1}/><span>{Number(elapsed.toFixed(2))}s / {unlimited?'∞':Number(total.toFixed(2))+'s'}{recording?' · '+translate('영상 생성 중'):''}</span></div>
      <button disabled={!current||recording} onClick={()=>{setElapsed(0);void go(0);}}>{translate('처음부터')}</button>
      <button className="film-play" disabled={!current||status==='loading'||recording} onClick={()=>{setStage('preview');if(status==='playing')pause();else if(status==='error')void go(active,false,false,true);else void start();}}>{translate(status==='playing'?'일시정지':status==='error'?'재시도':'미리보기')}</button>
      <button disabled={!current||recording||active===shots.length-1} onClick={()=>void go(active+1,status==='playing',true)}>{translate('다음 장면')}</button>
      <span>{shots.length?active+1:0} / {shots.length} · {translate(status==='loading'?'지도 불러오는 중':status==='ended'?'재생 완료':status==='paused'?'일시정지':status==='playing'?'재생 중':'촬영 준비')}</span>
    </div>
    <section className="film-strip" aria-label={translate('장면 구성')}>
      <ol aria-label={translate('영상 장면')}>{shots.map((s,i)=><li className={i===active?'active':''} key={s.id} draggable={!recording} onDragStart={e=>{draggedScene.current=s.id;e.dataTransfer.setData('text/plain',s.id);}} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();dropScene(s.id);}}>
        <button className="film-grip" disabled={recording} aria-label={translate('장면 순서 변경')} title={translate('드래그하거나 방향키로 순서를 변경하세요.')} onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();reorder(e.key==='ArrowUp'?-1:1,i);}}}>⠿</button>
        <button className="film-scene-pick" disabled={recording} aria-current={i===active?'step':undefined} onClick={()=>{setStage('compose');endRecording();void go(i,false,true);}}>{thumbnails[s.id] ? <img src={thumbnails[s.id]} alt=""/> : <span className="film-thumb-pending">{translate('장면을 선택하면 미리보기가 표시됩니다.')}</span>}<b>{s.name}</b><small>{String(i+1).padStart(2,'0')} · {(settings.shots[s.id]??DEFAULT_SHOT).duration}{translate('초')}</small></button>
        <button className="film-delete" disabled={recording} aria-label={translate('장면 삭제')+': '+s.name} onClick={()=>removeScene(s.id)}>×</button>
      </li>)}</ol>
      <div className="film-strip-actions"><button disabled={recording} onClick={()=>addShot()}>{translate('현재 화면 추가')}</button><button disabled={recording} onClick={()=>{pause();setImporting(true);}}>{translate('저장 장면 가져오기')}</button><small>{translate('원본 보관 장면은 변경되지 않습니다.')}</small></div>
    </section>
    {importing && <dialog ref={importDialog} className="film-import" aria-label={translate('저장 장면 가져오기')} onCancel={e=>{e.preventDefault();setImporting(false);}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setImporting(false);}}}>
      <header><h2>{translate('저장 장면 가져오기')}</h2><button autoFocus onClick={()=>setImporting(false)}>{translate('닫기')}</button></header>
      {scenes.saved.length===0 && <p>{translate('저장한 장면이 없습니다. 현재 화면을 추가해 주세요.')}</p>}
      {scenes.saved.map(s=><button key={s.id} onClick={()=>addShot(s)}><strong>{s.name}</strong><small>{scenes.folders.find(f=>f.id===s.folderId)?.name??translate('미분류')}</small></button>)}
    </dialog>}
    {exiting && <dialog {...dialogDismiss(()=>setExiting(false))} ref={exitDialog} className="film-import" onCancel={e=>{e.preventDefault();setExiting(false);}} aria-label={translate('영상 편집 종료')}>
      <p>{translate('영상 편집을 종료할까요? 이 편집 내용은 보관함에 저장되지 않습니다.')}</p>
      <button autoFocus onClick={()=>setExiting(false)}>{translate('계속 편집')}</button><button onClick={()=>void close(true)}>{translate('종료')}</button>
    </dialog>}
    <span className="sr-only">{locale}</span>
  </div>;
}
