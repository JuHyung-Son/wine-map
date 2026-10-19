import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import { translate, useLocale } from '../locale';
import { DEFAULT_FILM, DEFAULT_SHOT, filmCrop, turnBearing, type FilmSettings, type ShotSettings, type FilmRatio } from '../filming';
import { recordFilm } from '../filmRecording';
import { mapCredits, moveCrop, resizeCrop, type Crop } from '../mapExport';
import type { Scene } from '../scenes';
import type { ScenesState } from './Scenes';

export function waitForFilmMap(map: MLMap, signal: AbortSignal): Promise<void> {
  return new Promise((resolve,reject)=>{
    let stable=0;
    const clean=()=>{clearInterval(timer);clearTimeout(timeout);map.off('error',fail);signal.removeEventListener('abort',fail);};
    const fail=()=>{clean();reject(new Error('map'));};
    const timer=setInterval(()=>{
      if(map.loaded() && map.areTilesLoaded() && !map.isMoving()) {
        if(++stable>=3){clean();resolve();}
      } else stable=0;
    },100);
    const timeout=setTimeout(fail,30000);
    map.on('error',fail);signal.addEventListener('abort',fail);
    if(signal.aborted) fail();
  });
}
type Status='ready'|'loading'|'playing'|'paused'|'ended'|'error';
export function Filming({map,scenes,folderId,apply,capture,onClose}:{
  map:MLMap;scenes:ScenesState;folderId:string;apply:(scene:Scene,signal:AbortSignal,reload?:boolean)=>Promise<void>;capture:()=>Scene;onClose:()=>Promise<void>;
}) {
  const locale=useLocale();
  const folder=scenes.folders.find(f=>f.id===folderId)!;
  const shots=scenes.saved.filter(s=>s.folderId===folderId);
  const [settings,setSettings]=useState<FilmSettings>(folder.film ?? DEFAULT_FILM);
  const [active,setActive]=useState(0),[status,setStatus]=useState<Status>('ready'),[screen,setScreen]=useState(false),[panel,setPanel]=useState(true);
  const [message,setMessage]=useState(''),[credits,setCredits]=useState(''),[controls,setControls]=useState(true);
  const [size,setSize]=useState({w:innerWidth,h:innerHeight});
  const run=useRef({index:0,phase:'hold' as 'move'|'hold',remaining:0,last:0,frame:0,abort:new AbortController(),playing:false,closing:false,needsLoad:false});
  const live=useRef({settings,shots,status,screen,apply,capture,onClose});
  live.current={settings,shots,status,screen,apply,capture,onClose};
  const hideTimer=useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const current=shots[active], shot=settings.shots[current?.id] ?? DEFAULT_SHOT;
  const [customCrop,setCustomCrop]=useState<Crop|null>(null),[cropOff,setCropOff]=useState(false);
  const [elapsed,setElapsed]=useState(0),[recording,setRecording]=useState(false),[dirty,setDirty]=useState(false);
  const recorder=useRef<Awaited<ReturnType<typeof recordFilm>>|null>(null);
  const drag=useRef<{x:number;y:number;crop:Crop;resize:boolean}|null>(null);
  const draggedScene=useRef<string|null>(null);
  const crop=cropOff?{x:0,y:0,w:size.w,h:size.h}:customCrop??filmCrop(size.w,size.h,settings.ratio);
  const total=shots.reduce((sum,s,i)=>{const c=settings.shots[s.id]??DEFAULT_SHOT;return sum+c.duration+(i?c.move:0);},0);
  const unlimited=shots.some(s=>(settings.shots[s.id]??DEFAULT_SHOT).unlimited);
  const endRecording=(save=false)=>{recorder.current?.stop(save);recorder.current=null;setRecording(false);};
  const dragCrop=(e:PointerEvent<HTMLButtonElement>,resize=false)=>{
    pause();e.currentTarget.setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,crop,resize};
  };
  const moveFrame=(e:PointerEvent<HTMLButtonElement>)=>{
    const d=drag.current;if(!d)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    setCustomCrop(d.resize?resizeCrop(d.crop,'se',dx,dy,size.w,size.h,d.crop.w/d.crop.h):moveCrop(d.crop,dx,dy,size.w,size.h));
  };
  const cancel=()=>{
    const r=run.current;r.playing=false;cancelAnimationFrame(r.frame);r.abort.abort();r.abort=new AbortController();map.stop();
  };
  const pause=(manual=false)=>{
    if(run.current.closing)return;
    endRecording();cancel();setStatus('paused');setControls(true);
    if(manual)setMessage(translate('지도 조작으로 일시정지했습니다. 저장된 구도는 바뀌지 않았습니다.'));
  };
  const fail=(signal:AbortSignal)=>{
    if(signal.aborted || run.current.closing)return;
    endRecording();cancel();setStatus('error');setControls(true);setMessage(translate('지도를 불러오지 못했습니다. 재시도하거나 촬영을 종료해 주세요.'));
  };
  const refreshCredits=()=>{try{setCredits(mapCredits(map));}catch{/* style is switching */}};
  const hold=()=>{
    const r=run.current;
    r.phase='hold';r.playing=true;r.last=performance.now();setStatus('playing');setMessage('');
    const tick=(now:number)=>{
      if(!r.playing)return;
      const dt=(now-r.last)/1000;r.last=now;
      const s=live.current.shots[r.index], config=live.current.settings.shots[s.id] ?? DEFAULT_SHOT;
      const seconds=config.unlimited?dt:Math.min(dt,r.remaining);setElapsed(v=>v+seconds);
      if(config.rotate) map.setBearing(turnBearing(map.getBearing(),seconds,config));
      if(!config.unlimited)r.remaining=Math.max(0,r.remaining-dt);
      if(!config.unlimited && r.remaining===0) {
        r.playing=false;
        if(r.index+1<live.current.shots.length)void go(r.index+1,true,true);
        else {endRecording(true);setStatus('ended');setControls(true);}
        return;
      }
      r.frame=requestAnimationFrame(tick);
    };
    r.frame=requestAnimationFrame(tick);
  };
  const move=async(seconds:number,signal:AbortSignal,playAfter=true)=>{
    const r=run.current,s=live.current.shots[r.index];
    setStatus('playing');r.phase='move';r.remaining=seconds;r.last=performance.now();
    map.easeTo({...s.scene.camera,duration:seconds*1000,easing:t=>t,essential:true});
    const clock=(now:number)=>{
      const dt=Math.min(r.remaining,(now-r.last)/1000);r.remaining=Math.max(0,r.remaining-dt);r.last=now;if(playAfter)setElapsed(v=>v+dt);
      if(!signal.aborted)r.frame=requestAnimationFrame(clock);
    };
    r.frame=requestAnimationFrame(clock);
    await waitForFilmMap(map,signal);
    cancelAnimationFrame(r.frame);
    if(signal.aborted)return;
    refreshCredits();
    r.remaining=(live.current.settings.shots[s.id]??DEFAULT_SHOT).duration;
    if(playAfter)hold();else setStatus('ready');
  };
  const go=async(index:number,play=false,transition=false,reload=false)=>{
    recorder.current?.pause();cancel();
    const r=run.current, signal=r.abort.signal, list=live.current.shots;
    if(!list[index])return false;
    const s=list[index];
    r.needsLoad=true;r.index=index;setActive(index);setStatus('loading');setMessage('');
    try{
      await live.current.apply(s.scene,signal,reload);
      if(signal.aborted)return false;
      r.needsLoad=false;
      const config=live.current.settings.shots[s.id]??DEFAULT_SHOT;
      recorder.current?.resume();
      if(transition) {await move(config.move,signal,play);return !signal.aborted;}
      map.easeTo({...s.scene.camera,duration:900,essential:true});
      await waitForFilmMap(map,signal);
      if(signal.aborted)return false;
      refreshCredits();r.phase='hold';r.remaining=config.duration;
      if(play)hold();else setStatus('ready');
      return true;
    }catch{fail(signal);return false;}
  };
  const start=async()=>{
    if(status==='paused'){
      if(run.current.needsLoad){await go(run.current.index,true);return;}
      setMessage('');
      if(run.current.phase==='move'){
        setStatus('playing');
        try{await move(run.current.remaining,run.current.abort.signal);}catch{fail(run.current.abort.signal);}
      }else hold();
      return;
    }
    if(status==='ended' && !await go(0,false))return;
    setElapsed(live.current.shots.slice(0,run.current.index).reduce((sum,s,i)=>{const c=live.current.settings.shots[s.id]??DEFAULT_SHOT;return sum+c.duration+(i?c.move:0);},0));
    cancel();
    const signal=run.current.abort.signal;
    try{
      setStatus('loading');await waitForFilmMap(map,signal);
      if(signal.aborted)return;
      run.current.remaining=(live.current.settings.shots[live.current.shots[run.current.index].id]??DEFAULT_SHOT).duration;hold();
    }catch{fail(signal);}
  };
  const close=async()=>{
    if(run.current.closing)return;
    endRecording();cancel();run.current.closing=true;setStatus('loading');
    await live.current.onClose();
  };
  useEffect(()=>{
    void go(0);
    const resize=()=>{setSize({w:innerWidth,h:innerHeight});setCustomCrop(null);pause();};
    const interaction=()=>{if(['playing','loading'].includes(live.current.status))pause(true);};
    const canvas=map.getCanvas();
    canvas.addEventListener('pointerdown',interaction);canvas.addEventListener('wheel',interaction,{passive:true});canvas.addEventListener('touchstart',interaction,{passive:true});
    const hidden=()=>{if(document.hidden)pause();};
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){e.preventDefault();void close();return;}
      if((e.target as HTMLElement)?.matches('input,select,textarea,button'))return;
      if(e.code==='Space'){e.preventDefault();if(live.current.status==='playing')pause();else document.querySelector<HTMLButtonElement>('.film-play')?.click();}
    };
    const mapError=()=>{if(!run.current.closing)fail(run.current.abort.signal);};
    window.addEventListener('resize',resize);window.addEventListener('keydown',key,true);document.addEventListener('visibilitychange',hidden);map.on('error',mapError);map.on('idle',refreshCredits);
    return()=>{endRecording();cancel();clearTimeout(hideTimer.current);window.removeEventListener('resize',resize);window.removeEventListener('keydown',key,true);document.removeEventListener('visibilitychange',hidden);canvas.removeEventListener('pointerdown',interaction);canvas.removeEventListener('wheel',interaction);canvas.removeEventListener('touchstart',interaction);map.off('error',mapError);map.off('idle',refreshCredits);};
  },[]);
  useEffect(()=>{
    const changed=()=>{const camera=capture().camera, saved=current?.scene.camera;setDirty(!!saved && JSON.stringify(camera)!==JSON.stringify(saved));};
    map.on('moveend',changed);changed();return()=>{map.off('moveend',changed);};
  },[map,current,capture]);
  const saveVideo=async()=>{
    if(unlimited){setMessage(translate('영상 저장하려면 모든 장면의 유지 시간을 정하세요.'));return;}
    if(!await go(0))return;
    try{
      setElapsed(0);
      setStatus('loading');
      recorder.current=await recordFilm(map,crop,translate('참고용 경계 · 추정 경계 포함'),run.current.abort.signal,()=>fail(run.current.abort.signal));
      setRecording(true);hold();
    }catch{setStatus('ready');setMessage(translate('이 브라우저에서 영상을 저장하지 못했습니다. 촬영 영역을 넓히거나 다른 브라우저에서 시도해 주세요.'));}
  };
  const saveSettings=(next:FilmSettings)=>{
    pause();run.current.phase='hold';run.current.remaining=(next.shots[current.id]??DEFAULT_SHOT).duration;setSettings(next);setStatus('ready');
    setMessage(scenes.setFilm(folderId,next)?'':translate('설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
  };
  const change=(patch:Partial<ShotSettings>)=>saveSettings({...settings,shots:{...settings.shots,[current.id]:{...shot,...patch}}});
  const reorder=(offset:number)=>{
    const ids=shots.map(s=>s.id),target=active+offset;if(target<0||target>=ids.length)return;
    [ids[active],ids[target]]=[ids[target],ids[active]];
    pause();if(scenes.reorder(ids)){run.current.index=target;setActive(target);}else setMessage(translate('설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
  };
  const dropScene=(target:string)=>{
    const from=draggedScene.current;draggedScene.current=null;if(!from||from===target)return;
    const ids=shots.map(s=>s.id),targetIndex=ids.indexOf(target);ids.splice(ids.indexOf(from),1);ids.splice(targetIndex,0,from);
    pause();if(scenes.reorder(ids)){const index=ids.indexOf(current.id);run.current.index=index;setActive(index);}
  };
  const removeScene=()=>{
    pause();if(!confirm(translate('이 장면을 삭제할까요?')))return;
    if(scenes.remove(current.id)){run.current.index=0;setActive(0);setStatus('ready');}else setMessage(translate('설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
  };
  const overwrite=()=>{
    pause();
    setMessage(scenes.updateShot(current.id,capture())?translate('현재 구도를 장면에 저장했습니다.'):translate('설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));
  };
  return <div className={'filming-ui'+(screen?' filming-screen':'')} data-status={status} onKeyDown={e=>e.stopPropagation()}>
    <div className="film-crop" style={{left:crop.x,top:crop.y,width:crop.w,height:crop.h}}>
      {!cropOff && !recording && <><button className="film-frame-move" aria-label={translate('촬영 영역 이동')} onPointerDown={e=>dragCrop(e)} onPointerMove={moveFrame} onPointerUp={()=>{drag.current=null;}}>{translate('영역 이동')}</button><button className="film-frame-resize" aria-label={translate('촬영 영역 크기 변경')} onPointerDown={e=>dragCrop(e,true)} onPointerMove={moveFrame} onPointerUp={()=>{drag.current=null;}}>↘</button></>}
      <div className="film-credits">WineGIS · {translate('참고용 경계 · 추정 경계 포함')} · {credits}</div>
    </div>
    {!screen && <button className="film-settings-toggle" onClick={()=>setPanel(!panel)}>{translate(panel?'설정 닫기':'촬영 설정')}</button>}
    {!screen && panel && <aside className="film-panel" aria-label={translate('촬영 설정')}>
      <small>{translate('촬영할 폴더')}</small><h2>{folder.name}</h2>
      <fieldset disabled={recording}><ol>{shots.map((s,i)=><li key={s.id} draggable onDragStart={()=>{draggedScene.current=s.id;}} onDragOver={e=>e.preventDefault()} onDrop={()=>dropScene(s.id)}><button aria-current={i===active?'step':undefined} onClick={()=>{endRecording();void go(i,false,true);}}>{String(i+1).padStart(2,'0')}　{s.name}</button></li>)}</ol>
      <div className="film-row"><button disabled={!active} onClick={()=>reorder(-1)}>{translate('위로')}</button><button disabled={active===shots.length-1} onClick={()=>reorder(1)}>{translate('아래로')}</button></div>
      <button onClick={()=>{pause();if(scenes.save(translate('새 촬영 장면'),capture(),folderId)){run.current.index=0;run.current.phase='hold';run.current.remaining=DEFAULT_SHOT.duration;setActive(0);setStatus('ready');}else setMessage(translate('설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'));}}>{translate('현재 화면을 장면으로 추가')}</button>
      {current && <button onClick={removeScene}>{translate('장면 삭제')}</button>}
      {current && <>
      {active>0 && <label className="film-row">{translate('장면 전환 시간')}<input aria-label={translate('장면 전환 시간')} type="number" min="0" max="60" value={shot.move} onChange={e=>change({move:Math.max(0,Math.min(60,Number(e.target.value)))})}/>{translate('초')}</label>}
      <p>{translate('전환 시간은 이전 장면에서 도착하기까지, 유지 시간은 도착 후 머무르거나 회전하는 시간입니다. 전환을 0초로 설정하면 즉시 이동합니다.')}</p>
      <h3>{translate('장면 동작')}</h3>
      <div className="film-segment"><button aria-pressed={!shot.rotate} onClick={()=>change({rotate:false})}>{translate('고정')}</button><button aria-pressed={shot.rotate} onClick={()=>change({rotate:true})}>{translate('계속 회전')}</button></div>
      {shot.rotate && <>
        <h3>{translate('회전 방향')}</h3><div className="film-segment"><button aria-pressed={shot.direction===1} onClick={()=>change({direction:1})}>{translate('시계 방향')}</button><button aria-pressed={shot.direction===-1} onClick={()=>change({direction:-1})}>{translate('반시계 방향')}</button></div>
        <label>{translate('회전 속도')} · {shot.speed}°/{translate('초')}<input aria-label={translate('회전 속도')} type="range" min="1" max="30" value={shot.speed} onChange={e=>change({speed:Number(e.target.value)})}/></label>
      </>}
      <label className="film-row">{translate('장면 유지 시간')}<input aria-label={translate('장면 유지 시간')} type="number" min="1" max="600" disabled={shot.unlimited} value={shot.duration} onChange={e=>change({duration:Math.max(1,Math.min(600,Number(e.target.value)))})}/>{translate('초')}</label>
      <label><input type="checkbox" checked={shot.unlimited} onChange={e=>change({unlimited:e.target.checked})}/>{translate('무제한 · 다음 장면을 누를 때까지')}</label>
      <h3>{translate('촬영 비율')}</h3><div className="film-ratios">{(['screen','16:9','9:16','1:1'] as FilmRatio[]).map(r=><button key={r} aria-pressed={settings.ratio===r} onClick={()=>{setCustomCrop(null);setCropOff(false);saveSettings({...settings,ratio:r});}}>{r==='screen'?translate('현재 화면'):r}</button>)}</div>
      <p>{Math.round(crop.w)} × {Math.round(crop.h)} {translate('미리보기 픽셀 · 브라우저 크기와 촬영 영역에 따라 달라집니다.')}</p>
      <button onClick={()=>{pause();setCropOff(!cropOff);}}>{translate(cropOff?'촬영 영역 표시':'촬영 영역 해제')}</button>
      <button disabled={!dirty} className="film-overwrite" onClick={overwrite}>{translate('이 화면으로 유지')}</button>
      <p>{translate('미리보기는 저장하지 않습니다. 영상 저장은 첫 장면부터 재생한 결과를 파일로 내려받습니다.')}</p></>}</fieldset>
    </aside>}
    {message && <div className="film-message" role={status==='error'?'alert':'status'}>{message}{screen && status==='paused' && <button onClick={overwrite}>{translate('이 화면으로 유지')}</button>}</div>}
    {controls && <div className="film-transport">
      <div className="film-progress"><progress aria-label={translate('재생 진행률')} value={Math.min(elapsed,total)} max={total||1}/><span>{Math.floor(elapsed)}s / {unlimited?'∞':Math.ceil(total)+'s'}{recording?' · '+translate('영상 생성 중'):''}</span></div>
      <span>{shots.length?active+1:0} / {shots.length} · {translate(status==='loading'?'지도 불러오는 중':status==='ended'?'재생 완료':status==='paused'?'일시정지':status==='playing'?'재생 중':'촬영 준비')}</span>
      <button disabled={!current||recording} onClick={()=>{setElapsed(0);void go(0);}}>{translate('처음부터')}</button>
      <button className="film-play" disabled={!current||status==='loading'||recording} onClick={()=>status==='playing'?pause():status==='error'?void go(active,false,false,true):void start()}>{translate(status==='playing'?'일시정지':status==='error'?'재시도':'미리보기')}</button>
      <button disabled={!current||recording||active===shots.length-1} onClick={()=>void go(active+1,status==='playing',true)}>{translate('다음 장면')}</button>
      <button disabled={!current||status==='loading'} onClick={()=>recording?pause():void saveVideo()}>{translate(recording?'영상 생성 취소':'영상 저장')}</button>
      {!screen && <button disabled={!current||recording} onClick={()=>{pause();setStatus('ready');run.current.phase='hold';run.current.remaining=shot.duration;setScreen(true);setMessage('');}}>{translate('촬영 화면')}</button>}
      {screen && <button onClick={()=>{pause();setScreen(false);}}>{translate('촬영 설정')}</button>}
      <button onClick={()=>void close()}>{translate('종료')}</button>
    </div>}
    <span className="sr-only">{locale}</span>
  </div>;
}
