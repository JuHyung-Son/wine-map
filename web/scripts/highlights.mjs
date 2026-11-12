// Selection is additive on ordinary clicks: no separate keep button.
// Selections survive panel/style changes, but not an explicit switch to another region.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
const browser=await launch();
mkdirSync('.tmp/shots/highlights',{recursive:true});
try {
 for(const [lang,labels] of Object.entries({
  ko:{explore:'지역 탐색',napa:'나파 밸리',bordeaux:'보르도',burgundy:'부르고뉴',remove:'강조 해제',layers:'레이어',map:'지도'},
  en:{explore:'Explore regions',napa:'Napa Valley',bordeaux:'Bordeaux',burgundy:'Burgundy',remove:'Remove highlight',layers:'Layers',map:'Map'},
  ja:{explore:'地域を探す',napa:'ナパ・ヴァレー',bordeaux:'ボルドー',burgundy:'ブルゴーニュ',remove:'ハイライトを削除',layers:'レイヤー',map:'地図'},
 })) {
  const mobile=lang!=='ko';
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:1000}});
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
   if(mobile)assert.equal(await page.locator('.kept-highlights').count(),0);
   else assert.match(await page.locator('.kept-highlights summary').innerText(),new RegExp(String(added.length)+'$'));
  }
  await page.getByRole('button',{name:labels.remove,exact:true}).click();
  await page.waitForFunction(async id=>!(await window.__map.getSource('selection-line').getData()).features.some(f=>f.properties.id===id),added[5].id);
  if(!mobile)assert.match(await page.locator('.kept-highlights summary').innerText(),/5$/);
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
  await page.getByRole('button',{name:labels.layers,exact:true}).click();
  await page.getByRole('radio',{name:labels.map,exact:true}).click();
  await page.getByRole('button',{name:labels.layers,exact:true}).click();
  await page.waitForFunction(()=>window.__map.isStyleLoaded());
  await assertAreas();
  await page.waitForFunction(async()=> (await window.__map.getSource('pick').getData()).features.length===2);
  await page.evaluate(()=>window.__map.jumpTo({zoom:5,pitch:0}));
  await assertAreas();
  if(!mobile)await page.locator('.kept-highlights summary').click();
  await page.screenshot({path:'.tmp/shots/highlights/'+lang+'.png'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  if(!mobile){
   await page.locator('.kept-highlights li button').nth(2).click();
   await page.waitForFunction(async()=> (await window.__map.getSource('pick').getData()).features.length===1);
  }
  if(mobile)await page.getByRole('button',{name:new RegExp(labels.explore)}).click();
  const region=label=>page.locator('.region-chips').getByRole('radio',{name:label,exact:true});
  assert.equal(await region(labels.napa).getAttribute('aria-checked'),'true');
  await region(labels.napa).click();
  await assertAreas();
  if(mobile){
   await page.keyboard.press('Escape');
   await search.fill('Rutherford');
   await page.locator('#search-results').getByRole('option').filter({hasText:added[5].name}).first().click();
   await page.locator('.place-close').waitFor();
   await page.getByRole('button',{name:new RegExp(labels.explore)}).click();
  }
  await region(labels.bordeaux).click();
  assert.equal(await region(labels.bordeaux).getAttribute('aria-checked'),'true');
  await page.waitForFunction(async()=> (await window.__map.getSource('selection-line').getData()).features.length===0 && (await window.__map.getSource('pick').getData()).features.length===0);
  await region(labels.burgundy).click();
  if(mobile)await page.keyboard.press('Escape');
  assert.equal(await page.locator('.kept-highlights').count(),0);
  assert.equal(await page.locator('.place-close').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),'plan');
  await page.reload();await page.waitForFunction(()=>!!window.__map);
  assert.equal(await page.locator('.kept-highlights').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.basemap')),'plan');
  assert.deepEqual(errors,[]);console.log('PASS retained selections, region reset, desktop-only list, reload',lang);
  await page.close();
 }
}finally{await browser.close();}
