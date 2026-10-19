import { useEffect, type RefObject, type MouseEvent, type PointerEvent } from 'react';

/** Close a native dialog only when both press and release are on its backdrop. */
export function dialogDismiss(close:()=>void) {
  const outside=(e:MouseEvent<HTMLDialogElement>|PointerEvent<HTMLDialogElement>)=>{
    const r=e.currentTarget.getBoundingClientRect();
    return e.target===e.currentTarget && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);
  };
  return {
    onPointerDown:(e:PointerEvent<HTMLDialogElement>)=>{e.currentTarget.dataset.backdropPress=String(outside(e));},
    onClick:(e:MouseEvent<HTMLDialogElement>)=>{if(e.currentTarget.dataset.backdropPress==='true'&&outside(e))close();},
  };
}
export function useOutsideDismiss(ref:RefObject<HTMLElement|null>,close:()=>void) {
  useEffect(()=>{
    const listener=(e:globalThis.PointerEvent)=>{
      if(document.querySelector('dialog[open]'))return;
      if(ref.current && !ref.current.contains(e.target as Node))close();
    };
    document.addEventListener('pointerdown',listener);
    return()=>document.removeEventListener('pointerdown',listener);
  },[ref,close]);
}
