import {track,pinCountBucket} from '../analytics';
import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {Marker, type MapMouseEvent, type Map as MLMap} from 'maplibre-gl';
import {translate, useLocale} from '../locale';
import {ANNOTATIONS_KEY, type Annotation} from '../annotations';

const pinSVG='<svg viewBox="0 0 32 40" aria-hidden="true"><path d="M16 38S3 24 3 15a13 13 0 0 1 26 0c0 9-13 23-13 23Z" fill="currentColor" stroke="white" stroke-width="2"/><circle cx="16" cy="15" r="5" fill="white"/></svg>';
export function Annotations({map,pins,setPins,shared,onPersonal,setPicking,onOpen,onShare,otherSelection}: {
  map:MLMap|null; pins:Annotation[]; setPins:(pins:Annotation[])=>void;
  shared:boolean; onPersonal:()=>void; setPicking:(value:boolean)=>void;
  onOpen:()=>void; onShare:()=>void; otherSelection:string;
}) {
  const locale=useLocale();
  const [draft,setDraft]=useState<Annotation|null>(null);
  const [editing,setEditing]=useState(false),[moving,setMoving]=useState(false),[options,setOptions]=useState(false);
  const [menu,setMenu]=useState<{x:number;y:number;position:[number,number]}|null>(null);
  const [error,setError]=useState(false);
  const panel=useRef<HTMLElement>(null);
  const addButton=useRef<HTMLButtonElement|null>(null);
  const startPin=useRef(()=>{});
  startPin.current=()=>{
    if(shared || pins.length>=50)return;
    if(moving){setMoving(false);return;}
    openRef.current();setDraft(null);setMenu(null);setOptions(false);setError(false);setMoving(true);
  };
  useEffect(()=>{
    if(!map)return;
    const el=document.createElement('div');el.className='maplibregl-ctrl maplibregl-ctrl-group annotation-ctrl';
    const button=document.createElement('button');button.type='button';button.className='maplibregl-ctrl-annotation';
    button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Z"/><circle cx="12" cy="9" r="3"/></svg>';
    button.addEventListener('click',()=>startPin.current());el.append(button);addButton.current=button;
    const control={onAdd:()=>el,onRemove:()=>el.remove()};map.addControl(control,'bottom-right');
    return()=>{map.removeControl(control);addButton.current=null;};
  },[map]);
  useEffect(()=>{
    const button=addButton.current;if(!button)return;
    button.title=translate(shared?'공유 지도는 읽기 전용입니다.':pins.length>=50?'위치 표시는 최대 50개까지 저장할 수 있습니다.':moving?'위치 선택 취소':'위치 표시');
    button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(moving));button.disabled=shared || pins.length>=50;
  },[map,locale,shared,pins.length,moving]);
  const openRef=useRef(onOpen);openRef.current=onOpen;
  useLayoutEffect(()=>{
    const element=panel.current,app=element?.closest<HTMLElement>('.app');
    if(!element||!app)return;
    const size=()=>app.style.setProperty('--annotation-sheet-height',element.getBoundingClientRect().height+'px');
    size();const observer=new ResizeObserver(size);observer.observe(element);
    return()=>{observer.disconnect();app.style.removeProperty('--annotation-sheet-height');};
  },[draft?.id,editing,moving]);
  const close=()=>{setDraft(null);setMenu(null);setOptions(false);setMoving(false);setError(false);};
  useEffect(()=>{setPicking(moving || !!menu);return()=>setPicking(false);},[moving,menu,setPicking]);
  useEffect(()=>{if(otherSelection) {setDraft(null);setOptions(false);}},[otherSelection]);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
    document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);
  },[]);
  useEffect(()=>{if(draft && !editing)panel.current?.focus();},[draft,editing]);
  useEffect(()=>{
    if(!map)return;
    const markers=pins.map(pin=>{
      const el=document.createElement('button');el.className='annotation-marker';el.innerHTML=pinSVG;
      el.style.pointerEvents=moving?'none':'';el.disabled=moving;
      el.setAttribute('aria-label',pin.title || translate('마커'));el.setAttribute('aria-pressed',String(draft?.id===pin.id));
      if(draft?.id===pin.id && pin.title){const label=document.createElement('span');label.textContent=pin.title;el.append(label);}
      el.addEventListener('click',e=>{
        e.stopPropagation();openRef.current();setMenu(null);setMoving(false);setOptions(false);setEditing(!shared);setDraft(pin);setError(false);
        track('annotation_action',{action:'open',result:'success',interaction_source:shared?'shared_link':'user'});
      });
      return new Marker({element:el,anchor:'bottom'}).setLngLat(pin.position).addTo(map);
    });
    return()=>markers.forEach(m=>m.remove());
  },[map,pins,draft?.id,locale,shared,moving]);
  useEffect(()=>{
    if(!map)return;
    const canvas=map.getCanvas();let timer:ReturnType<typeof setTimeout>|undefined;
    let start:{x:number;y:number}|null=null;
    const cancel=()=>{clearTimeout(timer);start=null;};
    const show=(x:number,y:number)=>{
      const pos=map.unproject([x,y]);
      setMenu({x:Math.max(8,Math.min(x,canvas.clientWidth-252)),y:Math.max(8,Math.min(y,canvas.clientHeight-104)),position:[pos.wrap().lng,pos.lat]});
      setMoving(false);setOptions(false);
    };
    const context=(e:MapMouseEvent)=>{e.preventDefault();e.originalEvent.preventDefault();cancel();show(e.point.x,e.point.y);};
    const down=(e:TouchEvent)=>{
      cancel();if(e.touches.length!==1)return;
      const rect=canvas.getBoundingClientRect();start={x:e.touches[0].clientX-rect.left,y:e.touches[0].clientY-rect.top};
      const point=start;timer=setTimeout(()=>{map.stop();show(point.x,point.y);},600);
    };
    const move=(e:TouchEvent)=>{if(!start)return;const rect=canvas.getBoundingClientRect();if(e.touches.length!==1 || Math.hypot(e.touches[0].clientX-rect.left-start.x,e.touches[0].clientY-rect.top-start.y)>8)cancel();};
    const key=(e:KeyboardEvent)=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();show(canvas.clientWidth/2,canvas.clientHeight/2);}};
    map.on('contextmenu',context);canvas.addEventListener('touchstart',down,{passive:true});canvas.addEventListener('touchmove',move,{passive:true});canvas.addEventListener('touchend',cancel);canvas.addEventListener('touchcancel',cancel);canvas.addEventListener('keydown',key);
    return()=>{cancel();map.off('contextmenu',context);canvas.removeEventListener('touchstart',down);canvas.removeEventListener('touchmove',move);canvas.removeEventListener('touchend',cancel);canvas.removeEventListener('touchcancel',cancel);canvas.removeEventListener('keydown',key);};
  },[map]);
  useEffect(()=>{
    if(!map || !moving)return;
    map.getCanvas().style.cursor='crosshair';
    const click=(e:MapMouseEvent)=>{
      const position:[number,number]=[e.lngLat.wrap().lng,e.lngLat.lat];
      if(draft){setDraft({...draft,position});setEditing(true);}
      else persist([...pins,{id:crypto.randomUUID(),title:'',memo:'',position}],'create');
      setMoving(false);
    };
    map.on('click',click);return()=>{map.off('click',click);map.getCanvas().style.cursor='';};
  },[map,moving,draft,pins]);
  const persist=(next:Annotation[],action:'create'|'update'|'delete')=>{
    try {localStorage.setItem(ANNOTATIONS_KEY,JSON.stringify(next));setPins(next);setError(false);setEditing(false);setOptions(false);if(action==='delete')setDraft(null);
      track('annotation_action',{action,result:'success',pin_count_bucket:pinCountBucket(next.length),interaction_source:'user'});
    }catch{setError(true);track('annotation_action',{action,result:'error',error_code:'storage_failed',interaction_source:'user'});}
  };
  return <>
    {error && !draft && <p className="annotation-prompt" role="alert">{translate('저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.')}</p>}
    {menu && <><div className="annotation-menu-dismiss" onPointerDown={()=>setMenu(null)}/><div className="annotation-context" role="menu" style={{left:menu.x,top:menu.y}}>
      {shared ? <button role="menuitem" onClick={()=>{close();onPersonal();}}>{translate('내 위치 표시로 돌아가기')}</button> : <button role="menuitem" disabled={pins.length>=50} autoFocus onClick={()=>{
        openRef.current();setDraft(null);persist([...pins,{id:crypto.randomUUID(),title:'',memo:'',position:menu.position}],'create');setMenu(null);
      }}>{translate('이 위치에 마커 추가')}</button>}
      <small>{menu.position.map(v=>v.toFixed(5)).join(', ')}</small>
    </div></>}
    {moving && <div className="annotation-prompt" role="status">{translate('지도에서 위치를 선택하세요.')}<button onClick={()=>setMoving(false)}>{translate('취소')}</button></div>}
    {draft && !moving && <section ref={panel} tabIndex={-1} className="annotation-panel" aria-label={translate('위치 메모')}>
      <div className="annotation-sheet-handle" aria-hidden="true"/>
      <header><span>{translate(shared?'공유된 위치':'내 위치')}</span><div>
        {!shared && !editing && <button aria-label={translate('메모 옵션')} aria-expanded={options} onClick={()=>setOptions(!options)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button>}
        <button aria-label={translate('닫기')} onClick={close}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button>
      </div></header>
      {options && <div className="annotation-options" role="menu"><button role="menuitem" onClick={()=>{setEditing(true);setOptions(false);}}>{translate('메모 수정')}</button><button role="menuitem" onClick={()=>{setMoving(true);setOptions(false);}}>{translate('위치 변경')}</button><button role="menuitem" onClick={()=>persist(pins.filter(p=>p.id!==draft.id),'delete')}>{translate('삭제')}</button></div>}
      {editing && !shared ? <form onSubmit={e=>{e.preventDefault();if(!shared){const next={...draft,title:draft.title.trim()};setDraft(next);persist([...pins.filter(p=>p.id!==draft.id),next],pins.some(p=>p.id===draft.id)?'update':'create');}}}>
        <h2>{translate(pins.some(p=>p.id===draft.id)?'메모 수정':'위치에 메모 추가')}</h2>
        <label htmlFor="annotation-title">{translate('제목 (선택)')}</label><input id="annotation-title" maxLength={80} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/>
        <label htmlFor="annotation-memo">{translate('메모')}</label><textarea id="annotation-memo" autoFocus rows={5} maxLength={2000} value={draft.memo} onChange={e=>setDraft({...draft,memo:e.target.value})}/>
        <p className="annotation-hint">{translate('이 브라우저에 저장됩니다. 공유할 때만 다른 사람에게 보입니다.')}</p>
        <footer>{pins.some(p=>p.id===draft.id) && <button className="annotation-delete" type="button" onClick={()=>persist(pins.filter(p=>p.id!==draft.id),'delete')}>{translate('삭제')}</button>}<button type="button" onClick={()=>{const original=pins.find(p=>p.id===draft.id);setDraft(original??null);setEditing(false);}}>{translate('취소')}</button><button className="annotation-save">{translate('저장')}</button></footer>
      </form> : <div className="annotation-detail"><h2>{draft.title || translate('위치 메모')}</h2><p className="annotation-note">{draft.memo || translate('메모가 없습니다.')}</p><button className="annotation-share" onClick={onShare}>{translate('지도 공유')}</button>{shared && <p className="annotation-hint">{translate('공유 당시 저장된 메모입니다.')}</p>}</div>}
      {error && <p className="annotation-error" role="alert">{translate('저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.')}</p>}
    </section>}
  </>;
}
