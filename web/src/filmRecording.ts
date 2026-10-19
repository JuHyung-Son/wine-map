import type { Map as MLMap } from 'maplibre-gl';
import { captureMap, drawExport, mapCredits, type Crop } from './mapExport';

// Capture in MapLibre's render callback, before WebGL clears the buffer.
export async function recordFilm(map: MLMap, crop: Crop, note: string, signal: AbortSignal, onError: () => void) {
  const mimeType = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  if (!mimeType) throw new Error('unsupported recorder');
  const source = map.getCanvas(), scale = source.width / source.clientWidth;
  const pixels = {x:crop.x*scale,y:crop.y*scale,w:Math.floor(crop.w*scale/2)*2,h:Math.floor(crop.h*scale/2)*2};
  const canvas = document.createElement('canvas');canvas.width=pixels.w;canvas.height=pixels.h;
  const ctx=canvas.getContext('2d')!;
  const initial=drawExport(await captureMap(map,signal),pixels,mapCredits(map),note);
  if(!initial||signal.aborted)throw new Error('capture');
  ctx.drawImage(initial,0,0);
  const stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:8_000_000});
  const chunks:BlobPart[]=[];let discard=false,closed=false;
  const draw=()=>{
    if(closed||recorder.state==='paused')return;
    try{
      const frame=drawExport(source,pixels,mapCredits(map),note);
      if(!frame)throw new Error('crop too small');
      ctx.drawImage(frame,0,0);ctx.getImageData(0,0,1,1);
    }catch{stop(false);onError();}
  };
  const timer=setInterval(()=>map.triggerRepaint(),1000/30);
  const cleanup=()=>{closed=true;clearInterval(timer);map.off('render',draw);stream.getTracks().forEach(t=>t.stop());};
  const stop=(save:boolean)=>{discard=!save;if(recorder.state!=='inactive')recorder.stop();cleanup();};
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>{stop(false);onError();};
  recorder.onstop=()=>{
    if(discard||!chunks.length)return;
    const url=URL.createObjectURL(new Blob(chunks,{type:mimeType})),a=document.createElement('a');
    a.href=url;a.download=`WineGIS-${Date.now()}.${mimeType.startsWith('video/mp4')?'mp4':'webm'}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  };
  map.on('render',draw);
  try{recorder.start(1000);}catch(e){cleanup();throw e;}
  return {stop,pause:()=>{if(recorder.state==='recording')recorder.pause();},resume:()=>{if(recorder.state==='paused')recorder.resume();}};
}
