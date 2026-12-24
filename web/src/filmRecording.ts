import {downloadMedia} from './mediaSave';
import type { Map as MLMap } from 'maplibre-gl';
import { fullPixelRatio } from './map/pixelRatio';
import { captureMap, drawExport, drawWeather, mapCredits, type Crop } from './mapExport';

export function filmMimeType(supports: (type: string) => boolean = type => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
  return ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1.420033', 'video/mp4;codecs=avc1.420028', 'video/mp4;codecs=avc1'].find(supports);
}

export function filmOutputSize(crop: Pick<Crop,'w'|'h'>, pixelRatio = 1) {
  // Preserve Retina detail rather than reducing the map to 1080p on export.
  const hdScale=Math.min(1920/Math.max(crop.w,crop.h),1080/Math.min(crop.w,crop.h));
  const scale=Math.max(hdScale,Math.min(pixelRatio,3840/Math.max(crop.w,crop.h),2160/Math.min(crop.w,crop.h)));
  return {w:Math.max(2,Math.round(crop.w*scale/2)*2),h:Math.max(2,Math.round(crop.h*scale/2)*2)};
}

const frameMs = 1000 / 30;

export function nextFilmFrame(due: number, now: number) {
  if (now < due) return due;
  if (now - due >= frameMs) return now + frameMs;
  return Math.max(due + frameMs, now + frameMs / 2);
}

function filmStream(canvas: HTMLCanvasElement) {
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
  if (typeof track.requestFrame === 'function') return {stream, track};
  track.stop();
  return {stream: canvas.captureStream(30), track: null};
}

// Re-render map geometry at export resolution; never enlarge the preview bitmap.
export async function recordFilm(map: MLMap, crop: Crop, note: string, signal: AbortSignal, onError: () => void, showCredits: boolean, onComplete: (file:File)=>void = downloadMedia) {
  const mimeType = filmMimeType();
  if (!mimeType) throw new Error('unsupported recorder');
  const originalRatio=map.getPixelRatio(), output=filmOutputSize(crop,fullPixelRatio());
  const restore=()=>map.setPixelRatio(originalRatio);
  let stream:MediaStream|undefined;
  try {
    map.setPixelRatio(Math.max(output.w/crop.w,output.h/crop.h));
    const captured=await captureMap(map,signal);
    const source=map.getCanvas(),scaleX=source.width/source.clientWidth,scaleY=source.height/source.clientHeight;
    if(crop.w*scaleX<output.w-2 || crop.h*scaleY<output.h-2)throw new Error('export resolution exceeds canvas limit');
    const pixels={x:Math.round(crop.x*scaleX),y:Math.round(crop.y*scaleY),w:output.w,h:output.h};
    const canvas=document.createElement('canvas');canvas.width=output.w;canvas.height=output.h;
    const weather=(ctx:CanvasRenderingContext2D)=>{
      ctx.save();
      ctx.setTransform(scaleX,0,0,scaleY,-pixels.x,-pixels.y);
      drawWeather(ctx,map);
      ctx.restore();
    };
    const compose=(image:HTMLCanvasElement)=>drawExport(image,pixels,showCredits?mapCredits(map):'',note,showCredits,canvas,weather);
    const initial=compose(captured);
    if(!initial||signal.aborted)throw new Error('capture');
    const capture=filmStream(canvas);
    stream=capture.stream;
    const {track}=capture;
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:Math.round(20_000_000*output.w*output.h/(1920*1080))});
    const chunks:BlobPart[]=[];let discard=false,closed=false;
    let due=performance.now(), repaint=0;
    let arrival:'none'|'awaiting-frame'|'captured'='none';
    const pause=()=>{
      arrival='none';
      if(recorder.state==='recording')recorder.pause();
    };
    const resume=()=>{
      arrival='none';
      if(recorder.state!=='paused')return;
      due=performance.now();
      recorder.resume();
    };
    const draw=()=>{
      if(closed||recorder.state!=='recording'||arrival==='captured')return;
      if(track){
        const next=nextFilmFrame(due,performance.now());
        if(next===due)return;
        due=next;
      }
      try{
        const frame=compose(source);
        if(!frame)throw new Error('crop too small');
        track?.requestFrame();
        if(arrival==='awaiting-frame'){
          arrival='captured';
          due=performance.now()+frameMs/2;
        }
      }catch{stop(false);onError();}
    };
    const tick=()=>{
      if(recorder.state!=='recording')return;
      if(arrival==='captured'){
        if(performance.now()>=due)pause();
      }else if(!map.isMoving() && (!track || performance.now()>=due-frameMs/2)){
        map.triggerRepaint();
      }
    };
    const cleanup=()=>{closed=true;clearInterval(repaint);map.off('render',draw);stream!.getTracks().forEach(t=>t.stop());restore();};
    const stop=(save:boolean)=>{if(closed)return;discard=!save;if(recorder.state!=='inactive')recorder.stop();cleanup();};
    recorder.ondataavailable=e=>{if(!discard&&e.data.size)chunks.push(e.data);};
    recorder.onerror=()=>{stop(false);onError();};
    recorder.onstop=()=>{
      if(discard||!chunks.length){chunks.length=0;return;}
      const file=new File(chunks,`WineGIS-${Date.now()}.mp4`,{type:'video/mp4'});
      chunks.length=0;
      onComplete(file);
    };
    map.on('render',draw);
    try{recorder.start(1000);}catch(e){cleanup();throw e;}
    repaint=window.setInterval(tick,track ? frameMs/2 : frameMs);
    return {stop,pause,resume,pauseAfterFrame:()=>{arrival='awaiting-frame';}};
  } catch(e) {stream?.getTracks().forEach(t=>t.stop());restore();throw e;}
}
