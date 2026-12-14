// User guide and spotlight tour cover image export, scenes and video creation.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {launch} from './browser.mjs';
const base=process.argv[2]??'http://127.0.0.1:8090';
await mkdir('.tmp/shots/guide-features',{recursive:true});
const browser=await launch();
try {
 for(const width of [1440,390]) for(const lang of ['ko','en']) {
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(value=>localStorage.setItem('winegis.language',value),lang);
  await page.goto(base+(lang==='ko'?'/ko/guide':'/guide'));
  const us=page.locator('#us-regions');await us.waitFor();
  assert.equal(await page.locator('.toc a[href="#us-regions"]').innerText(),await us.innerText());
  const notes=await us.locator('xpath=following-sibling::ul[1]').innerText();
  assert.ok(notes.includes('≈'));
  assert.ok(notes.includes(lang==='ko'?'빈 원':'open circle'));
  assert.match(notes,lang==='ko'?/측정된 위치 정확도가 아닙니다/:/not measured positional accuracy/);
  assert.match(notes,lang==='ko'?/현재 판매 목록/:/current offers/);
  for(const [id,count] of [['photos',3],['scenes',4],['videos',4]]) {
   const heading=page.locator('#'+id);await heading.waitFor();
   const title=await heading.innerText();assert.ok(title.trim());
   assert.equal(await page.locator(`.toc a[href="#${id}"]`).innerText(),title);
   assert.equal(await heading.locator('xpath=following-sibling::ol[1]/li').count(),count);
  }
  assert.ok((await page.locator('meta[name=description]').getAttribute('content')).includes(lang==='ko'?'영상 제작':'creating videos'));
  if(lang==='en')assert.doesNotMatch(await page.locator('main').innerText(),/[가-힣]/);
  await page.locator('.toc a[href="#photos"]').click();
  await page.screenshot({path:`.tmp/shots/guide-features/guide-${width}-${lang}.png`});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('a[href="/?guide=1"]').click();
  await page.waitForSelector('.coach-tip');
  await page.locator(width===390?".creation-toggle":".film-ctrl button").waitFor();
  await page.locator('.coach-actions .primary').click();
  const total=Number((await page.locator('.coach-count').innerText()).split('/').at(-1).trim());
  assert.equal(total,10);
  const titles=[];
  for(let i=1;i<=total;i++) {
   titles.push(await page.locator('#coach-title').innerText());
   const target=width===390
    ? {2:'.region-explore',3:'.search-menu',5:'.layer-tile',6:'.terrain-ctrl',7:'.creation-toggle',8:'.creation-toggle',9:'.creation-toggle',10:'.search-menu'}[i]
    : {7:'.export-ctrl',8:'.scene-ctrl',9:'.film-ctrl'}[i];
   if(target) {
    const box=await page.locator(target).boundingBox();assert.ok(box&&box.width>0&&box.height>0);
    await page.waitForFunction(selector=>{
     const target=document.querySelector(selector)?.getBoundingClientRect(),hole=document.querySelector('.coach-hole')?.getBoundingClientRect();
     return target&&hole&&Math.abs(hole.x-target.x+6)<1&&Math.abs(hole.y-target.y+6)<1;
    },target);
    const tip=await page.locator('.coach-tip').boundingBox();
    if(width===390) assert(tip.y+tip.height<=box.y || tip.y>=box.y+box.height,'coach target is not covered');
    await page.screenshot({path:`.tmp/shots/guide-features/tour-${i}-${width}-${lang}.png`});
   }
   if(lang==='en')assert.doesNotMatch(await page.locator('.coach-tip').innerText(),/[가-힣]/);
   const tip=await page.locator('.coach-tip').boundingBox();assert.ok(tip&&tip.x>=0&&tip.y>=0&&tip.x+tip.width<=width+1&&tip.y+tip.height<=901);
   await page.locator('.coach-actions .primary').click();
  }
  for(const title of lang==='ko'?['사진 저장','장면 저장과 공유','영상 제작']:['Save a map image','Save and share scenes','Create a video'])assert.ok(titles.includes(title));
  assert.equal(await page.locator('.coach').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('winegis.guide.v1')),'done');
  assert.deepEqual(errors,[]);await page.close();console.log('PASS guide + all tour steps',width,lang);
 }
}finally{await browser.close();}
