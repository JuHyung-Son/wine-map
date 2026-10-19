import {track} from './analytics';

export function mobileMediaSave() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function canShareMedia(file: File) {
  return typeof navigator.share === 'function' && !!navigator.canShare?.({files:[file]});
}

export function downloadMedia(file: File) {
  const media_type=file.type.startsWith('video/')?'video':'image';
  try {
    const url=URL.createObjectURL(file), a=document.createElement('a');
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    a.href=url;a.download=file.name;a.click();
    track('media_export',{action:'export',media_type,export_method:'download',result:'download_requested'});
  } catch(error) {
    track('media_export',{action:'export',media_type,export_method:'download',result:'error',error_code:'download_failed'});
    throw error;
  }
}

// Resolution means the share API returned, not that an OS photo library saved a file.
export async function shareMedia(file: File) {
  const media_type=file.type.startsWith('video/')?'video':'image';
  track('media_export',{action:'export',media_type,export_method:'share',result:'start'});
  try {
    await navigator.share({files:[file]});
    track('media_export',{action:'export',media_type,export_method:'share',result:'share_resolved'});
  } catch(error) {
    const cancelled=error instanceof Error && error.name==='AbortError';
    track('media_export',{action:'export',media_type,export_method:'share',result:cancelled?'cancelled':'error',...(cancelled?{}:{error_code:'share_failed'})});
    throw error;
  }
}
