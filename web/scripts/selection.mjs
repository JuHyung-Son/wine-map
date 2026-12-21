// Local regression: retained selection geometry, producer visibility, close/reset and style changes.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const browser=await launch(),errors=[];
mkdirSync('.tmp/shots/selection',{recursive:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message,e.stack);});
 page.on('console',msg=>{if(msg.type()==='error'||msg.text().startsWith('MAPERROR'))console.log('CONSOLE',msg.text());});
 await page.goto(base+'/?debug&lang=ko');
 await page.waitForFunction(()=>!!window.__map);
 await page.evaluate(()=>{window.__map.on('error',e=>console.error('MAPERROR',e.error?.message));});
 const search=page.getByRole('combobox').first();
 const waitSelection=async(ids,label,source="selection-line")=>{
  let ready=false;
  for(let attempt=0;attempt<120;attempt++){
   ready=await page.evaluate(async ({ids,source})=>{
    const m=window.__map,data=await m?.getSource(source)?.getData();
    return !!m && !m.isMoving() && !!data?.features.some(f=>ids.includes(f.properties?.id));
   },{ids,source});
   if(ready)break;
   await page.waitForTimeout(250);
  }
  assert.ok(ready,label+': selected geometry never loaded');

 };
 for(const [query,type] of [['Roserock','vineyard'],['Oakville','ava'],['Chambertin','climat'],['Pauillac','bx'],['Hermitage','rh'],['Gratallops','priorat']]) {
  const result=await(await page.request.get(base+'/api/search?q='+encodeURIComponent(query))).json();
  const entry=result.results.find(r=>(r.type??"climat")===type);
  assert.ok(entry,query+': missing '+type);
  await search.fill(query);
  await page.getByRole('option').filter({hasText:entry.name}).first().click();
  await page.waitForTimeout(400);
  await waitSelection([entry.id,...(entry.vineyards??[])],query);

  if(query==='Roserock')await page.screenshot({path:'.tmp/shots/selection/field-near.png'});
  await page.evaluate(()=>{window.__map.jumpTo({zoom:5,pitch:0});});
  await page.waitForTimeout(800);
  const retained=await page.evaluate(async()=>{
   const m=window.__map;
   return {count:(await m.getSource('selection-line').getData()).features.length,
    rendered:m.queryRenderedFeatures({layers:['selection-outline']}).length,
    width:m.getPaintProperty('selection-outline','line-width')};
  });
  assert.ok(retained.count>0,query+': geometry lost on zoom out');
  assert.equal(retained.rendered,0,query+': outline visible in overview');
  assert.equal(retained.width,3.5);
  console.log('PASS zoom-out',query,retained.count);
  if(query==='Roserock')await page.screenshot({path:'.tmp/shots/selection/field-far.png'});
 }


 const pointResult=await(await page.request.get(base+'/api/search?q=Temperance')).json();
 const pointEntry=pointResult.results.find(r=>r.type==='vineyard');assert.ok(pointEntry);
 await search.fill('Temperance');
 await page.getByRole('option').filter({hasText:pointEntry.name}).first().click();
 await waitSelection([pointEntry.id,...(pointEntry.vineyards??[])],'point-only vineyard','selection-area');
 await page.evaluate(()=>{window.__map.jumpTo({zoom:5,pitch:0});});
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['vineyard-point-pick']}).length>0);
 console.log('PASS point-only vineyard zoom-out');
 const catalog=JSON.parse(readFileSync('content/origins.json','utf8'));
 for(const [origin,name,layer] of [['barolo','Cannubi','piemonte-mga'],['barbaresco','Asili','piemonte-mga'],['chianti-classico','Panzano','italy-units'],['etna','Malpasso','etna-contrada']]){
  await page.locator('.place-close').click();
  const unit=catalog.units.find(u=>u.origin_id===origin&&u.name===name);assert.ok(unit?.boundary);
  const fc=JSON.parse(readFileSync('web/public'+unit.boundary.url,'utf8'));
  const label=fc.features.find(f=>f.geometry.type==='Point'&&f.properties.id===unit.id);assert.ok(label);
  await page.evaluate(center=>{window.__map.jumpTo({center,zoom:15});},label.geometry.coordinates);
  await page.waitForFunction(({layer,id})=>window.__map.queryRenderedFeatures({layers:[layer+'-geography-label']}).some(f=>f.properties.id===id),{layer,id:unit.id});
  const point=await page.evaluate(({layer,id})=>{
   const m=window.__map,f=m.queryRenderedFeatures({layers:[layer+'-geography-label']}).find(f=>f.properties.id===id),p=m.project(f.geometry.coordinates);return{x:p.x,y:p.y};
  },{layer,id:unit.id});
  await page.mouse.click(point.x,point.y);
  await page.waitForFunction(name=>document.querySelector('.place h2')?.textContent===name,name);
  await waitSelection([unit.id],name);
  await page.evaluate(()=>{window.__map.jumpTo({zoom:5});});
  await waitSelection([unit.id],name);
  assert.equal(await page.evaluate(()=>window.__map.queryRenderedFeatures({layers:['selection-outline']}).length),0);
  await page.evaluate(()=>window.__map.jumpTo({zoom:15}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['selection-outline']}).length>0);
  console.log('PASS geographic zoom-out',origin,name);
 }
 for(const [width,lang,query] of [[1440,'ko','Cristom'],[390,'en','Bethel Heights']]){
  if(lang==='en')await page.getByRole('button',{name:'English',exact:true}).click();
  await page.setViewportSize({width,height:width===390?844:1000});
  await search.fill(query);
  const entries=await(await page.request.get(base+'/api/search?q='+encodeURIComponent(query))).json();
  const producer=entries.results.find(r=>r.type==='producer'&&r.bbox);assert.ok(producer);
  await page.getByRole('option').filter({has:page.locator('.r-name').filter({hasText:producer.name})}).first().click();
  let isolated;
  for(let attempt=0;attempt<120;attempt++){
   isolated=await page.evaluate(async()=>{
    const m=window.__map,source=m.getSource('pick');
    if(!source)return null;
    return {filters:['domaine-dot','domaine-label','chateau-dot','chateau-label'].map(id=>m.getFilter(id)),
     points:(await source.getData()).features,radius:m.getPaintProperty('pick-point','circle-radius'),moving:m.isMoving()};
   });
   if(!isolated?.moving && isolated?.points.some(p=>p.properties.name===producer.name) &&
    isolated.filters.every(f=>JSON.stringify(f)!=='["==",["get","id"],"__none__"]'))break;
   await page.waitForTimeout(250);
  }
  assert.ok(isolated);
  for(const filter of isolated.filters)assert.notDeepEqual(filter,['==',['get','id'],'__none__']);
  assert.ok(isolated.points.some(p=>p.properties.name===producer.name));
  assert.equal(isolated.radius,9);
  await page.waitForFunction(()=>window.__map.isSourceLoaded('pick'));
  await page.screenshot({path:'.tmp/shots/selection/producer-'+lang+'.png'});
  console.log('PASS producer visibility',lang,width);
  const close=page.locator('.place-close');
  await close.click();
  await page.waitForFunction(()=>JSON.stringify(window.__map.getFilter('domaine-dot'))!=='["==",["get","id"],"__none__"]');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS selection persistence and producer visibility desktop/mobile KO/EN');
} finally {await browser.close();}
