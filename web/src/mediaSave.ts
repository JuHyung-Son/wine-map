export function mobileMediaSave() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function canShareMedia(file: File) {
  return typeof navigator.share === 'function' && !!navigator.canShare?.({files:[file]});
}

export function downloadMedia(file: File) {
  const url=URL.createObjectURL(file), a=document.createElement('a');
  a.href=url;a.download=file.name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
