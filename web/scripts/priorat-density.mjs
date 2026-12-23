import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
import {mkdir} from 'node:fs/promises';
const base=process.argv[2]??'http://127.0.0.1:8099';
await mkdir('.tmp/shots/priorat-density',{recursive:true});
const browser=await launch();
try{
 for(const [width,height] of [[2930,2474],[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+'/?debug&lang=ko');
  await p.waitForFunction(()=>window.__map?.getLayer('priorat-paratge-label'));
  for(const [stage,zoom] of [['overview',12.5],['localities',14],['parcels',16]]){
   await p.evaluate(({zoom,width})=>{
    const m=window.__map;
    if(width===2930&&zoom===12.5)m.fitBounds([[.70,41.13],[.93,41.29]],{padding:80,duration:0});
    else m.jumpTo({center:[.775,41.195],zoom,pitch:0});
   },{zoom,width});
   await p.waitForFunction(()=>window.__map.isSourceLoaded('priorat')&&window.__map.isSourceLoaded('priorat-paratges-labels')&&window.__map.isSourceLoaded('us-vineyards'));
   if(stage==='overview')await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['priorat-label']}).length>0);
   if(stage==='parcels')await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-fill']}).some(f=>f.properties.region==='priorat'));
   if(stage==='localities')await p.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['priorat-paratge-label']}).length>0);
   const hierarchy=await p.evaluate(()=>{
    const m=window.__map;
    return {opacity:m.getPaintProperty('priorat-fill','fill-opacity'),
     width:m.getPaintProperty('priorat-outline','line-width'),
     casing:m.queryRenderedFeatures({layers:['priorat-outline-casing']}).length,
     visible:m.getLayoutProperty('priorat-outline-casing','visibility')};
   });
   assert.deepEqual(hierarchy.opacity,['interpolate',['linear'],['zoom'],10,['*',0.36,['number',['global-state','fillScale']]],15,['*',0.12,['number',['global-state','fillScale']]]]);
   assert.deepEqual(hierarchy.width,['interpolate',['linear'],['zoom'],10,2,14,3]);
   assert.equal(hierarchy.visible,'visible');
   if(stage!=='parcels')assert.ok(hierarchy.casing>0,'village boundaries visible alongside locality detail');
   const counts=await p.evaluate(()=>{
    const m=window.__map;
    return {zoom:m.getZoom(),villages:m.queryRenderedFeatures({layers:['priorat-label']}).length,localities:m.queryRenderedFeatures({layers:['priorat-paratge-label']}).length,parcels:m.queryRenderedFeatures({layers:['vineyard-fill']}).filter(f=>f.properties.region==='priorat').length};
   });
   if(stage==='overview'){assert.ok(counts.zoom<13.5);assert.equal(counts.localities,0);assert.equal(counts.parcels,0);assert.ok(counts.villages>0);}
   if(stage==='localities'){assert.ok(counts.localities>0);assert.equal(counts.parcels,0);}
   if(stage==='parcels')assert.ok(counts.parcels>0);
   await p.waitForFunction(()=>window.__map.isSourceLoaded(window.__map.getSource('world-imagery')?'world-imagery':'openfreemap'),null,{timeout:60000});
   await p.screenshot({path:`.tmp/shots/priorat-density/${width}-${stage}.png`});
   console.log(width,stage,counts);
  }
  assert.deepEqual(errors,[]);await p.close();
 }
}finally{await browser.close();}
