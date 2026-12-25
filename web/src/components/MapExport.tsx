import {track} from '../analytics';
import {MediaSave} from './MediaSave';
import {mobileMediaSave,downloadMedia} from '../mediaSave';
import { dialogDismiss } from "./dismiss";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { LegendRow } from '../regions';
import { activeSwatches, capturePNG, composePNG, drawExport, fitCrop, mapCredits, moveCrop, resizeCrop, type Corner, type Crop } from '../mapExport';
import { translate, useLocale } from '../locale';

interface Props {
  map: MLMap;
  onClose: () => void;
  title: string;
  basemap: string;
  rows: LegendRow[];
  hidden: string[];
  partnerLabel?: string;
}

export function MapExport({ map, onClose, title, basemap, rows, hidden, partnerLabel }: Props) {
  // Freeze the legend with the captured viewport. The camera may still move when the editor opens.
  const [swatches, setSwatches] = useState<ReturnType<typeof activeSwatches>>([]);
  const legend = useRef({ rows, hidden });
  legend.current = { rows, hidden };
  const locale = useLocale();
  const mobile=mobileMediaSave();
  const [prepared,setPrepared]=useState<{canvas:HTMLCanvasElement;file:File}|null>(null);
  const dialog = useRef<HTMLDialogElement>(null), stage = useRef<HTMLDivElement>(null), preview = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [credits, setCredits] = useState(''), [error, setError] = useState('');
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, w: 1, h: 1 });
  const [format, setFormat] = useState('free'), [output, setOutput] = useState<HTMLCanvasElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false), [copied, setCopied] = useState(false);
  const [showCredits, setShowCredits] = useState(true);
  const drag = useRef<{ x: number; y: number; crop: Crop; corner?: Corner } | null>(null);
  const imageURL = useMemo(() => source?.toDataURL(), [source]);
  const ratio = format === 'free' ? 0 : format === 'screen' ? (source ? source.width / source.height : 1) : Number(format);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    const abort = new AbortController();
    track('media_open',{media_type:'image'});
    capturePNG(map, abort.signal).then(canvas => {
      setSwatches(activeSwatches(legend.current.rows, legend.current.hidden));
      setSource(canvas); setCrop({ x: 0, y: 0, w: canvas.width, h: canvas.height }); setCredits(mapCredits(map, new Set(map.queryRenderedFeatures().map(f => f.source))));
    }).catch(() => { if (!abort.signal.aborted) {track('media_export',{action:'generate',media_type:'image',result:'error',error_code:'map_capture_failed'});setError(translate('지도를 저장할 수 없습니다. 로딩 상태를 확인하고 새로고침 후 다시 시도해 주세요.'));} });
    return () => { abort.abort(); (previous?.closest('[inert]') ? document.querySelector<HTMLElement>('.search-bar > button') : previous)?.focus(); };
  }, [map]);
  useEffect(() => {
    setCopied(false);
    if (!source) return;
    const canvas = showCredits
      ? composePNG(source, crop, [credits, translate('참고용 경계 · 추정 경계 포함')].filter(Boolean).join(' · '), {
          title, basemap, partnerLabel, swatches: swatches.map(([color, label]) => [color, translate(label)]),
        })
      : drawExport(source, crop, '', '');
    setOutput(canvas);
    preview.current?.replaceChildren(...(canvas ? [canvas] : []));
  }, [source, crop, credits, locale, showCredits, title, basemap, partnerLabel, swatches]);
  useEffect(()=>{
    if(!mobile||!output)return;
    let active=true;
    output.toBlob(blob=>{if(active&&blob)setPrepared({canvas:output,file:new File([blob],'winegis-map.png',{type:'image/png'})});},'image/png');
    return()=>{active=false;};
  },[mobile,output]);
  const start = (e: PointerEvent, corner?: Corner) => {
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, crop, corner };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current, box = stage.current?.getBoundingClientRect();
    if (!d || !box || !source) return;
    const dx = (e.clientX - d.x) * source.width / box.width, dy = (e.clientY - d.y) * source.height / box.height;
    setCrop(d.corner ? resizeCrop(d.crop, d.corner, dx, dy, source.width, source.height, ratio) : moveCrop(d.crop, dx, dy, source.width, source.height));
  };
  const keyboard = (e: KeyboardEvent, corner?: Corner) => {
    if (!source || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const step = e.shiftKey ? 20 : 2, dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    setCrop(c => corner ? resizeCrop(c, corner, dx, dy, source.width, source.height, ratio) : moveCrop(c, dx, dy, source.width, source.height));
  };
  const copy = async () => {
    if (!output) return;
    setCopying(true); setCopied(false); setError('');
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('unsupported');
      // Start clipboard.write in the click handler to preserve Safari user activation.
      const blob = new Promise<Blob>((resolve, reject) => output.toBlob(value => value ? resolve(value) : reject(new Error('encode')), 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
      setCopied(true);
    } catch {
      setError(translate('이미지를 복사하지 못했습니다. 클립보드 권한을 확인하거나 이미지 저장을 이용해 주세요.'));
    } finally { setCopying(false); }
  };
  const save = () => {
    if (!output) return;
    setSaving(true); setError('');
    track('media_export',{action:'generate',media_type:'image',export_method:'download',result:'start'});
    try { output.toBlob(blob => {
      setSaving(false);
      if (!blob) { track('media_export',{action:'generate',media_type:'image',export_method:'download',result:'error',error_code:'image_encode_failed'});setError(translate('이미지 저장에 실패했습니다. 다시 시도해 주세요.')); return; }
      const file=new File([blob],'winegis-map.png',{type:'image/png'});
      track('media_export',{action:'generate',media_type:'image',export_method:'download',result:'generated'});
      try {downloadMedia(file);} catch {setError(translate('이미지 저장에 실패했습니다. 다시 시도해 주세요.'));}
    }, 'image/png'); } catch { track('media_export',{action:'generate',media_type:'image',export_method:'download',result:'error',error_code:'image_encode_failed'});setSaving(false); setError(translate('이미지 저장에 실패했습니다. 다시 시도해 주세요.')); }
  };
  return <dialog {...dialogDismiss(onClose)} className="map-export" aria-labelledby="export-heading" ref={dialog} onCancel={e => { e.preventDefault(); onClose(); }} onKeyDown={e => e.stopPropagation()}>
    <header><h2 id="export-heading">{translate('이미지 내보내기')}</h2><button autoFocus onClick={onClose} aria-label={translate('닫기')}>✕</button></header>
    {error && <p role="alert">{error}</p>}
    {!source && !error && <p role="status">{translate('지도 이미지 준비 중…')}</p>}
    {source && <>
      <div className="export-ratios" role="group" aria-label={translate('비율')}>
        {[
          ['free', translate('자유 비율')], ['screen', translate('현재 화면')],
          [String(16/9), '16:9'], ['1', '1:1'], [String(9/16), '9:16'],
        ].map(([value, label]) => <button key={value} data-ratio={value} aria-pressed={format === value} onClick={() => {
          setFormat(value);
          if (value !== 'free') setCrop(fitCrop(source.width, source.height, value === 'screen' ? source.width / source.height : Number(value)));
        }}>{label}</button>)}
      </div>
      <p id="crop-help">{translate('영역을 끌어 이동하고 모서리로 크기를 조절하세요. 키보드 방향키도 사용할 수 있습니다.')}</p>
      <div className="crop-stage" ref={stage} style={{ aspectRatio: `${source.width}/${source.height}`, maxWidth: `${55 * source.width / source.height}dvh` }}>
        <img src={imageURL} alt={translate('자르기 영역 선택용 지도')} draggable={false} />
        <div className="crop-selection" style={{ left: `${crop.x/source.width*100}%`, top: `${crop.y/source.height*100}%`, width: `${crop.w/source.width*100}%`, height: `${crop.h/source.height*100}%` }}
          onPointerDown={e => start(e)} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <button className="crop-move" aria-label={translate('자르기 영역 이동')} aria-describedby="crop-help" onKeyDown={e => keyboard(e)} />
          {(['nw','ne','sw','se'] as const).map((corner, i) => <button key={corner} className={`crop-handle ${corner}`} aria-label={`${translate('모서리 크기 조절')} ${i+1}`} onPointerDown={e => start(e, corner)} onKeyDown={e => keyboard(e, corner)} />)}
        </div>
      </div>
      <label className="export-credits"><input type="checkbox" checked={showCredits} onChange={e => setShowCredits(e.target.checked)} />{translate('제목·범례·출처 표시')}</label>
      <footer><span>{Math.round(crop.w)} × {Math.round(crop.h)} px</span>{mobile ? prepared?.canvas===output ? <MediaSave file={prepared.file}/> : <button disabled>{translate('이미지 준비 중…')}</button> : <button onClick={save} disabled={!output || saving}>{translate('PNG 저장')}</button>}<button onClick={() => void copy()} disabled={!output || copying}>{translate(copying ? '이미지 복사 중…' : '이미지 복사')}</button></footer>
      {copied && <p role="status">{translate('이미지를 복사했습니다. 붙여넣기해서 사용하세요.')}</p>}
      {!output && <p role="status">{translate('영역을 더 크게 선택해 주세요.')}</p>}
      <details open><summary>{translate('저장 이미지 미리보기')}</summary><div className="export-preview" ref={preview} /></details>
      <p className="muted">{translate('선택 영역이 작을수록 해상도가 낮아집니다.')}</p>
      <p className="muted">{translate('공개 시 필요한 출처는 게시물이나 설명란에 별도로 표기해 주세요.')}</p>
    </>}
  </dialog>;
}
