import type { Map as MLMap } from 'maplibre-gl';
import { captureMap, drawExport, mapCredits, type Crop } from './mapExport';

export function filmMimeType(supports: (type: string) => boolean = type => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
  return ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1.420033', 'video/mp4;codecs=avc1.420028', 'video/mp4;codecs=avc1'].find(supports);
}

export function filmOutputSize(crop: Pick<Crop,'w'|'h'>, pixelRatio = 1) {
  // Preserve Retina detail rather than reducing the map to 1080p on export.
  const hdScale=Math.min(1920/Math.max(crop.w,crop.h),1080/Math.min(crop.w,crop.h));
  const scale=Math.max(hdScale,Math.min(pixelRatio,3840/Math.max(crop.w,crop.h),2160/Math.min(crop.w,crop.h)));
  return {w:Math.max(2,Math.round(crop.w*scale/2)*2),h:Math.max(2,Math.round(crop.h*scale/2)*2)};
}

// Re-render map geometry at export resolution; never enlarge the preview bitmap.
export async function recordFilm(map: MLMap, crop: Crop, note: string, signal: AbortSignal, onError: () => void, showCredits: boolean) {
  const mimeType = filmMimeType();
  if (!mimeType) throw new Error('unsupported recorder');
  const originalRatio=map.getPixelRatio(), output=filmOutputSize(crop,originalRatio);
  const restore=()=>map.setPixelRatio(originalRatio);
  let stream:MediaStream|undefined;
  try {
    map.setPixelRatio(Math.max(output.w/crop.w,output.h/crop.h));
    const captured=await captureMap(map,signal);
    const source=map.getCanvas(),scaleX=source.width/source.clientWidth,scaleY=source.height/source.clientHeight;
    if(crop.w*scaleX<output.w-2 || crop.h*scaleY<output.h-2)throw new Error('export resolution exceeds canvas limit');
    const pixels={x:Math.round(crop.x*scaleX),y:Math.round(crop.y*scaleY),w:output.w,h:output.h};
    const canvas=document.createElement('canvas');canvas.width=output.w;canvas.height=output.h;
    const initial=drawExport(captured,pixels,showCredits?mapCredits(map):'',note,showCredits,canvas);
    if(!initial||signal.aborted)throw new Error('capture');
    stream=canvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:Math.round(20_000_000*output.w*output.h/(1920*1080))});
    const chunks:BlobPart[]=[];let discard=false,closed=false;
    const draw=()=>{
      if(closed||recorder.state==='paused')return;
      try{
        const frame=drawExport(source,pixels,showCredits?mapCredits(map):'',note,showCredits,canvas);
        if(!frame)throw new Error('crop too small');
      }catch{stop(false);onError();}
    };
    const timer=setInterval(()=>map.triggerRepaint(),1000/30);
    const cleanup=()=>{closed=true;clearInterval(timer);map.off('render',draw);stream!.getTracks().forEach(t=>t.stop());restore();};
    const stop=(save:boolean)=>{if(closed)return;discard=!save;if(recorder.state!=='inactive')recorder.stop();cleanup();};
    recorder.ondataavailable=e=>{if(!discard&&e.data.size)chunks.push(e.data);};
    recorder.onerror=()=>{stop(false);onError();};
    recorder.onstop=()=>{
      if(discard||!chunks.length){chunks.length=0;return;}
      const url=URL.createObjectURL(new Blob(chunks,{type:mimeType})),a=document.createElement('a');
      chunks.length=0;
      a.href=url;a.download=`WineGIS-${Date.now()}.mp4`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    };
    map.on('render',draw);
    try{recorder.start(1000);}catch(e){cleanup();throw e;}
    return {stop,pause:()=>{if(recorder.state==='recording')recorder.pause();},resume:()=>{if(recorder.state==='paused')recorder.resume();}};
  } catch(e) {stream?.getTracks().forEach(t=>t.stop());restore();throw e;}
}
