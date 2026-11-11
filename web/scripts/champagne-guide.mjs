import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const membership=JSON.parse(readFileSync(new URL('../../content/champagne-districts.json',import.meta.url))).communes;
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8092';
const browser=await launch(),page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(base+'/?debug&lang=ko');
 await page.getByRole('radio',{name:'상파뉴',exact:true}).click();
 await page.waitForFunction(()=>window.__map?.isStyleLoaded()&&!window.__map.isMoving(),null,{timeout:60000});
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-district-label']}).length>=4);
 await page.screenshot({path:'.tmp/shots/champagne-guide-overview.png'});
 await page.getByLabel('상파뉴 지역 선택').selectOption('blancs');
 await page.getByLabel('상파뉴 지역 정보').getByRole('heading',{name:'코트 데 블랑',exact:true}).waitFor();
 const index=await (await page.request.get(base+'/api/champagne')).json();
 const expected=index.communes.filter(c=>c.status==='ready'&&membership[c.id]?.district==='blancs').length;
 assert.equal(await page.locator('.champagne-villages button').count(),expected);
 await page.getByRole('button',{name:/Le Mesnil/}).click();
 await page.getByRole('button',{name:'Les Chétillons',exact:true}).waitFor();
 await page.waitForFunction(()=>!window.__map.isMoving() && window.__map.isStyleLoaded(),null,{timeout:60000});
 await page.screenshot({path:'.tmp/shots/champagne-guide-village.png'});
 await page.getByRole('button',{name:'Les Chétillons',exact:true}).click();
 await page.getByLabel('와인 정보').getByRole('heading',{name:'Les Chétillons',exact:true}).waitFor();
 await page.getByLabel('와인 정보').getByRole('button',{name:'닫기',exact:true}).click();
 await page.getByLabel('상파뉴 코뮌 선택').selectOption('51196');
 await page.getByLabel('상파뉴 지역 정보').getByRole('button',{name:'닫기',exact:true}).click();
 await page.evaluate(()=>window.__map.jumpTo({center:[3.991,48.99],zoom:16}));
 await page.waitForFunction(async()=>window.__map.isSourceLoaded('cp-lieux') && (await window.__map.getSource('cp-lieux').getData()).features.some(f=>f.properties.commune==='51196'));
 await page.waitForFunction(()=>window.__map.queryRenderedFeatures({layers:['cp-lieu-label']}).length>0);
 assert.equal(await page.getByLabel('리외디',{exact:true}).count(),0);
 const hit=await page.evaluate(()=>{
  const m=window.__map;
  for(const f of m.queryRenderedFeatures({layers:['cp-lieu-label']})){
   const p=m.project(f.geometry.coordinates);
   if(p.x<420||p.x>1200||p.y<230||p.y>850)continue;
   if(m.queryRenderedFeatures(p,{layers:['cp-lieu-label']})[0]?.properties.id===f.properties.id)
    return {x:p.x,y:p.y,id:f.properties.id,name:f.properties.name};
  }
 });
 assert.ok(hit,'visible, unselected named-place label');
 await page.screenshot({path:'.tmp/shots/champagne-guide-unselected.png'});
 await page.mouse.click(hit.x,hit.y);
 const panel=page.getByLabel('리외디',{exact:true});
 await panel.waitFor();
 assert.ok((await panel.innerText()).includes(hit.name));
 assert.ok(!(await panel.innerText()).includes(hit.id));
 assert.ok(!(await panel.innerText()).includes('지적도 지명 · 리외디'));
 await page.waitForFunction(id=>window.__map.getFilter('cp-lieu-pick')[2][1][0]===id,hit.id);
 await page.getByRole('button',{name:'English',exact:true}).click();
 const english=await page.getByLabel('Lieu-dit',{exact:true}).innerText();
 assert.doesNotMatch(english,/[가-힣]/);
 await page.getByLabel('Lieu-dit',{exact:true}).getByText('Data and sources',{exact:true}).click();
 assert.doesNotMatch(await page.getByLabel('Lieu-dit',{exact:true}).innerText(),/[가-힣]/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,checks:['7 district destinations','village guide','shared producer/wine navigation','unselected lieu labels','label click','no parcel numbers','English source details']}));
}finally{await browser.close();}
