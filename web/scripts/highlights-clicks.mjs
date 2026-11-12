// Real canvas clicks: vineyard -> producer -> another vineyard -> another producer.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090',browser=await launch();
mkdirSync('.tmp/shots/highlights',{recursive:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto(base+'/?debug&lang=ko');await page.waitForFunction(()=>!!window.__map);
 const fields=[];const producers=[];
 for(let i=0;i<2;i++){
  await page.evaluate(()=>window.__map.jumpTo({center:[4.968,47.225],zoom:14,pitch:0}));
  await page.waitForFunction(()=>window.__map.isStyleLoaded()&&window.__map.queryRenderedFeatures({layers:['aoc-fill']}).length>0);
  const field=await page.evaluate(excluded=>{
   const m=window.__map;
   for(let x=500;x<1250;x+=15)for(let y=150;y<750;y+=15){
    const fs=m.queryRenderedFeatures([x,y],{layers:['aoc-fill','domaine-dot','ld-hit']});
    if(fs.some(f=>f.layer.id==='domaine-dot'||(f.layer.id==='ld-hit'&&f.properties.c===0)))continue;
    const f=fs.filter(f=>f.layer.id==='aoc-fill').sort((a,b)=>(b.properties.s??0)-(a.properties.s??0))[0];
    if(f&&!excluded.includes(f.properties.id))return {x,y,id:f.properties.id};
   }
  },fields);assert.ok(field,'clickable vineyard');
  await page.mouse.click(field.x,field.y);
  await page.waitForFunction(id=>window.__map.getFilter('aoc-selected')[2]===id,field.id);
  fields.push(field.id);
  await page.waitForFunction(async ids=>(await window.__map.getSource('selection-line').getData()).features.some(f=>f.properties.id===ids.at(-1)),fields);
  const producer=await page.evaluate(async excluded=>{
   const data=await window.__map.getSource('domaines').getData();
   const f=data.features.find(f=>!excluded.includes(f.properties.id)&&f.geometry.coordinates[0]>4.9&&f.geometry.coordinates[0]<5.0&&f.geometry.coordinates[1]>47.15&&f.geometry.coordinates[1]<47.3);
   return f&&{id:f.properties.id,point:f.geometry.coordinates,name:f.properties.name};
  },producers.map(p=>p.id));assert.ok(producer);
  await page.evaluate(point=>window.__map.jumpTo({center:point,zoom:16,pitch:0}),producer.point);
  await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).some(f=>f.properties.id===id),producer.id);
  const p=await page.evaluate(point=>{const p=window.__map.project(point);return {x:p.x,y:p.y};},producer.point);
  await page.mouse.click(p.x,p.y);producers.push(producer);
  await page.waitForFunction(async names=>{const data=await window.__map.getSource('pick').getData();return names.every(name=>data.features.some(f=>f.properties.name===name));},producers.map(p=>p.name));
  await page.waitForFunction(async ids=>{const data=await window.__map.getSource('selection-line').getData();return ids.every(id=>data.features.some(f=>f.properties.id===id));},fields);
  assert.match(await page.locator('.kept-highlights summary').innerText(),new RegExp(String((i+1)*2)+'$'));
  // Reproject after panel/camera transitions before each real map click.
  const clickProducer=async()=>{
   await page.waitForFunction(()=>!window.__map.isMoving());
   const point=await page.evaluate(coords=>{const p=window.__map.project(coords);return {x:p.x,y:p.y};},producer.point);
   await page.mouse.click(point.x,point.y);
  };
  // Clicking an already highlighted producer toggles only that producer off, then on.
  await clickProducer();
  await page.waitForFunction(async name=>!(await window.__map.getSource('pick').getData()).features.some(f=>f.properties.name===name),producer.name);
  await page.waitForFunction(async ids=>{const data=await window.__map.getSource('selection-line').getData();return ids.every(id=>data.features.some(f=>f.properties.id===id));},fields);
  await clickProducer();
  await page.waitForFunction(async name=>(await window.__map.getSource('pick').getData()).features.some(f=>f.properties.name===name),producer.name);

 }
 // A previously selected producer also toggles off, without clearing the current one.
 const previous=producers[0],current=producers[1];
 await page.evaluate(point=>window.__map.jumpTo({center:point,zoom:16,pitch:0}),previous.point);
 await page.waitForFunction(id=>window.__map.queryRenderedFeatures({layers:['domaine-dot']}).some(f=>f.properties.id===id),previous.id);
 const point=await page.evaluate(coords=>{const p=window.__map.project(coords);return {x:p.x,y:p.y};},previous.point);
 await page.mouse.click(point.x,point.y);
 await page.waitForFunction(async name=>!(await window.__map.getSource('pick').getData()).features.some(f=>f.properties.name===name),previous.name);
 assert.ok(await page.evaluate(async name=>(await window.__map.getSource('pick').getData()).features.some(f=>f.properties.name===name),current.name));
 await page.locator('.kept-highlights summary').click();
 await page.screenshot({path:'.tmp/shots/highlights/direct-clicks.png'});
 // Panning across regions preserves highlights; clicking a different region clears them.
 await page.evaluate(()=>window.__map.jumpTo({center:[7.96,44.61],zoom:10.5,pitch:0}));
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['region-origin-label']}).some(f=>f.properties.regionId==='barolo'));
 assert.ok(await page.locator('.kept-highlights').isVisible());
 const barolo=await page.evaluate(()=>{
  const map=window.__map;
  const f=map.queryRenderedFeatures({layers:['region-origin-label']}).find(f=>f.properties.regionId==='barolo');
  const p=map.project(f.geometry.coordinates);return {x:p.x,y:p.y};
 });
 await page.mouse.click(barolo.x,barolo.y);
 await page.getByRole('heading',{name:'바롤로',exact:true}).waitFor();
 await page.waitForFunction(async()=> (await window.__map.getSource('selection-line').getData()).features.length===0 && (await window.__map.getSource('pick').getData()).features.length===0);
 assert.equal(await page.locator('.kept-highlights').count(),0);
 console.log('PASS actual canvas clicks and region reset',fields,producers.map(p=>p.name));
}finally{await browser.close();}
