import assert from 'node:assert/strict';
import {launch} from './browser.mjs';
const browser=await launch();
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto((process.argv[2]??'http://127.0.0.1:8092')+'/?debug&lang=ko');
 await page.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await page.waitForFunction(()=>window.__map?.isStyleLoaded()&&!window.__map.isMoving());
 const result=await page.evaluate(async()=>{
  const m=window.__map,data=await m.getSource('cp-communes').getData();
  return {colors:[...new Set(data.features.map(f=>f.properties.color))],count:data.features.filter(f=>f.properties.color!=='#a6a09a').length,fill:m.getPaintProperty('cp-commune','fill-color')};
 });
 const communes=page.getByLabel('상파뉴 코뮌 선택');
 assert.equal(await communes.locator('option[value="51063"],option[value="51637"]').count(),0);
 assert.equal(await communes.locator('option:disabled').count(),11);
 assert.match(await communes.locator('option[value="02439"]').innerText(),/표시할 필지 없음/);
 assert.equal(await communes.locator('option[value="51457"]').isEnabled(),true);
 assert.equal(result.colors.length,8);
 assert.equal(result.count,307);
 assert.deepEqual(result.fill,['get','color']);
 await page.screenshot({path:'.tmp/shots/champagne-colors.png'});
 await page.getByRole('button',{name:'English',exact:true}).click();
 await page.waitForFunction(()=>window.__map.isStyleLoaded());
 assert.doesNotMatch(await page.locator('.legends').innerText(),/[가-힣]/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify(result));
}finally{await browser.close();}
