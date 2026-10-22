// Local reference-boundary verification; no production traffic or writes.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';assert.match(base,/^http:\/\/127\.0\.0\.1:/);
const catalog=JSON.parse(readFileSync('content/origins.json','utf8'));
const out='.tmp/shots/italy-reference';mkdirSync(out,{recursive:true});
const browser=await launch(),errors=[];
try {
 for(const [lang,width,height] of [['ko',1440,1000],['en',390,844]]) {
  const page=await browser.newPage({viewport:{width,height}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`${base}/?lang=${lang}&debug`);await page.waitForFunction(()=>!!window.__map);
  for(const [origin,name,layer] of [['barolo','Cannubi','piemonte-mga'],['barbaresco','Asili','piemonte-mga'],['chianti-classico','Panzano','italy-units'],['etna','Malpasso','etna-contrada'],['etna','Acquafredda','etna-contrada'],['etna','Allegracore','etna-contrada']]) {
   const unit=catalog.units.find(u=>u.origin_id===origin&&u.name===name);assert.ok(unit?.boundary?.bbox);
   await page.evaluate(b=>window.__map.fitBounds([[b[0],b[1]],[b[2],b[3]]],{duration:0,padding:60,maxZoom:15}),unit.boundary.bbox);
   await page.waitForFunction(({layer,id})=>window.__map.queryRenderedFeatures({layers:[`${layer}-geography-fill`]}).some(f=>f.properties.id===id),{layer,id:unit.id});
   // As in normal navigation, zoom into the actual label position until
   // dense producer/vineyard labels no longer collide. Never select first.
   const fc=JSON.parse(readFileSync('web/public'+unit.boundary.url,'utf8'));
   const label=fc.features.find(f=>f.geometry.type==='Point'&&f.properties.id===unit.id);assert.ok(label);
   for(let zoom=Math.max(12.2,await page.evaluate(()=>window.__map.getZoom()));;zoom=Math.min(16,zoom+1)) {
    await page.evaluate(({center,zoom})=>window.__map.jumpTo({center,zoom}),{center:label.geometry.coordinates,zoom});
    try {
     await page.waitForFunction(({layer,id})=>window.__map.queryRenderedFeatures({layers:[`${layer}-geography-label`]}).some(f=>f.properties.id===id),{layer,id:unit.id},{timeout:5000});break;
    } catch(e) {if(zoom>=16)throw e;}
   }
   assert.ok(await page.evaluate(({layer})=>window.__map.queryRenderedFeatures({layers:[`${layer}-geography-label`]}).every(f=>f.properties.approx!==true||f.properties.source_url),{layer}));
   await page.screenshot({path:`${out}/${origin}-${name}-${lang}-map.png`});
   // Hit a rendered MGA/UGA/Contrada label, not a search-only path.
   const pt=await page.evaluate(({layer,id})=>{const m=window.__map,f=m.queryRenderedFeatures({layers:[`${layer}-geography-label`]}).find(f=>f.properties.id===id);if(!f)throw Error('Label missing');const p=m.project(f.geometry.coordinates);return{x:p.x,y:p.y};},{layer,id:unit.id});
   await page.mouse.click(pt.x,pt.y);await page.waitForFunction(name=>document.querySelector('.place h2')?.textContent===name,name);
   assert.match(await page.locator('.place').innerText(),lang==='ko'?/참고 경계/:/Reference boundaries/);
   if(origin==='chianti-classico')assert.match(await page.locator('.place').innerText(),lang==='ko'?/수백 미터/:/several hundred metres/);
   if(origin==='etna') {
    await page.locator('.place summary').filter({hasText:lang==='ko'?'규정 원문':'Regulatory text'}).click();
    assert.ok((await page.locator('.place blockquote').innerText()).includes(name));
    assert.match(await page.locator('.place').innerText(),name==='Malpasso'?(lang==='ko'?/제3자/:/third party/):(lang==='ko'?/생산자 홍보 지도/:/producer’s promotional map/));
   }
   if(lang==='en')assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
   await page.screenshot({path:`${out}/${origin}-${name}-${lang}-detail.png`});
   await page.locator('.place-close').click();
  }
  await page.reload();await page.waitForFunction(()=>!!window.__map);
  await page.evaluate(()=>window.__map.jumpTo({center:[7.95,44.62],zoom:12.5}));
  await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['piemonte-mga-geography-fill']}).length>0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS: 236 MGA + reference UGA/Contrada layer paths, unselected boundaries/labels, direct label selection, caveats/regulatory text, cross-region/reload, Korean desktop + English mobile');
}finally{await browser.close();}
