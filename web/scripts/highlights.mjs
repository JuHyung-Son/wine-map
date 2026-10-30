// Selection is additive on ordinary clicks: no separate keep button.
// Local regression: N fields + N producers + N regions, retained through panel/style changes.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const browser=await launch();
mkdirSync('.tmp/shots/highlights',{recursive:true});
try {
 for(const lang of ['ko','en']) {
  const page=await browser.newPage({viewport:lang==='ko'?{width:1440,height:1000}:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/?debug&lang='+lang);
  await page.waitForFunction(()=>!!window.__map);
  const search=page.getByRole('combobox').first();
  const added=[];
  for(const [query,type] of [['Chambertin','climat'],['Montrachet','climat'],['Opus One','producer'],['Aubert','producer'],['Oakville','ava'],['Rutherford','ava']]) {
   const data=await(await page.request.get(base+'/api/search?q='+encodeURIComponent(query))).json();
   const entry=data.results.find(r=>(r.type??'climat')===type);assert.ok(entry,query);
   await search.fill(query);
   await page.locator('#search-results').getByRole('option').filter({hasText:entry.name}).first().click();
   if(type!=='producer')await page.waitForFunction(async id=>{
    const m=window.__map;return !m.isMoving()&&(await m.getSource('selection-line').getData()).features.some(f=>f.properties.id===id);
   },entry.id,{timeout:30000});
   else await page.waitForFunction(async()=>!window.__map.isMoving()&&(await window.__map.getSource('pick').getData()).features.length>0);
   added.push(entry);
   assert.match(await page.locator('.kept-highlights summary').innerText(),new RegExp(String(added.length)+'$'));
  }
  await page.getByRole('button',{name:lang==='ko'?'강조 해제':'Remove highlight',exact:true}).click();
  await page.waitForFunction(async id=>!(await window.__map.getSource('selection-line').getData()).features.some(f=>f.properties.id===id),added[5].id);
  assert.match(await page.locator('.kept-highlights summary').innerText(),/5$/);
  await search.fill('');
  await search.fill('Rutherford');
  await page.locator('#search-results').getByRole('option').filter({hasText:added[5].name}).first().click();
  await page.locator('.place-close').click();
  await page.waitForFunction(async()=> (await window.__map.getSource('pick').getData()).features.length===2);
  const assertAreas=async()=>{
   await page.waitForFunction(async ids=>{
    const data=await window.__map.getSource('selection-line').getData();return ids.every(id=>data.features.some(f=>f.properties.id===id));
   },added.filter(e=>e.type!=='producer').map(e=>e.id));
  };
  await assertAreas();
  await page.getByRole('button',{name:lang==='ko'?'레이어':'Layers',exact:true}).click();
  await page.getByRole('radio',{name:lang==='ko'?'지도':'Map',exact:true}).click();
  await page.getByRole('button',{name:lang==='ko'?'레이어':'Layers',exact:true}).click();
  await page.waitForFunction(()=>window.__map.isStyleLoaded());
  await assertAreas();
  await page.waitForFunction(async()=> (await window.__map.getSource('pick').getData()).features.length===2);
  await page.evaluate(()=>window.__map.jumpTo({zoom:5,pitch:0}));
  await assertAreas();
  await page.locator('.kept-highlights summary').click();
  await page.screenshot({path:'.tmp/shots/highlights/'+lang+'.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.locator('.kept-highlights li button').nth(2).click();
  await page.waitForFunction(async()=> (await window.__map.getSource('pick').getData()).features.length===1);
  await assertAreas();
  await page.getByRole('button',{name:lang==='ko'?'강조 전체 해제':'Clear all highlights',exact:true}).click();
  await page.waitForFunction(async()=> (await window.__map.getSource('selection-line').getData()).features.length===0 && (await window.__map.getSource('pick').getData()).features.length===0);
  await page.reload();await page.waitForFunction(()=>!!window.__map);
  assert.equal(await page.locator('.kept-highlights').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS N + N + N, close, individual/all remove, reload',lang);
  await page.close();
 }
}finally{await browser.close();}
