import type {Map as MLMap} from 'maplibre-gl';

// Local opt-in measurement only; never sends telemetry or warms a tile archive.
export function installBenchmark(map:MLMap) {
 const box=document.createElement('details');box.style.cssText='position:absolute;left:8px;top:100px;z-index:30;background:white;color:black;max-width:480px;max-height:70vh;overflow:auto;font:12px monospace;padding:8px';
 const title=document.createElement('summary');title.textContent='로컬 성능 검사 / Local benchmark';box.append(title);
 const button=document.createElement('button');button.textContent='측정 시작 / Run benchmark';box.append(button);
 const output=document.createElement('pre');output.style.whiteSpace='pre-wrap';box.append(output);map.getContainer().append(box);
 const idle=()=>new Promise<boolean>(resolve=>{const start=performance.now();const check=()=>{if(!map.isMoving()&&map.areTilesLoaded()){resolve(true);return}if(performance.now()-start>15000){resolve(false);return}setTimeout(check,100)};check()});
 const heap=()=> (performance as Performance & {memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize??null;
 button.onclick=async()=>{
  button.disabled=true;const camera={center:map.getCenter(),zoom:map.getZoom(),bearing:map.getBearing(),pitch:map.getPitch()};
  const terrain=map.getTerrain();const rows:unknown[]=[];const started=new Date().toISOString();
  try{
   for(const [region,lon,lat,zoom] of [['barolo',7.94,44.61,12],['barbaresco',8.08,44.70,12],['chianti-classico',11.30,43.55,11],['etna',15.02,37.86,11]] as const){
    for(const mode of ['2d','3d'] as const){
     map.setTerrain(mode==='3d'?{source:'terrain',exaggeration:1.5}:null);map.jumpTo({center:[lon,lat],zoom,pitch:mode==='3d'?55:0,bearing:0});const settled=await idle();
     for(let trial=0;trial<3;trial++){
      let renders=0;const rendered=()=>{renders++};map.on('render',rendered);const memoryBefore=heap();const frames:number[]=[];const start=performance.now();let last=start;
      map.easeTo({bearing:map.getBearing()+30,duration:3000,essential:true});
      await new Promise<void>(resolve=>{function frame(t:number){frames.push(t-last);last=t;if(t-start<3000)requestAnimationFrame(frame);else resolve()}requestAnimationFrame(frame)});
      map.off('render',rendered);frames.sort((a,b)=>a-b);
      rows.push({region,mode,trial,settled,rafFPS:frames.length*1000/(last-start),renderFPS:renders*1000/(last-start),p95FrameMs:frames[Math.floor(frames.length*.95)],heapBefore:memoryBefore,heapAfter:heap()});
      output.textContent=JSON.stringify({status:'running',started,rows},null,2);await idle();
     }
    }
   }
   const requests=performance.getEntriesByType('resource').filter(e=>/piemonte-mga|italy-geographical|etna-contrada|italy-geography/.test(e.name)).map(e=>{const r=e as PerformanceResourceTiming;return {url:r.name,encoded:r.encodedBodySize,transfer:r.transferSize,duration:r.duration}});
   output.textContent=JSON.stringify({status:'complete',started,userAgent:navigator.userAgent,dpr:devicePixelRatio,viewport:[innerWidth,innerHeight],rows,requests},null,2);
  }catch(e){output.textContent=JSON.stringify({status:'failed',error:String(e),rows});}
  finally{map.setTerrain(terrain);map.jumpTo(camera);button.disabled=false;}
 };
}
