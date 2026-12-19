import type { Map as MLMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { track } from '../analytics';
import { translate, useLocale } from '../locale';
import { quickExport } from '../mapExport';
import { downloadMedia, mobileMediaSave } from '../mediaSave';
import { createShortURL, sceneURL, type Scene } from '../scenes';
import { MediaSave } from './MediaSave';

interface Props {
  map: MLMap;
  captureScene: () => Scene;
  onSharePins: () => void;
  place?: string;
  sunlightLabel?: string;
}

type Notice = { message: string; url?: string; file?: File; transient?: boolean };

export async function viewLink(raw: string) {
  return createShortURL(raw).catch(() => raw);
}

export function ShareActions({map, captureScene, onSharePins, place, sunlightLabel}: Props) {
  useLocale();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const capture = useRef<AbortController | null>(null);
  useEffect(() => () => capture.current?.abort(), [map]);
  useEffect(() => {
    if (!notice?.transient) return;
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const save = async () => {
    const {region} = captureScene();
    const controller = new AbortController();
    capture.current = controller;
    setBusy(true);
    setNotice({message: translate('지도 이미지 준비 중…')});
    const event = {action:'generate', media_type:'image', export_method:'quick'};
    track('media_export', {...event, result:'start'});
    try {
      const blob = await quickExport(map, controller.signal, [
        place ?? '', sunlightLabel ?? '', translate('참고용 경계 · 추정 경계 포함'),
      ]);
      if (controller.signal.aborted) return;
      const suffix = place ? '-' + place.replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '_').slice(0, 60) : '';
      const file = new File([blob], `winegis-${region}${suffix}.png`, {type:'image/png'});
      track('media_export', {...event, result:'generated'});
      if (mobileMediaSave()) setNotice({message: translate('이미지 저장'), file});
      else {
        setNotice(null);
        try { downloadMedia(file); }
        catch { setNotice({message: translate('이미지 저장에 실패했습니다. 다시 시도해 주세요.')}); }
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const encode = error instanceof Error && error.message === 'encode';
      track('media_export', {...event, result:'error', error_code:encode ? 'image_encode_failed' : 'map_capture_failed'});
      setNotice({message: translate('지도를 저장할 수 없습니다. 로딩 상태를 확인하고 새로고침 후 다시 시도해 주세요.')});
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    setNotice(null);
    const scene = captureScene();
    // The existing dialog explains server retention before sharing personal notes.
    if (scene.annotations?.length) return onSharePins();
    setBusy(true);
    const url = await viewLink(sceneURL(location.origin, scene));
    try {
      await navigator.clipboard.writeText(url);
      track('share_copy', {result:'success'});
      setNotice({message: translate('링크를 복사했습니다.'), transient:true});
    } catch {
      track('share_copy', {result:'error', error_code:'clipboard_failed'});
      setNotice({message: translate('아래 링크를 직접 복사해 주세요.'), url});
    } finally {
      setBusy(false);
    }
  };

  const actions = map.getContainer().querySelector('#creation-actions');
  const saveLabel = translate('이미지 저장'), copyLabel = translate('현재 화면 링크 복사');
  return <>
    {actions && createPortal(<>
      <div className="maplibregl-ctrl maplibregl-ctrl-group quick-ctrl">
        <button type="button" disabled={busy} onClick={save} title={saveLabel} aria-label={saveLabel}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>
          </svg>
        </button>
      </div>
      <div className="maplibregl-ctrl maplibregl-ctrl-group quick-ctrl">
        <button type="button" disabled={busy} onClick={copy} title={copyLabel} aria-label={copyLabel}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <path d="m9 15 6-6M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3"/>
          </svg>
        </button>
      </div>
    </>, actions)}
    {notice && <div className="share-notice">
      {!busy && !notice.transient && <button type="button" aria-label={translate('닫기')} onClick={() => setNotice(null)}>×</button>}
      <div role="status">{notice.message}</div>
      {notice.url && <input autoFocus readOnly aria-label={translate('공유 링크')} value={notice.url} onFocus={e => e.target.select()}/>}
      {notice.file && <MediaSave file={notice.file}/>}
    </div>}
  </>;
}
