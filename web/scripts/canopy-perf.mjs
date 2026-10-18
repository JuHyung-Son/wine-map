// Local performance probe; mobile viewport + CPU throttle is NOT a physical phone.
// Run from repository root: CHROME=... node web/scripts/canopy-perf.mjs [baseURL]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { launch } from './browser.mjs';
const browser=await launch(), base=process.argv[2]??'http://127.0.0.1:8090';
const results={date:new Date().toISOString(),scope:'59 Grand Cru tiles, representative viewports; desktop GPU, not physical-phone validation',runs:[]};
await mkdir('.tmp/canopy-expansion',{recursive:true});
try {
  for (const mobile of [false,true]) {
   for (const [area,center] of [["vosne",[4.934,47.164]],["chablis",[3.801,47.818]]]) {
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:mobile?4:1});
    await page.goto(base+'/?debug');
    await page.waitForFunction(()=>window.__map?.isStyleLoaded(),null,{timeout:60000});
    const toggle=async()=>{
      await page.locator('.layer-tile').click();
      await page.locator('.check').filter({hasText:'나무·숲'}).locator('input').click();
      await page.keyboard.press('Escape');
    };
    const idle=()=>page.waitForFunction(()=>window.__map.areTilesLoaded()&&!window.__map.isMoving()&&!document.querySelector('.canopy-error'),null,{timeout:90000});
    await toggle();await page.locator('.terrain-ctrl button').click();
    await page.evaluate(center=>window.__map.jumpTo({center,zoom:15,pitch:60}),center);
    await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith('lidar-canopy-')),null,{timeout:60000});await idle();
    const metrics=async()=>{
      await page.evaluate(()=>window.__map.jumpTo({bearing:-78,zoom:15,pitch:60}));await idle();
      return page.evaluate(()=>new Promise(resolve=>{
        const m=window.__map,times=[],start=performance.now();
        let last=start;
        const frame=()=>{const now=performance.now();times.push(now-last);last=now;};
        m.on('render',frame);
        m.once('moveend',()=>{m.off('render',frame);const duration=performance.now()-start;times.sort((a,b)=>a-b);resolve({tiles:m.getLayersOrder().filter(id=>id.startsWith('lidar-canopy-')).length,fps:+(times.length*1000/duration).toFixed(1),p95FrameMs:+times[Math.floor(times.length*.95)].toFixed(1),frames:times.length});});
        m.easeTo({bearing:-38,duration:3000,easing:t=>t});
      }));
    };
    const run={area,mode:mobile?'390x844 / CPU 4x slowdown / desktop GPU':'1440x900 / desktop GPU',on:[],off:[]};
    for(let i=0;i<3;i++) {run.on.push(await metrics());await toggle();run.off.push(await metrics());await toggle();await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith('lidar-canopy-')));await idle();}
    await cdp.send('HeapProfiler.collectGarbage');
    run.heapOn=(await cdp.send('Runtime.getHeapUsage')).usedSize;
    for(let i=0;i<10;i++){await toggle();await toggle();await page.waitForFunction(()=>window.__map.getLayersOrder().some(id=>id.startsWith('lidar-canopy-')));await idle();}
    await idle();await cdp.send('HeapProfiler.collectGarbage');
    run.heapAfter10Cycles=(await cdp.send('Runtime.getHeapUsage')).usedSize;
    await toggle();await cdp.send('HeapProfiler.collectGarbage');
    run.heapOff=(await cdp.send('Runtime.getHeapUsage')).usedSize;
    assert.equal(await page.evaluate(()=>window.__map.getLayersOrder().filter(id=>id.startsWith('lidar-canopy-')).length),0);
    assert.deepEqual(errors,[]);run.errors=errors;results.runs.push(run);console.log(JSON.stringify(run));
    await page.close();
   }
  }
} finally {await writeFile('.tmp/canopy-expansion/performance.json',JSON.stringify(results,null,2)+'\n');await browser.close();}
