import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8092';
const producers=JSON.parse(readFileSync(new URL('../../content/producers.json',import.meta.url))).filter(p=>p.region==='champagne');
const browser=await launch();
try {
 for (const viewport of [{width:1440,height:1000},{width:390,height:844}]) {
  const page=await browser.newPage({viewport});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const p of producers){
   assert.equal((await page.request.get(base+'/api/producer/'+p.id)).status(),200);
   for(const w of p.wines) assert.equal((await page.request.get(base+'/api/wine/'+w.id)).status(),200);
  }
  await page.goto(base+'/?debug&lang=ko');
  await page.locator('.search input').fill('Paul Déthune');
  await page.locator('#search-results').getByText('Paul Déthune',{exact:true}).first().click();
  await page.locator('.place h2').filter({hasText:'Paul Déthune'}).waitFor();
  await page.locator('.cuvees button').filter({hasText:'Blanc de Noirs NV Grand Cru'}).click();
  await page.getByLabel('뀌베 정보').getByRole('heading',{name:'Blanc de Noirs NV Grand Cru',exact:true}).waitFor();
  await page.getByRole('button',{name:'English',exact:true}).click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.doesNotMatch(await page.locator('.place').innerText(),/[가-힣]/);
  await page.screenshot({path:`.tmp/shots/champagne-content-${viewport.width}.png`});
  assert.deepEqual(errors,[]);
  await page.close();
 }
 console.log(JSON.stringify({passed:true,producers:producers.length,wines:producers.reduce((n,p)=>n+p.wines.length,0),checks:['all producer/wine APIs','new producer search','wine navigation','English details','desktop/mobile']}));
}finally{await browser.close();}
